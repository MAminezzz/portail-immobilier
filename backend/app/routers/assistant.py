import math
import re
import unicodedata
import uuid
from datetime import datetime, timezone
from typing import Annotated, Any
from urllib.parse import urlencode

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified

from app.auth import get_current_user
from app.db import get_db
from app.es_client import get_es_client
from app.models import (
    Agency,
    Agent,
    Alert,
    AssistantConversation,
    ClientNotification,
    Favorite,
    Neighborhood,
    OutboxEvent,
    Property,
    SavedSearch,
    SyncDeadLetter,
    Transaction,
    User,
    Visit,
)
from app.services.search_service import get_price_per_m2_analytics, search_properties

router = APIRouter(prefix="/api/assistant", tags=["Assistant Virtuel"])


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=1500)
    conversation_id: str | None = None


def _norm(s: str) -> str:
    return "".join(
        c for c in unicodedata.normalize("NFD", s.lower()) if unicodedata.category(c) != "Mn"
    )


def _fmt_mad(amount: float, tx: str | None = None) -> str:
    val = f"{round(amount):,}".replace(",", " ")
    return f"{val} MAD/mois" if tx == "location" else f"{val} MAD"


def _fmt_dt(dt: datetime | None) -> str:
    if not dt:
        return "—"
    return dt.astimezone(timezone.utc).strftime("%d/%m/%Y à %H:%M")


CITIES = [
    ("casablanca", "Casablanca"),
    ("casa", "Casablanca"),
    ("rabat", "Rabat"),
    ("marrakech", "Marrakech"),
    ("kech", "Marrakech"),
    ("tanger", "Tanger"),
    ("tangier", "Tanger"),
    ("agadir", "Agadir"),
    ("fes", "Fès"),
    ("fez", "Fès"),
    ("meknes", "Meknès"),
    ("tetouan", "Tétouan"),
]

PROPERTY_TYPES = [
    ("appartement", "appartement"),
    ("appart", "appartement"),
    ("f2", "appartement"),
    ("f3", "appartement"),
    ("f4", "appartement"),
    ("villa", "villa"),
    ("maison", "villa"),
    ("riad", "riad"),
    ("duplex", "duplex"),
    ("penthouse", "duplex"),
    ("studio", "studio"),
    ("bureau", "bureau"),
    ("local", "bureau"),
    ("terrain", "terrain"),
]

STATUS_LABELS = {
    "planifiee": "En attente de confirmation",
    "confirmee": "Confirmée",
    "annulee": "Annulée",
    "effectuee": "Effectuée",
    "en_cours": "En cours",
    "finalisee": "Finalisée",
}


def _extract_all_cities(norm_msg: str) -> list[str]:
    found: list[str] = []
    for token, city in CITIES:
        if re.search(rf"\b{re.escape(token)}\b", norm_msg) and city not in found:
            found.append(city)
    return found


def _extract_budget(norm_msg: str) -> tuple[float | None, float | None]:
    # Detect range like "entre 1M et 3M" or "de 500k à 1.5M"
    def parse_val(num_str: str, unit: str | None) -> float:
        num = float(num_str.replace(",", ".").replace(" ", ""))
        u = (unit or "").lower()
        if u.startswith("m"):
            return num * 1_000_000
        if u == "k":
            return num * 1_000
        return num

    m_range = re.search(
        r"(?:entre|de)\s+(\d+(?:[.,]\d+)?)\s*(m\b|millions?|mdh|k\b)?\s+(?:et|a|-)\s+(\d+(?:[.,]\d+)?)\s*(m\b|millions?|mdh|k\b)?",
        norm_msg,
    )
    if m_range:
        v1 = parse_val(m_range.group(1), m_range.group(2) or m_range.group(4))
        v2 = parse_val(m_range.group(3), m_range.group(4))
        return (min(v1, v2), max(v1, v2))

    # Detect single budget value
    val: float | None = None
    m_million = re.search(r"(\d+(?:[.,]\d+)?)\s*(?:m\b|millions?|mdh)", norm_msg)
    if m_million:
        val = float(m_million.group(1).replace(",", ".")) * 1_000_000
    else:
        m_k = re.search(r"(\d+(?:[.,]\d+)?)\s*k\b", norm_msg)
        if m_k:
            val = float(m_k.group(1).replace(",", ".")) * 1_000
        else:
            m_num = re.search(r"(\d[\d\s]{3,})\s*(?:mad|dh|dirhams?)?", norm_msg)
            if m_num:
                digits = re.sub(r"\s+", "", m_num.group(1))
                if digits.isdigit() and float(digits) >= 1500:
                    val = float(digits)

    if val is None:
        return None, None
    if re.search(r"\b(plus de|minimum|min|a partir de|au moins|superieur)\b", norm_msg):
        return val, None
    return None, val


