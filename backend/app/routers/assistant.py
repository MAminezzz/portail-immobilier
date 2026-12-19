import re
import unicodedata
from typing import Annotated, Any

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.auth import get_current_user_optional
from app.db import get_db
from app.es_client import get_es_client
from app.models import Alert, ClientNotification, Favorite, Neighborhood, Property, SavedSearch, User, Visit
from app.services.search_service import get_price_per_m2_analytics, search_properties

router = APIRouter(prefix="/api/assistant", tags=["Assistant Virtuel"])


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=1000)


def _norm(s: str) -> str:
    return "".join(
        c for c in unicodedata.normalize("NFD", s.lower()) if unicodedata.category(c) != "Mn"
    )


CITIES = [
    ("casablanca", "Casablanca"),
    ("casa", "Casablanca"),
    ("rabat", "Rabat"),
    ("marrakech", "Marrakech"),
    ("kech", "Marrakech"),
    ("tanger", "Tanger"),
    ("agadir", "Agadir"),
    ("fes", "Fès"),
    ("meknes", "Meknès"),
    ("tetouan", "Tétouan"),
]

PROPERTY_TYPES = [
    ("appartement", "appartement"),
    ("appart", "appartement"),
    ("villa", "villa"),
    ("riad", "riad"),
    ("duplex", "duplex"),
    ("studio", "studio"),
    ("bureau", "bureau"),
    ("terrain", "terrain"),
]


def _extract_budget_mad(norm_msg: str) -> float | None:
    m_million = re.search(r"(\d+(?:[.,]\d+)?)\s*(?:m\b|millions?|mdh)", norm_msg)
    if m_million:
        return float(m_million.group(1).replace(",", ".")) * 1_000_000
    m_k = re.search(r"(\d+(?:[.,]\d+)?)\s*k\b", norm_msg)
    if m_k:
        return float(m_k.group(1).replace(",", ".")) * 1_000
    m_num = re.search(r"(\d[\d\s]{3,})\s*(?:mad|dh|dirhams?)?", norm_msg)
    if m_num:
        digits = re.sub(r"\s+", "", m_num.group(1))
        if digits.isdigit():
            val = float(digits)
            if val >= 2000:
                return val
    return None


def _extract_criteria(msg: str, db: Session) -> dict[str, Any]:
    n = _norm(msg)
    criteria: dict[str, Any] = {}

    for token, city in CITIES:
        if re.search(rf"\b{re.escape(token)}\b", n):
            criteria["city"] = city
            break

    nbs = db.query(Neighborhood).all()
    for nb in nbs:
        nb_norm = _norm(nb.name)
        if len(nb_norm) >= 4 and re.search(rf"\b{re.escape(nb_norm)}\b", n):
            criteria["neighborhood"] = nb.name
            criteria["city"] = nb.city
            break

    if re.search(r"\b(louer|location|loyer|mensuel)\b", n):
        criteria["transaction_type"] = "location"
    elif re.search(r"\b(acheter|achat|vente|vendre)\b", n):
        criteria["transaction_type"] = "vente"

    for tok, ptype in PROPERTY_TYPES:
        if re.search(rf"\b{re.escape(tok)}s?\b", n):
            criteria["property_type"] = ptype
            break

    if re.search(r"\bpiscine\b", n):
        criteria["has_pool"] = True
    if re.search(r"\bjardin\b", n):
        criteria["has_garden"] = True
    if re.search(r"\b(parking|garage)\b", n):
        criteria["has_parking"] = True
    if re.search(r"\bascenseur\b", n):
        criteria["has_elevator"] = True

    m_rooms = re.search(r"(\d+)\s*(?:pieces?|p\b|chambres?)", n)
    if m_rooms:
        criteria["min_rooms"] = int(m_rooms.group(1))

    m_surf = re.search(r"(\d+)\s*(?:m2|m²|metres?)", n)
    if m_surf:
        criteria["min_surface"] = float(m_surf.group(1))

    budget = _extract_budget_mad(n)
    if budget:
        criteria["max_price"] = budget

    return criteria


