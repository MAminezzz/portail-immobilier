import logging
import smtplib
from email.message import EmailMessage

from app.config import settings

logger = logging.getLogger("atlasimmo.mailer")


def _deliver_email(msg: EmailMessage) -> bool:
    timeout = 12
    password = (
        settings.smtp_password.replace(" ", "")
        if "gmail" in settings.smtp_host.lower() and settings.smtp_password
        else settings.smtp_password
    )
    if settings.smtp_port == 465:
        with smtplib.SMTP_SSL(settings.smtp_host, settings.smtp_port, timeout=timeout) as server:
            if settings.smtp_user and password:
                server.login(settings.smtp_user, password)
            server.send_message(msg)
    else:
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=timeout) as server:
            if settings.smtp_use_tls:
                server.starttls()
            if settings.smtp_user and password:
                server.login(settings.smtp_user, password)
            server.send_message(msg)
    return True


def send_alert_email(
    to_email: str,
    user_name: str,
    search_name: str,
    property_title: str,
    property_city: str,
    property_neighborhood: str,
    price_mad: float,
    transaction_type: str,
    property_id: str,
) -> bool:
    unit = "MAD/mois" if transaction_type == "location" else "MAD"
    msg = EmailMessage()
    msg["Subject"] = f"[AtlasImmo Alerte] Nouveau bien pour « {search_name} »"
    msg["From"] = settings.mail_from
    msg["To"] = to_email
    msg.set_content(
        f"""Bonjour {user_name},

Une nouvelle annonce correspond à votre recherche sauvegardée « {search_name} » :

- Bien : {property_title}
- Localisation : {property_city} — {property_neighborhood}
- Transaction : {transaction_type.capitalize()}
- Prix : {price_mad:,.0f} {unit}

Consultez la fiche complète : http://localhost:5173/biens/{property_id}

Cordialement,
L'équipe AtlasImmo
"""
    )
    return _deliver_email(msg)


def send_saved_search_confirmation_email(
    to_email: str,
    user_name: str,
    search_name: str,
    matching_count: int,
) -> bool:
    msg = EmailMessage()
    msg["Subject"] = f"[AtlasImmo] Alerte activée : « {search_name} »"
    msg["From"] = settings.mail_from
    msg["To"] = to_email
    msg.set_content(
        f"""Bonjour {user_name},

Votre alerte immobilière « {search_name} » est désormais active sur AtlasImmo.

- Annonces actuellement disponibles correspondant à vos critères : {matching_count}
- Veille automatique : dès qu'un nouveau bien correspondant est publié par un conseiller, vous recevrez une notification dans l'application et un e-mail sur {to_email}.

Gérez vos alertes : http://localhost:5173/favoris-alertes

Cordialement,
L'équipe AtlasImmo
"""
    )
    return _deliver_email(msg)


def send_welcome_email(to_email: str, full_name: str) -> bool:
    msg = EmailMessage()
    msg["Subject"] = f"[AtlasImmo] Bienvenue sur AtlasImmo, {full_name} !"
    msg["From"] = settings.mail_from
    msg["To"] = to_email
    msg.set_content(
        f"""Bonjour {full_name},

Bienvenue sur AtlasImmo, votre portail immobilier de référence au Maroc !

Votre compte est désormais actif avec votre adresse {to_email}. Vous pouvez dès maintenant :
- Explorer plus de 30 000 biens géolocalisés sur la carte interactive (recherche par rayon ou polygone),
- Sauvegarder vos favoris et activer des alertes temps réel par e-mail,
- Réserver des visites privées avec nos conseillers immobiliers certifiés.

Accédez à la recherche : http://localhost:5173/recherche

À très bientôt sur AtlasImmo,
L'équipe AtlasImmo
"""
    )
    return _deliver_email(msg)


def send_visit_requested_email(
    to_email: str,
    client_name: str,
    property_title: str,
    property_address: str,
    agent_name: str,
    agent_phone: str | None,
    scheduled_start_str: str,
    property_id: str,
) -> bool:
    msg = EmailMessage()
    msg["Subject"] = f"[AtlasImmo Visite] Réservation enregistrée — {property_title}"
    msg["From"] = settings.mail_from
    msg["To"] = to_email
    phone_line = f"\n- Téléphone conseiller : {agent_phone}" if agent_phone else ""
    msg.set_content(
        f"""Bonjour {client_name},

Votre demande de réservation de visite a bien été enregistrée et transmise à votre conseiller :

- Bien concerné : {property_title}
- Adresse : {property_address}
- Créneau demandé : {scheduled_start_str}
- Conseiller dédié : {agent_name}{phone_line}
- Statut actuel : En attente de confirmation par le conseiller

Vous recevrez un e-mail ainsi qu'une notification dans votre interface client dès que le conseiller acceptera ou annulera ce rendez-vous.

Suivez votre visite : http://localhost:5173/visites
Fiche du bien : http://localhost:5173/biens/{property_id}

Cordialement,
L'équipe AtlasImmo
"""
    )
    return _deliver_email(msg)


def send_visit_status_email(
    to_email: str,
    client_name: str,
    property_title: str,
    property_address: str,
    agent_name: str,
    scheduled_start_str: str,
    new_status: str,
    property_id: str,
) -> bool:
    status_labels = {
        "confirmee": ("Confirmée par votre conseiller", "Votre demande de visite a été acceptée et confirmée."),
        "annulee": ("Annulée", "La visite planifiée a été annulée."),
        "terminee": ("Visite effectuée", "Merci pour votre visite avec votre conseiller AtlasImmo."),
    }
    title_label, intro = status_labels.get(new_status, (new_status, "Mise à jour de votre rendez-vous."))
    msg = EmailMessage()
    msg["Subject"] = f"[AtlasImmo Visite] {title_label} — {property_title}"
    msg["From"] = settings.mail_from
    msg["To"] = to_email
    msg.set_content(
        f"""Bonjour {client_name},

{intro}

- Bien concerné : {property_title}
- Adresse : {property_address}
- Créneau : {scheduled_start_str}
- Conseiller dédié : {agent_name}
- Statut : {title_label}

Retrouvez votre agenda complet sur : http://localhost:5173/visites
Fiche du bien : http://localhost:5173/biens/{property_id}

Cordialement,
L'équipe AtlasImmo
"""
    )
    return _deliver_email(msg)