def _extract_criteria(msg: str, db: Session) -> dict[str, Any]:
    n = _norm(msg)
    criteria: dict[str, Any] = {}

    cities = _extract_all_cities(n)
    if cities:
        criteria["city"] = cities[0]

    nbs = db.query(Neighborhood).all()
    for nb in nbs:
        nb_norm = _norm(nb.name)
        if len(nb_norm) >= 4 and re.search(rf"\b{re.escape(nb_norm)}\b", n):
            criteria["neighborhood"] = nb.name
            criteria["city"] = nb.city
            break

    if re.search(r"\b(louer|location|loyer|mensuel|bail)\b", n):
        criteria["transaction_type"] = "location"
    elif re.search(r"\b(acheter|achat|vente|vendre|investir)\b", n):
        criteria["transaction_type"] = "vente"

    for tok, ptype in PROPERTY_TYPES:
        if re.search(rf"\b{re.escape(tok)}s?\b", n):
            criteria["property_type"] = ptype
            break

    if re.search(r"\bpiscine\b", n):
        criteria["has_pool"] = True
    if re.search(r"\bjardin\b", n):
        criteria["has_garden"] = True
    if re.search(r"\b(parking|garage|stationnement)\b", n):
        criteria["has_parking"] = True
    if re.search(r"\bascenseur\b", n):
        criteria["has_elevator"] = True

    m_rooms = re.search(r"(\d+)\s*(?:pieces?|p\b|chambres?)", n)
    if m_rooms:
        criteria["min_rooms"] = int(m_rooms.group(1))
    elif re.search(r"\b(famille|familial|grand)\b", n):
        criteria["min_rooms"] = 4

    m_surf = re.search(r"(\d+)\s*(?:m2|m²|metres?)", n)
    if m_surf:
        criteria["min_surface"] = float(m_surf.group(1))

    min_p, max_p = _extract_budget(n)
    if min_p:
        criteria["min_price"] = min_p
    if max_p:
        criteria["max_price"] = max_p

    if re.search(r"\b(moins cher|pas cher|abordable|economique|petit prix)\b", n):
        criteria["sort_by"] = "price_asc"
    elif re.search(r"\b(luxe|prestigieux|haut de gamme|plus cher|exception)\b", n):
        criteria["sort_by"] = "price_desc"
    elif re.search(r"\b(plus grand|spacieux|grande surface)\b", n):
        criteria["sort_by"] = "surface_desc"
    elif re.search(r"\b(recent|nouveau|nouveaute|dernier)\b", n):
        criteria["sort_by"] = "newest"

    return criteria


def _build_search_link(criteria: dict[str, Any]) -> str:
    params: dict[str, str] = {}
    for k in (
        "city",
        "neighborhood",
        "transaction_type",
        "property_type",
        "min_price",
        "max_price",
        "min_surface",
        "min_rooms",
        "sort_by",
        "q",
    ):
        if criteria.get(k) is not None and criteria.get(k) != "":
            params[k] = str(criteria[k])
    for bool_key in ("has_pool", "has_garden", "has_parking", "has_elevator"):
        if criteria.get(bool_key):
            params[bool_key] = "true"
    qs = urlencode(params)
    return f"/recherche?{qs}" if qs else "/recherche"


def _welcome_message(user: User) -> dict[str, Any]:
    now = datetime.now(timezone.utc).isoformat()
    return {
        "id": f"m-welcome-{uuid.uuid4().hex[:8]}",
        "role": "assistant",
        "text": (
            f"Bonjour **{user.full_name}** ! Je suis **AtlasBot**, votre assistant personnel connecté en direct à vos données et aux **30 000 biens** AtlasImmo.\n\n"
            "Demandez-moi par exemple :\n"
            "- *« Résume toutes mes données (visites, alertes, favoris) »*\n"
            "- *« Compare les prix au m² entre Casablanca et Rabat »*\n"
            "- *« Trouve une villa avec piscine à Marrakech moins de 12M »*\n"
            "- *« Simule un crédit de 2M MAD sur 20 ans »*"
        ),
        "actions": [
            {"label": "Explorer la carte", "to": "/recherche"},
            {"label": "Mes alertes & favoris", "to": "/favoris-alertes"},
            {"label": "Mes visites", "to": "/visites"},
        ],
        "properties": [],
        "createdAt": now,
    }


def _serialize_conversation(conv: AssistantConversation) -> dict[str, Any]:
    return {
        "id": str(conv.id),
        "title": conv.title,
        "updatedAt": conv.updated_at.isoformat() if conv.updated_at else datetime.now(timezone.utc).isoformat(),
        "messages": conv.messages or [],
    }


def _get_owned_conversation(db: Session, conversation_id: str, user: User) -> AssistantConversation:
    try:
        cid = uuid.UUID(str(conversation_id))
    except ValueError:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation introuvable.")
    conv = db.query(AssistantConversation).filter(AssistantConversation.id == cid).first()
    if conv is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation introuvable.")
    if conv.user_id != user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Accès refusé : cette conversation appartient à un autre utilisateur.",
        )
    return conv