def _build_search_link(criteria: dict[str, Any]) -> str:
    from urllib.parse import urlencode

    params: dict[str, str] = {}
    for k in ("city", "neighborhood", "transaction_type", "property_type", "max_price", "q"):
        if criteria.get(k):
            params[k] = str(criteria[k])
    if criteria.get("has_pool"):
        params["has_pool"] = "true"
    qs = urlencode(params)
    return f"/recherche?{qs}" if qs else "/recherche"


@router.post("/chat")
def chat_with_assistant(
    payload: ChatRequest,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User | None, Depends(get_current_user_optional)],
):
    raw = payload.message.strip()
    n = _norm(raw)
    actions: list[dict[str, str]] = []
    properties_preview: list[dict[str, Any]] = []

    # 1. Greetings & identity
    if re.fullmatch(r"(bonjour|salut|bonsoir|hello|hi|coucou|salam|ça va|ca va)[!.\s?]*", n):
        name_part = f" {user.full_name}" if user else ""
        return {
            "reply": (
                f"Bonjour{name_part} ! Je suis **AtlasBot**, votre conseiller virtuel connecté en temps réel à AtlasImmo.\n\n"
                "Je peux vous aider sur tout : rechercher un bien précis parmi les 30 000 annonces, comparer les prix au m² par quartier, "
                "suivre vos visites ou alertes, ou répondre à vos questions immobilières au Maroc."
            ),
            "actions": [
                {"label": "Explorer les biens", "to": "/recherche"},
                {"label": "Prix au m²", "to": "/dashboard"},
                {"label": "Mes visites", "to": "/visites"},
            ],
            "properties": [],
            "intent": "greeting",
        }

    # 2. User account: visits, alerts, favorites
    if re.search(r"\b(visite|visites|rendez-vous|rdv|creneau)\b", n):
        if not user:
            return {
                "reply": (
                    "Pour consulter vos rendez-vous ou réserver une visite sans double réservation, connectez-vous à votre espace.\n"
                    "Vous recevez un e-mail dès que votre demande est enregistrée, puis confirmée ou annulée par le conseiller."
                ),
                "actions": [{"label": "Se connecter", "to": "/connexion"}],
                "properties": [],
                "intent": "visits_guest",
            }
        q_v = db.query(Visit).filter(Visit.client_id == user.id) if user.role == "client" else db.query(Visit)
        visits = q_v.order_by(Visit.scheduled_start.desc()).all()
        confirmed = sum(1 for v in visits if v.status == "confirmee")
        pending = sum(1 for v in visits if v.status == "planifiee")
        return {
            "reply": (
                f"Vous avez actuellement **{len(visits)} visite(s)** enregistrée(s) dans votre agenda : "
                f"**{confirmed} confirmée(s)** et **{pending} en attente de confirmation**.\n\n"
                "Chaque confirmation ou annulation déclenche immédiatement un e-mail et une notification dans votre interface."
            ),
            "actions": [{"label": "Ouvrir mon agenda des visites", "to": "/visites"}],
            "properties": [],
            "intent": "visits_user",
        }

    if re.search(r"\b(alerte|alertes|notification|notifications|sauvegarde|percolator|email|mail)\b", n):
        if user:
            searches_count = db.query(SavedSearch).filter(SavedSearch.user_id == user.id).count()
            unread_alerts = db.query(Alert).filter(Alert.user_id == user.id, Alert.is_read.is_(False)).count()
            unread_notifs = (
                db.query(ClientNotification)
                .filter(ClientNotification.user_id == user.id, ClientNotification.is_read.is_(False))
                .count()
            )
            fav_count = db.query(Favorite).filter(Favorite.user_id == user.id).count()
            return {
                "reply": (
                    f"Votre espace compte actuellement **{searches_count} recherche(s) sauvegardée(s)**, "
                    f"**{unread_alerts + unread_notifs} notification(s)/alerte(s) non lue(s)** et **{fav_count} favori(s)**.\n\n"
                    "Pour créer une nouvelle alerte : filtrez sur **Explorer** (ville, budget, rayon ou polygone) puis cliquez sur **« Créer une alerte »**."
                ),
                "actions": [
                    {"label": "Voir mes alertes & favoris", "to": "/favoris-alertes"},
                    {"label": "Créer une alerte sur Explorer", "to": "/recherche"},
                ],
                "properties": [],
                "intent": "alerts_user",
            }
        return {
            "reply": (
                "Les **Alertes AtlasImmo** utilisent le moteur Percolator : dès qu'un conseiller publie une nouvelle annonce "
                "qui correspond à votre recherche sauvegardée, vous recevez une notification dans le portail et un e-mail automatique."
            ),
            "actions": [{"label": "Se connecter / S'inscrire", "to": "/connexion"}],
            "properties": [],
            "intent": "alerts_guest",
        }

    # 3. Price per m2 / market analytics
    if re.search(r"(prix.*m2|prix.*m²|m2|m²|moyen|statistique|marche|tendance|cher)", n):
        criteria = _extract_criteria(raw, db)
        city = criteria.get("city")
        try:
            es = get_es_client()
            an = get_price_per_m2_analytics(es, city=city)
            vente_m2 = an["vente"]["avg_price_m2"]
            loc_m2 = an["location"]["avg_price_m2"]
            scope = f"à **{city}**" if city else "au **Maroc (8 villes)**"
            extra = ""
            if criteria.get("neighborhood"):
                nb_name = criteria["neighborhood"]
                v_nb = next((x for x in an["vente"]["neighborhoods"] if x["neighborhood"] == nb_name), None)
                l_nb = next((x for x in an["location"]["neighborhoods"] if x["neighborhood"] == nb_name), None)
                if v_nb or l_nb:
                    extra = (
                        f"\n\nDans le quartier **{nb_name}** :"
                        + (f"\n- Vente : **{v_nb['avg_price_m2']:,.0f} MAD/m²** ({v_nb['count']} biens)".replace(",", " ") if v_nb else "")
                        + (f"\n- Location : **{l_nb['avg_price_m2']:,.0f} MAD/m²/mois** ({l_nb['count']} biens)".replace(",", " ") if l_nb else "")
                    )
            return {
                "reply": (
                    f"Voici les moyennes calculées en direct par Elasticsearch {scope} (en séparant vente et location) :\n"
                    f"- **Vente :** {vente_m2:,.0f} MAD/m² ({an['vente']['total']:,} annonces)\n"
                    f"- **Location :** {loc_m2:,.0f} MAD/m²/mois ({an['location']['total']:,} annonces)"
                    .replace(",", " ")
                    + extra
                ),
                "actions": [{"label": "Ouvrir le tableau des prix au m²", "to": "/dashboard"}],
                "properties": [],
                "intent": "analytics",
            }
        except Exception:
            # Fallback to PostgreSQL if Elasticsearch is still warming up
            from sqlalchemy import func

            q_vente = db.query(func.avg(Property.price_per_m2), func.count(Property.id)).filter(
                Property.status == "disponible", Property.transaction_type == "vente"
            )
            q_loc = db.query(func.avg(Property.price_per_m2), func.count(Property.id)).filter(
                Property.status == "disponible", Property.transaction_type == "location"
            )
            if city:
                q_vente = q_vente.filter(Property.city == city)
                q_loc = q_loc.filter(Property.city == city)
            v_avg, v_cnt = q_vente.one()
            l_avg, l_cnt = q_loc.one()
            scope = f"à **{city}**" if city else "au **Maroc (8 villes)**"
            return {
                "reply": (
                    f"Voici les moyennes calculées sur les annonces disponibles {scope} (en séparant vente et location) :\n"
                    f"- **Vente :** {float(v_avg or 0):,.0f} MAD/m² ({int(v_cnt or 0):,} annonces)\n"
                    f"- **Location :** {float(l_avg or 0):,.0f} MAD/m²/mois ({int(l_cnt or 0):,} annonces)"
                ).replace(",", " "),
                "actions": [{"label": "Ouvrir le tableau des prix au m²", "to": "/dashboard"}],
                "properties": [],
                "intent": "analytics",
            }

    # 4. Architecture / PG vs ES technical help
    if re.search(r"\b(postgres|postgis|elasticsearch|architecture|outbox|percolator|base de donnees|sql|nosql|tp|projet|kibana|pgadmin)\b", n):
        return {
            "reply": (
                "AtlasImmo combine **PostgreSQL + PostGIS** (transactions ACID, agences, agents, propriétaires, visites sans double créneau via GiST, "
                "polygones quartiers, table Outbox) et **Elasticsearch** (recherche floue en français, facettes dynamiques, rayon/polygone, prix au m² et Percolator).\n\n"
                "Les deux moteurs partagent exactement les mêmes **UUID** et restent synchronisés automatiquement."
            ),
            "actions": [
                {"label": "Voir l'Architecture", "to": "/architecture"},
                {"label": "Supervision PG ↔ ES", "to": "/supervision"},
            ],
            "properties": [],
            "intent": "architecture",
        }

    # 5. Live property search (criteria extraction OR semantic fallback query to ES)
    criteria = _extract_criteria(raw, db)
    has_structured = bool(criteria)
    search_tokens_requested = has_structured or bool(
        re.search(r"\b(cherche|trouve|trouver|biens?|maison|logement|combien|disponible|offre|annonce|quartier|autour|carte|polygone)\b", n)
    )
    if search_tokens_requested:
        if not has_structured:
            criteria["q"] = raw
        try:
            es = get_es_client()
            res = search_properties(es, criteria=criteria, page=1, page_size=3, sort_by="relevance")
            total = res.get("total", 0)
            items = res.get("items", [])
            if total == 0 and criteria.get("q"):
                # Retry cleanly without strict q if user typed conversational filler
                res = search_properties(es, criteria={}, page=1, page_size=3, sort_by="newest")
                total = res.get("total", 0)
                items = res.get("items", [])
                criteria = {}

            for it in items[:3]:
                properties_preview.append(
                    {
                        "id": it["id"],
                        "title": it["title"],
                        "city": it["city"],
                        "neighborhood": it["neighborhood"],
                        "price_mad": it["price_mad"],
                        "surface_m2": it["surface_m2"],
                        "transaction_type": it["transaction_type"],
                        "image": (it.get("images") or ["/images/hero-villa-anfa.jpg"])[0],
                    }
                )
            search_link = _build_search_link(criteria)
            return {
                "reply": (
                    f"J'ai trouvé **{total:,} bien(s) disponible(s)** correspondant à votre demande sur AtlasImmo.".replace(",", " ")
                    + ("\nVoici les meilleures correspondances ci-dessous :" if properties_preview else "")
                ),
                "actions": [{"label": f"Voir les {total:,} résultats".replace(",", " "), "to": search_link}],
                "properties": properties_preview,
                "intent": "property_search",
            }
        except Exception:
            # Fallback to PostgreSQL if Elasticsearch is still warming up
            pg_q = db.query(Property).filter(Property.status == "disponible")
            if criteria.get("city"):
                pg_q = pg_q.filter(Property.city == criteria["city"])
            if criteria.get("neighborhood"):
                pg_q = pg_q.filter(Property.neighborhood == criteria["neighborhood"])
            if criteria.get("transaction_type"):
                pg_q = pg_q.filter(Property.transaction_type == criteria["transaction_type"])
            if criteria.get("property_type"):
                pg_q = pg_q.filter(Property.property_type == criteria["property_type"])
            if criteria.get("has_pool"):
                pg_q = pg_q.filter(Property.has_pool.is_(True))
            if criteria.get("max_price"):
                pg_q = pg_q.filter(Property.price_mad <= float(criteria["max_price"]))
            total = pg_q.count()
            rows = pg_q.order_by(Property.published_at.desc()).limit(3).all()
            for it in rows:
                properties_preview.append(
                    {
                        "id": str(it.id),
                        "title": it.title,
                        "city": it.city,
                        "neighborhood": it.neighborhood,
                        "price_mad": float(it.price_mad),
                        "surface_m2": float(it.surface_m2),
                        "transaction_type": it.transaction_type,
                        "image": ((it.images or [])[0] if it.images else "/images/hero-villa-anfa.jpg"),
                    }
                )
            search_link = _build_search_link(criteria)
            return {
                "reply": (
                    f"J'ai trouvé **{total:,} bien(s) disponible(s)** correspondant à votre demande sur AtlasImmo.".replace(",", " ")
                    + ("\nVoici les meilleures correspondances ci-dessous :" if properties_preview else "")
                ),
                "actions": [{"label": f"Voir les {total:,} résultats".replace(",", " "), "to": search_link}],
                "properties": properties_preview,
                "intent": "property_search",
            }

    # 6. General real-estate / Morocco / catch-all conversational response (answers EVERY message)
    if re.search(r"\b(notaire|frais|taxe|enregistrement|credit|banque|taux|financement|dossier)\b", n):
        return {
            "reply": (
                "Au Maroc, lors d'un achat immobilier, prévoyez environ **6 % à 7,5 % de frais annexes** en plus du prix du bien "
                "(droits d'enregistrement 4 %, conservation foncière ~1,5 %, honoraires notaire et timbres).\n\n"
                "Pour un bien spécifique sur AtlasImmo, vous pouvez filtrer par budget net sur **Explorer** et contacter le conseiller dédié."
            ),
            "actions": [
                {"label": "Rechercher par budget", "to": "/recherche"},
                {"label": "Comparer les prix au m²", "to": "/dashboard"},
            ],
            "properties": [],
            "intent": "advisory",
        }

    if re.search(r"\b(merci|parfait|top|genial|super|bravo|ok)\b", n):
        return {
            "reply": "Avec grand plaisir ! Je reste disponible à tout moment dans cette fenêtre si vous souhaitez chercher un bien, vérifier une visite ou activer une alerte.",
            "actions": [{"label": "Explorer le catalogue", "to": "/recherche"}],
            "properties": [],
            "intent": "courtesy",
        }

    if re.search(r"\b(aide|help|comment|quoi|faire|utiliser|marche|fonctionne)\b", n):
        return {
            "reply": (
                "Voici tout ce que vous pouvez me demander ou faire sur AtlasImmo :\n"
                "1. **Chercher un bien** *(ex. « villa avec piscine à Anfa moins de 12M »)*\n"
                "2. **Connaître le prix au m²** *(ex. « prix m² à Marrakech »)*\n"
                "3. **Suivre vos visites & alertes** *(ex. « où en sont mes visites ? »)*\n"
                "4. **Utiliser la carte** : mode *Autour d'ici* (rayon GPS) ou *Polygone* tracé à la main."
            ),
            "actions": [
                {"label": "Ouvrir la recherche carte", "to": "/recherche"},
                {"label": "Mes alertes & favoris", "to": "/favoris-alertes"},
            ],
            "properties": [],
            "intent": "help",
        }

    # Universal intelligent fallback: show top suggestions + helpful response for ANY message
    total_avail = db.query(Property).filter(Property.status == "disponible").count()
    return {
        "reply": (
            f"J'ai bien reçu votre message : *« {raw} »*.\n\n"
            f"Actuellement, **{total_avail:,} biens vérifiés** sont disponibles sur 8 villes marocaines. ".replace(",", " ")
            + "Dites-moi par exemple une **ville**, un **type de bien**, un **budget en MAD**, ou posez-moi une question sur vos **visites**, vos **alertes e-mail** ou les **prix du marché** !"
        ),
        "actions": [
            {"label": "Explorer les annonces", "to": "/recherche"},
            {"label": "Tableau prix au m²", "to": "/dashboard"},
            {"label": "Mes visites", "to": "/visites"},
        ],
        "properties": [],
        "intent": "general",
    }