def _load_user_snapshot(db: Session, user: User) -> dict[str, Any]:
    # Visits scoped to current user role
    if user.role == "client":
        v_q = db.query(Visit).filter(Visit.client_id == user.id)
    elif user.role == "agent":
        ag = db.query(Agent).filter(Agent.user_id == user.id).first()
        v_q = db.query(Visit).filter(Visit.agent_id == ag.id) if ag else db.query(Visit).filter(Visit.client_id == user.id)
    else:
        v_q = db.query(Visit)

    visits_rows = (
        v_q.order_by(Visit.scheduled_start.desc())
        .limit(12)
        .all()
    )
    visits_data = []
    for v in visits_rows:
        prop = db.get(Property, v.property_id)
        agent = db.get(Agent, v.agent_id)
        agent_user = agent.user if agent else None
        visits_data.append(
            {
                "id": str(v.id),
                "status": v.status,
                "status_label": STATUS_LABELS.get(v.status, v.status),
                "scheduled_start": v.scheduled_start,
                "property_id": str(v.property_id),
                "property_title": prop.title if prop else "Bien",
                "city": prop.city if prop else "",
                "neighborhood": prop.neighborhood if prop else "",
                "address": prop.address if prop else "",
                "agent_name": agent_user.full_name if agent_user else "Conseiller AtlasImmo",
                "agent_phone": agent_user.phone if agent_user else None,
            }
        )

    fav_rows = (
        db.query(Favorite, Property)
        .join(Property, Favorite.property_id == Property.id)
        .filter(Favorite.user_id == user.id)
        .order_by(Favorite.created_at.desc())
        .limit(10)
        .all()
    )
    favorites_data = [
        {
            "id": str(p.id),
            "title": p.title,
            "city": p.city,
            "neighborhood": p.neighborhood,
            "address": p.address,
            "price_mad": float(p.price_mad),
            "surface_m2": float(p.surface_m2),
            "transaction_type": p.transaction_type,
            "image": ((p.images or [])[0] if p.images else "/images/hero-villa-anfa.jpg"),
        }
        for _, p in fav_rows
    ]

    saved_searches = (
        db.query(SavedSearch)
        .filter(SavedSearch.user_id == user.id)
        .order_by(SavedSearch.created_at.desc())
        .all()
    )

    alert_rows = (
        db.query(Alert, SavedSearch, Property)
        .join(SavedSearch, Alert.saved_search_id == SavedSearch.id)
        .join(Property, Alert.property_id == Property.id)
        .filter(Alert.user_id == user.id)
        .order_by(Alert.created_at.desc())
        .limit(12)
        .all()
    )
    alerts_data = [
        {
            "id": str(a.id),
            "search_name": s.name,
            "property_id": str(p.id),
            "property_title": p.title,
            "city": p.city,
            "neighborhood": p.neighborhood,
            "price_mad": float(p.price_mad),
            "transaction_type": p.transaction_type,
            "is_read": a.is_read,
            "email_sent_at": a.email_sent_at,
            "created_at": a.created_at,
        }
        for a, s, p in alert_rows
    ]

    notifications = (
        db.query(ClientNotification)
        .filter(ClientNotification.user_id == user.id)
        .order_by(ClientNotification.created_at.desc())
        .limit(10)
        .all()
    )

    tx_q = db.query(Transaction).filter(Transaction.client_id == user.id) if user.role == "client" else db.query(Transaction)
    tx_rows = tx_q.order_by(Transaction.created_at.desc()).limit(8).all()
    tx_data = []
    for t in tx_rows:
        p = db.get(Property, t.property_id)
        tx_data.append(
            {
                "id": str(t.id),
                "transaction_type": t.transaction_type,
                "amount_mad": float(t.amount_mad),
                "status": t.status,
                "property_title": p.title if p else "Bien",
                "city": p.city if p else "",
                "created_at": t.created_at,
            }
        )

    return {
        "visits": visits_data,
        "favorites": favorites_data,
        "saved_searches": saved_searches,
        "alerts": alerts_data,
        "notifications": notifications,
        "transactions": tx_data,
    }


def _recover_conversation_context(conv: AssistantConversation) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    last_criteria: dict[str, Any] = {}
    last_properties: list[dict[str, Any]] = []
    for m in reversed(conv.messages or []):
        if m.get("role") == "assistant":
            if not last_properties and m.get("properties"):
                last_properties = list(m["properties"])
            if not last_criteria and isinstance(m.get("meta"), dict) and m["meta"].get("criteria"):
                last_criteria = dict(m["meta"]["criteria"])
        if last_criteria and last_properties:
            break
    return last_criteria, last_properties


def _format_property_preview(it: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": str(it["id"]),
        "title": it["title"],
        "city": it["city"],
        "neighborhood": it["neighborhood"],
        "address": it.get("address", ""),
        "price_mad": float(it["price_mad"]),
        "surface_m2": float(it["surface_m2"]),
        "transaction_type": it["transaction_type"],
        "image": (it.get("images") or ["/images/hero-villa-anfa.jpg"])[0],
    }


def _build_assistant_reply(
    raw: str, db: Session, user: User, conv: AssistantConversation
) -> dict[str, Any]:
    n = _norm(raw)
    prev_criteria, prev_properties = _recover_conversation_context(conv)
    snap = _load_user_snapshot(db, user)

    # 1. Ordinal / follow-up reference to previously shown properties ("le premier", "2eme", "son adresse", "détails du 1er")
    ordinal_idx: int | None = None
    if re.search(r"\b(premier|premiere|1er|1ere|numero 1|n°1)\b", n):
        ordinal_idx = 0
    elif re.search(r"\b(deuxieme|2eme|2e|second|seconde|numero 2|n°2)\b", n):
        ordinal_idx = 1
    elif re.search(r"\b(troisieme|3eme|3e|numero 3|n°3)\b", n):
        ordinal_idx = 2
    elif re.search(r"\b(quatrieme|4eme|4e|numero 4|n°4)\b", n):
        ordinal_idx = 3

    if ordinal_idx is not None and prev_properties and ordinal_idx < len(prev_properties):
        target_id = prev_properties[ordinal_idx]["id"]
        try:
            prop = db.get(Property, uuid.UUID(target_id))
        except ValueError:
            prop = None
        if prop:
            ag = db.get(Agent, prop.agent_id)
            ag_user = ag.user if ag else None
            agency = db.get(Agency, prop.agency_id)
            amenities = []
            if prop.has_pool:
                amenities.append("Piscine")
            if prop.has_garden:
                amenities.append("Jardin")
            if prop.has_parking:
                amenities.append("Parking")
            if prop.has_elevator:
                amenities.append("Ascenseur")
            m2_fmt = f"{round(float(prop.price_per_m2)):,}".replace(",", " ")
            return {
                "reply": (
                    f"### {prop.title}\n"
                    f"- **Localisation exacte :** {prop.address} — **{prop.neighborhood}, {prop.city}**\n"
                    f"- **Coordonnées GPS :** `{prop.latitude:.5f}, {prop.longitude:.5f}`\n"
                    f"- **Prix :** **{_fmt_mad(float(prop.price_mad), prop.transaction_type)}** ({m2_fmt} MAD/m²)\n"
                    f"- **Caractéristiques :** {prop.surface_m2} m² · {prop.rooms} pièces ({prop.bedrooms} ch., {prop.bathrooms} sdb)"
                    + (f" · Étage {prop.floor}" if prop.floor is not None else "")
                    + (f"\n- **Atouts :** {', '.join(amenities)}" if amenities else "")
                    + f"\n- **Conseiller dédié :** {ag_user.full_name if ag_user else 'AtlasImmo'} ({agency.name if agency else ''}) — {ag_user.phone or '' if ag_user else ''}\n\n"
                    + f"{prop.description}"
                ),
                "actions": [
                    {"label": "Ouvrir la fiche & réserver une visite", "to": f"/biens/{prop.id}"},
                    {"label": f"Voir {prop.neighborhood} sur la carte", "to": f"/recherche?city={prop.city}&neighborhood={prop.neighborhood}"},
                ],
                "properties": [prev_properties[ordinal_idx]],
                "intent": "property_detail_followup",
                "meta": {"criteria": prev_criteria},
            }

    # 2. Complete personal data briefing ("résume mes données", "mon compte", "mon profil", "toutes mes infos")
    if re.search(
        r"\b(mes donnees|mon compte|mon profil|mes informations|mes infos|qui suis|resume|tableau de bord|tout sur moi|mon espace)\b",
        n,
    ):
        visits = snap["visits"]
        favs = snap["favorites"]
        searches = snap["saved_searches"]
        alerts = snap["alerts"]
        notifs = snap["notifications"]
        txs = snap["transactions"]

        confirmed_v = sum(1 for v in visits if v["status"] == "confirmee")
        pending_v = sum(1 for v in visits if v["status"] == "planifiee")
        unread_alerts = sum(1 for a in alerts if not a["is_read"])
        unread_notifs = sum(1 for nt in notifs if not nt.is_read)

        lines = [
            f"### Synthèse de votre espace personnel ({user.full_name})",
            f"- **Identité :** `{user.email}` · Rôle : **{user.role.upper()}**"
            + (f" · Tél : {user.phone}" if user.phone else ""),
            f"- **Visites :** **{len(visits)}** au total ({confirmed_v} confirmée(s), {pending_v} en attente)",
            f"- **Favoris :** **{len(favs)}** bien(s) enregistré(s)",
            f"- **Recherches sauvegardées :** **{len(searches)}** alerte(s) active(s) Percolator",
            f"- **Alertes & Notifications :** **{len(alerts)}** alerte(s) ({unread_alerts} non lue(s)) · **{len(notifs)}** notification(s) ({unread_notifs} non lue(s))",
            f"- **Transactions / Dossiers :** **{len(txs)}**",
        ]
        if visits:
            v0 = visits[0]
            lines.append(
                f"\n**Dernière visite :** *{v0['property_title']}* ({v0['neighborhood']}, {v0['city']}) le **{_fmt_dt(v0['scheduled_start'])}** — Statut : **{v0['status_label']}**."
            )
        if alerts:
            a0 = alerts[0]
            lines.append(
                f"**Dernière alerte e-mail :** *{a0['property_title']}* ({_fmt_mad(a0['price_mad'], a0['transaction_type'])})"
                + (f" — e-mail envoyé le {_fmt_dt(a0['email_sent_at'])}" if a0["email_sent_at"] else "")
            )
        return {
            "reply": "\n".join(lines),
            "actions": [
                {"label": "Mes visites", "to": "/visites"},
                {"label": "Mes alertes & favoris", "to": "/favoris-alertes"},
                {"label": "Explorer les biens", "to": "/recherche"},
            ],
            "properties": favs[:2],
            "intent": "account_summary",
            "meta": {"criteria": prev_criteria},
        }

    # 3. Visits details (strictly scoped to user's actual rows)
    if re.search(r"\b(visite|visites|rendez-vous|rdv|creneau|agenda)\b", n) and not re.search(
        r"\b(reserver|prendre|organiser|comment)\b", n
    ):
        visits = snap["visits"]
        if not visits:
            return {
                "reply": (
                    f"Vous n'avez aucune visite enregistrée pour le moment sur **{user.email}**.\n\n"
                    "Pour en planifier une, ouvrez la fiche d'un bien et choisissez votre créneau (la disponibilité est vérifiée sans double réservation)."
                ),
                "actions": [{"label": "Trouver un bien à visiter", "to": "/recherche"}],
                "properties": [],
                "intent": "visits_empty",
            }
        bullet_lines = []
        for v in visits[:6]:
            bullet_lines.append(
                f"- **{v['status_label']}** — *{v['property_title']}* ({v['neighborhood']}, {v['city']})\n"
                f"  📅 {_fmt_dt(v['scheduled_start'])} · 📍 {v['address']} · 👤 {v['agent_name']}"
                + (f" ({v['agent_phone']})" if v["agent_phone"] else "")
            )
        return {
            "reply": f"### Vos visites ({len(visits)} au total)\n" + "\n".join(bullet_lines),
            "actions": [{"label": "Gérer mon agenda des visites", "to": "/visites"}],
            "properties": [],
            "intent": "visits_detail",
        }

    # 4. Favorites details
    if re.search(r"\b(favori|favoris|coup de coeur|coups de coeur|aimes?|sauvegarde.*bien)\b", n):
        favs = snap["favorites"]
        if not favs:
            return {
                "reply": "Vous n'avez encore aucun bien dans vos favoris. Cliquez sur le ❤️ sur n'importe quelle annonce pour le retrouver ici !",
                "actions": [{"label": "Explorer les annonces", "to": "/recherche"}],
                "properties": [],
                "intent": "favorites_empty",
            }
        fav_lines = [
            f"- **{f['title']}** — {f['neighborhood']}, {f['city']} (**{_fmt_mad(f['price_mad'], f['transaction_type'])}**, {f['surface_m2']} m²)"
            for f in favs[:5]
        ]
        return {
            "reply": f"### Vos biens favoris ({len(favs)})\n" + "\n".join(fav_lines),
            "actions": [{"label": "Ouvrir mes favoris", "to": "/favoris-alertes"}],
            "properties": favs[:3],
            "intent": "favorites_detail",
        }

    # 5. Saved searches, alerts & email notifications details
    if re.search(
        r"\b(alerte|alertes|notification|notifications|sauvegarde|percolator|email|emails|mail|mails|recu)\b",
        n,
    ):
        searches = snap["saved_searches"]
        alerts = snap["alerts"]
        notifs = snap["notifications"]
        lines = [f"### Vos recherches sauvegardées & alertes ({user.email})"]

        if searches:
            lines.append("**Recherches actives :**")
            for s in searches[:5]:
                c = s.criteria or {}
                parts = [str(v) for k, v in c.items() if k in ("city", "neighborhood", "transaction_type", "property_type") and v]
                if c.get("max_price"):
                    parts.append(f"max {_fmt_mad(float(c['max_price']))}")
                if c.get("has_pool"):
                    parts.append("piscine")
                lines.append(
                    f"- **{s.name}** ({', '.join(parts) or 'critères personnalisés'}) · E-mail : **{'Activé' if s.email_alerts else 'Désactivé'}**"
                )
        else:
            lines.append("- Aucune recherche sauvegardée active pour l'instant.")

        if alerts:
            lines.append(f"\n**Alertes déclenchées ({len(alerts)}) :**")
            for a in alerts[:4]:
                mail_info = f"e-mail envoyé le {_fmt_dt(a['email_sent_at'])}" if a["email_sent_at"] else "notification in-app"
                lines.append(
                    f"- *{a['property_title']}* ({a['neighborhood']}, {a['city']}) · **{_fmt_mad(a['price_mad'], a['transaction_type'])}** ({mail_info})"
                )

        if notifs:
            lines.append(f"\n**Dernières notifications e-mail ({len(notifs)}) :**")
            for nt in notifs[:4]:
                lines.append(f"- **{nt.title}** ({_fmt_dt(nt.created_at)})")

        return {
            "reply": "\n".join(lines),
            "actions": [
                {"label": "Voir mes alertes & favoris", "to": "/favoris-alertes"},
                {"label": "Créer une nouvelle alerte", "to": "/recherche"},
            ],
            "properties": [],
            "intent": "alerts_detail",
        }

    # 6. Transactions details
    if re.search(r"\b(transaction|transactions|dossier|dossiers|contrat|contrats|mes achats)\b", n):
        txs = snap["transactions"]
        if not txs:
            return {
                "reply": "Vous n'avez aucune transaction immobilière enregistrée pour l'instant.",
                "actions": [{"label": "Explorer les biens", "to": "/recherche"}],
                "properties": [],
                "intent": "transactions_empty",
            }
        tx_lines = [
            f"- **{STATUS_LABELS.get(t['status'], t['status'])}** — *{t['property_title']}* ({t['city']}) · **{_fmt_mad(t['amount_mad'], t['transaction_type'])}** ({_fmt_dt(t['created_at'])})"
            for t in txs[:6]
        ]
        return {
            "reply": f"### Vos dossiers & transactions ({len(txs)})\n" + "\n".join(tx_lines),
            "actions": [{"label": "Explorer les biens", "to": "/recherche"}],
            "properties": [],
            "intent": "transactions_detail",
        }

    # 7. Mortgage / Credit / Notary fee simulator
    if re.search(r"\b(credit|emprunt|mensualite|mensualites|simule|simulation|notaire|frais|enregistrement|taux|financement|banque)\b", n):
        _, parsed_price = _extract_budget(n)
        principal = parsed_price
        if principal is None and prev_properties:
            principal = float(prev_properties[0]["price_mad"])
        if principal is None:
            principal = 2_000_000.0

        m_years = re.search(r"(\d{1,2})\s*ans?", n)
        years = int(m_years.group(1)) if m_years and 5 <= int(m_years.group(1)) <= 30 else 20
        m_rate = re.search(r"(\d+(?:[.,]\d+)?)\s*%", n)
        annual_rate = float(m_rate.group(1).replace(",", ".")) if m_rate else 4.5

        monthly_rate = (annual_rate / 100.0) / 12.0
        months = years * 12
        monthly_payment = (
            principal * (monthly_rate * ((1 + monthly_rate) ** months)) / (((1 + monthly_rate) ** months) - 1)
            if monthly_rate > 0
            else principal / months
        )
        notary_fees = principal * 0.065  # ~4% enregistrement + 1.5% conservation + ~1% notaire
        return {
            "reply": (
                f"### Simulation financière au Maroc ({_fmt_mad(principal)})\n"
                f"| Poste | Estimation |\n"
                f"|---|---|\n"
                f"| Montant financé ({years} ans à {annual_rate:.2f} %) | **{_fmt_mad(principal)}** |\n"
                f"| Mensualité estimée | **{_fmt_mad(monthly_payment)} / mois** |\n"
                f"| Frais d'acquisition totaux (~6,5 %) | **{_fmt_mad(notary_fees)}** |\n"
                f"| Détail frais (Enregistrement 4 % + Conservation 1,5 % + Notaire ~1 %) | Inclus ci-dessus |\n\n"
                "Précisez un montant, une durée *(ex. « 15 ans »)* ou un taux *(ex. « 4.2 % »)* pour recalculer instantanément !"
            ),
            "actions": [
                {"label": "Chercher dans ce budget", "to": f"/recherche?transaction_type=vente&max_price={int(principal)}"},
                {"label": "Comparer les prix au m²", "to": "/dashboard"},
            ],
            "properties": [],
            "intent": "financial_simulation",
        }

    # 8. City Comparison, Neighborhood Ranking & Price/m² Analytics
    cities_mentioned = _extract_all_cities(n)
    is_comparison = bool(re.search(r"\b(compare|comparer|comparaison|difference|entre|vs|versus|meilleur|moins cher|plus cher|classement)\b", n))
    is_analytics = bool(re.search(r"(prix.*m2|prix.*m²|m2|m²|moyen|statistique|marche|tendance)", n))
    is_neighborhood_guide = bool(re.search(r"\b(quels? quartiers?|liste.*quartiers?|quartiers? de|quartiers? a|villes? couvertes?)\b", n))

    if is_comparison or is_analytics or is_neighborhood_guide:
        try:
            es = get_es_client()
            if len(cities_mentioned) >= 2 or (is_comparison and len(cities_mentioned) == 0):
                target_cities = cities_mentioned if len(cities_mentioned) >= 2 else ["Casablanca", "Rabat", "Marrakech", "Tanger"]
                rows_md = ["| Ville | Vente (MAD/m²) | Location (MAD/m²/mois) | Annonces totales |", "|---|---|---|---|"]
                for c in target_cities[:6]:
                    an = get_price_per_m2_analytics(es, city=c)
                    v_m2 = f"{round(an['vente']['avg_price_m2']):,}".replace(",", " ")
                    l_m2 = f"{round(an['location']['avg_price_m2']):,}".replace(",", " ")
                    tot = f"{an['vente']['total'] + an['location']['total']:,}".replace(",", " ")
                    rows_md.append(f"| **{c}** | {v_m2} | {l_m2} | {tot} |")
                return {
                    "reply": "### Comparatif en direct du marché (Elasticsearch)\n" + "\n".join(rows_md),
                    "actions": [{"label": "Ouvrir le Dashboard Prix au m²", "to": "/dashboard"}],
                    "properties": [],
                    "intent": "city_comparison",
                }

            city = cities_mentioned[0] if cities_mentioned else None
            an = get_price_per_m2_analytics(es, city=city)
            v_nbs = sorted(an["vente"]["neighborhoods"], key=lambda x: x["avg_price_m2"])
            l_nbs = {x["neighborhood"]: x for x in an["location"]["neighborhoods"]}
            scope = f"à **{city}**" if city else "au **Maroc (8 villes)**"
            header = (
                f"### Analyse du marché {scope} (Elasticsearch)\n"
                f"- **Moyenne Vente :** {round(an['vente']['avg_price_m2']):,} MAD/m² ({an['vente']['total']:,} annonces)\n"
                f"- **Moyenne Location :** {round(an['location']['avg_price_m2']):,} MAD/m²/mois ({an['location']['total']:,} annonces)\n\n"
            ).replace(",", " ")

            if v_nbs:
                table = ["| Quartier | Vente (MAD/m²) | Location (MAD/m²/mois) | Biens |", "|---|---|---|---|"]
                display_nbs = list(reversed(v_nbs))[:8] if re.search(r"\b(plus cher|luxe|haut)\b", n) else v_nbs[:8]
                for x in display_nbs:
                    loc_x = l_nbs.get(x["neighborhood"])
                    loc_val = f"{round(loc_x['avg_price_m2']):,}".replace(",", " ") if loc_x else "—"
                    table.append(
                        f"| **{x['neighborhood']}** ({x['city']}) | {round(x['avg_price_m2']):,} | {loc_val} | {x['count']} |".replace(",", " ")
                    )
                header += "\n".join(table)

            return {
                "reply": header,
                "actions": [
                    {"label": "Dashboard Prix au m²", "to": "/dashboard"},
                    {"label": f"Explorer {city or 'le catalogue'}", "to": f"/recherche{f'?city={city}' if city else ''}"},
                ],
                "properties": [],
                "intent": "analytics",
            }
        except Exception:
            q_v = db.query(func.avg(Property.price_per_m2), func.count(Property.id)).filter(
                Property.status == "disponible", Property.transaction_type == "vente"
            )
            q_l = db.query(func.avg(Property.price_per_m2), func.count(Property.id)).filter(
                Property.status == "disponible", Property.transaction_type == "location"
            )
            if cities_mentioned:
                q_v = q_v.filter(Property.city == cities_mentioned[0])
                q_l = q_l.filter(Property.city == cities_mentioned[0])
            va, vc = q_v.one()
            la, lc = q_l.one()
            return {
                "reply": (
                    f"Moyennes PostgreSQL : **Vente {round(float(va or 0)):,} MAD/m²** ({vc} biens) · **Location {round(float(la or 0)):,} MAD/m²/mois** ({lc} biens)."
                ).replace(",", " "),
                "actions": [{"label": "Dashboard Prix au m²", "to": "/dashboard"}],
                "properties": [],
                "intent": "analytics",
            }

    # 9. Agencies & Advisors directory
    if re.search(r"\b(agence|agences|conseiller|conseillers|agent|agents|equipe|contact)\b", n):
        ag_q = db.query(Agency)
        if cities_mentioned:
            ag_q = ag_q.filter(Agency.city == cities_mentioned[0])
        agencies = ag_q.order_by(Agency.city, Agency.name).limit(6).all()
        lines = [f"### Agences partenaires AtlasImmo{f' à {cities_mentioned[0]}' if cities_mentioned else ''}"]
        for ag in agencies:
            lines.append(f"- **{ag.name}** ({ag.city}) — 📍 {ag.address} · 📞 {ag.phone} · ✉️ {ag.email}")
        return {
            "reply": "\n".join(lines),
            "actions": [{"label": "Explorer les biens", "to": "/recherche"}],
            "properties": [],
            "intent": "agencies",
        }

    # 10. Architecture / Technical / PG vs ES / Outbox / Supervision
    if re.search(
        r"\b(postgres|postgis|elasticsearch|architecture|outbox|percolator|base de donnees|sql|nosql|tp|projet|kibana|pgadmin|supervision|coherence|sync)\b",
        n,
    ):
        pg_cnt = db.query(Property).count()
        pending_ob = db.query(OutboxEvent).filter(OutboxEvent.status == "pending").count()
        dlq_cnt = db.query(SyncDeadLetter).filter(SyncDeadLetter.resolved.is_(False)).count()
        return {
            "reply": (
                "### Architecture Hybride AtlasImmo (En direct)\n"
                f"- **PostgreSQL + PostGIS (ACID) :** gère actuellement **{pg_cnt:,} biens**, agences, agents, propriétaires, visites sans chevauchement (index GiST), transactions, historique privé du chatbot et table Outbox (**{pending_ob}** événement(s) en attente, **{dlq_cnt}** dead letter non résolue).\n"
                "- **Elasticsearch :** indexe les mêmes UUID pour la recherche floue en français, les facettes dynamiques, la recherche par rayon/polygone, le prix moyen au m² et les alertes **Percolator**."
            ).replace(",", " "),
            "actions": [
                {"label": "Voir l'Architecture", "to": "/architecture"},
                {"label": "Supervision PG ↔ ES", "to": "/supervision"},
            ],
            "properties": [],
            "intent": "architecture",
        }

    # 11. Contextual Multi-Turn Property Search (new criteria OR conversational follow-up refinement)
    criteria = _extract_criteria(raw, db)
    is_refinement = bool(
        prev_criteria
        and re.search(
            r"^(et\b|plutot\b|sinon\b|avec\b|sans\b|moins\b|plus\b|sous\b|max\b|autres?\b|pareil\b)",
            n,
        )
    )
    if is_refinement:
        merged = dict(prev_criteria)
        merged.update(criteria)
        if criteria.get("city") and criteria.get("city") != prev_criteria.get("city") and "neighborhood" not in criteria:
            merged.pop("neighborhood", None)
        criteria = merged

    has_structured = bool(criteria)
    search_tokens_requested = has_structured or bool(
        re.search(
            r"\b(cherche|trouve|trouver|biens?|maison|logement|combien|disponible|offre|annonce|quartier|autour|carte|polygone|habiter|recommande|propose|montre)\b",
            n,
        )
    )

    if search_tokens_requested:
        if not has_structured:
            criteria["q"] = raw
        try:
            es = get_es_client()
            res = search_properties(es, criteria=criteria, page=1, page_size=8, sort_by=criteria.get("sort_by", "relevance"))
            total = res.get("total", 0)
            items = res.get("items", [])
            used_fallback = False
            if total == 0 and criteria.get("q"):
                # Relax free-text keyword and retry cleanly
                relaxed = {k: v for k, v in criteria.items() if k != "q"}
                res = search_properties(es, criteria=relaxed, page=1, page_size=8, sort_by=relaxed.get("sort_by", "newest"))
                total = res.get("total", 0)
                items = res.get("items", [])
                criteria = relaxed
                used_fallback = True

            live_items = []
            for it in items:
                try:
                    if db.get(Property, uuid.UUID(str(it["id"]))) is not None:
                        live_items.append(it)
                except ValueError:
                    continue
                if len(live_items) >= 4:
                    break
            items = live_items

            previews = [_format_property_preview(it) for it in items]
            search_link = _build_search_link(criteria)

            avg_m2_text = ""
            if items:
                avg_m2 = sum(float(it.get("price_per_m2") or 0) for it in items) / len(items)
                avg_m2_text = f" Sur ces meilleures annonces, le prix moyen est autour de **{round(avg_m2):,} MAD/m²**.".replace(",", " ")

            crit_desc_parts = []
            if criteria.get("property_type"):
                crit_desc_parts.append(criteria["property_type"])
            if criteria.get("transaction_type"):
                crit_desc_parts.append(f"en {criteria['transaction_type']}")
            if criteria.get("neighborhood"):
                crit_desc_parts.append(f"à {criteria['neighborhood']}")
            if criteria.get("city"):
                crit_desc_parts.append(f"({criteria['city']})")
            if criteria.get("has_pool"):
                crit_desc_parts.append("avec piscine")
            if criteria.get("max_price"):
                crit_desc_parts.append(f"≤ {_fmt_mad(float(criteria['max_price']))}")
            crit_desc = " ".join(crit_desc_parts)

            reply = (
                (
                    f"J'ai trouvé **{total:,} bien(s) disponible(s)**"
                    + (f" pour *{crit_desc}*" if crit_desc else "")
                    + "."
                    + avg_m2_text
                ).replace(",", " ")
                + ("\n\nVoici les meilleures correspondances (cliquez sur une annonce pour voir son emplacement exact ou demandez-moi *« détails du 1er »*) :" if previews else "")
            )
            if used_fallback and previews:
                reply = "Je n'ai pas trouvé ce mot exact, voici donc les biens correspondants les plus pertinents :\n\n" + reply

            return {
                "reply": reply,
                "actions": [{"label": f"Voir les {total:,} résultats sur la carte".replace(",", " "), "to": search_link}],
                "properties": previews,
                "intent": "property_search",
                "meta": {"criteria": criteria},
            }
        except Exception:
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
            rows = pg_q.order_by(Property.published_at.desc()).limit(4).all()
            previews = [
                {
                    "id": str(it.id),
                    "title": it.title,
                    "city": it.city,
                    "neighborhood": it.neighborhood,
                    "address": it.address,
                    "price_mad": float(it.price_mad),
                    "surface_m2": float(it.surface_m2),
                    "transaction_type": it.transaction_type,
                    "image": ((it.images or [])[0] if it.images else "/images/hero-villa-anfa.jpg"),
                }
                for it in rows
            ]
            return {
                "reply": f"J'ai trouvé **{total:,} bien(s) disponible(s)** dans la base PostgreSQL.".replace(",", " "),
                "actions": [{"label": "Voir sur la carte", "to": _build_search_link(criteria)}],
                "properties": previews,
                "intent": "property_search",
                "meta": {"criteria": criteria},
            }

    # 12. Greetings & polite conversational turns
    if re.fullmatch(r"(bonjour|salut|bonsoir|hello|hi|coucou|salam|ca va|yo|hey)[!.\s?]*", n):
        return {
            "reply": (
                f"Bonjour **{user.full_name}** ! Ravi de vous retrouver sur votre assistant privé.\n\n"
                f"À cet instant, votre compte compte **{len(snap['visits'])} visite(s)**, **{len(snap['favorites'])} favori(s)** et **{len(snap['alerts'])} alerte(s)**.\n"
                "Que souhaitez-vous faire ? Chercher un bien, vérifier vos données ou simuler un budget ?"
            ),
            "actions": [
                {"label": "Résumé de mes données", "to": "/favoris-alertes"},
                {"label": "Explorer les biens", "to": "/recherche"},
            ],
            "properties": [],
            "intent": "greeting",
        }

    if re.search(r"\b(merci|parfait|top|genial|super|bravo|ok|daccord|d'accord|compris)\b", n):
        return {
            "reply": f"Avec plaisir **{user.full_name}** ! Dites-moi dès que vous souhaitez affiner une recherche, consulter un quartier précis ou vérifier vos rendez-vous.",
            "actions": [{"label": "Explorer la carte", "to": "/recherche"}],
            "properties": [],
            "intent": "courtesy",
        }

    # 13. Universal intelligent assistant response grounded in user's data + live catalog
    total_avail = db.query(Property).filter(Property.status == "disponible").count()
    favs = snap["favorites"]
    searches = snap["saved_searches"]
    hint_line = ""
    if searches:
        hint_line = f"\n- Votre recherche sauvegardée active : **{searches[0].name}**"
    elif favs:
        hint_line = f"\n- Votre dernier favori : **{favs[0]['title']}** ({favs[0]['city']})"

    return {
        "reply": (
            f"Je suis connecté à votre espace privé (**{user.full_name}**) ainsi qu'aux **{total_avail:,} biens vérifiés** sur 8 villes marocaines.\n\n"
            "Pour vous donner une réponse exacte façon conseiller immobilier :\n"
            "- **Vos données personnelles :** demandez *« résume mes données »*, *« quelles sont mes visites ? »*, *« mes alertes et e-mails »* ou *« mes favoris »*.\n"
            "- **Recherche intelligente :** décrivez librement un bien *(ex. « villa avec piscine à Anfa moins de 12M »)* puis enchaînez *(ex. « détails du 1er » ou « et à Marrakech ? »)*.\n"
            "- **Marché & crédit :** demandez *« compare Casablanca et Rabat »* ou *« simule un crédit de 2M sur 20 ans »*."
            + hint_line
        ).replace(",", " "),
        "actions": [
            {"label": "Explorer la carte", "to": "/recherche"},
            {"label": "Mes alertes & favoris", "to": "/favoris-alertes"},
            {"label": "Prix au m²", "to": "/dashboard"},
        ],
        "properties": [],
        "intent": "general",
        "meta": {"criteria": prev_criteria},
    }


@router.get("/conversations")
def list_private_conversations(
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    rows = (
        db.query(AssistantConversation)
        .filter(AssistantConversation.user_id == user.id)
        .order_by(AssistantConversation.updated_at.desc())
        .limit(30)
        .all()
    )
    return {
        "user_id": str(user.id),
        "items": [_serialize_conversation(r) for r in rows],
    }


@router.post("/conversations", status_code=status.HTTP_201_CREATED)
def create_private_conversation(
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    conv = AssistantConversation(
        user_id=user.id,
        title="Nouvelle discussion",
        messages=[_welcome_message(user)],
    )
    db.add(conv)
    db.commit()
    db.refresh(conv)
    return _serialize_conversation(conv)


@router.get("/conversations/{conversation_id}")
def get_private_conversation(
    conversation_id: str,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    conv = _get_owned_conversation(db, conversation_id, user)
    return _serialize_conversation(conv)


@router.delete("/conversations/{conversation_id}")
def delete_private_conversation(
    conversation_id: str,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    conv = _get_owned_conversation(db, conversation_id, user)
    db.delete(conv)
    db.commit()
    return {"deleted": True, "id": conversation_id}


@router.post("/chat")
def chat_with_assistant(
    payload: ChatRequest,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
):
    raw = payload.message.strip()
    if payload.conversation_id:
        conv = _get_owned_conversation(db, payload.conversation_id, user)
    else:
        conv = AssistantConversation(
            user_id=user.id,
            title="Nouvelle discussion",
            messages=[_welcome_message(user)],
        )
        db.add(conv)
        db.flush()

    now_iso = datetime.now(timezone.utc).isoformat()
    existing_msgs = list(conv.messages or [])
    has_user_msg = any(m.get("role") == "user" for m in existing_msgs)

    user_msg = {
        "id": f"u-{uuid.uuid4().hex[:8]}",
        "role": "user",
        "text": raw,
        "createdAt": now_iso,
    }
    response_data = _build_assistant_reply(raw, db, user, conv)
    bot_now = datetime.now(timezone.utc).isoformat()
    bot_msg = {
        "id": f"b-{uuid.uuid4().hex[:8]}",
        "role": "assistant",
        "text": response_data["reply"],
        "actions": response_data.get("actions", []),
        "properties": response_data.get("properties", []),
        "meta": response_data.get("meta", {}),
        "createdAt": bot_now,
    }

    conv.messages = [*existing_msgs, user_msg, bot_msg]
    if not has_user_msg:
        conv.title = raw[:44] + ("…" if len(raw) > 44 else "")
    conv.updated_at = datetime.now(timezone.utc)
    flag_modified(conv, "messages")
    db.commit()
    db.refresh(conv)

    return {
        "conversation_id": str(conv.id),
        "title": conv.title,
        "updatedAt": conv.updated_at.isoformat() if conv.updated_at else bot_now,
        "reply": response_data["reply"],
        "actions": response_data.get("actions", []),
        "properties": response_data.get("properties", []),
        "intent": response_data.get("intent", "general"),
    }
