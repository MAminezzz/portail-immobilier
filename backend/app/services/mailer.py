import smtplib
from email.message import EmailMessage

from app.config import settings


def _deliver_email(msg: EmailMessage) -> bool:
    timeout = 10
    with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=timeout) as server:
        if settings.smtp_use_tls:
            server.starttls()
        if settings.smtp_user and settings.smtp_password:
            server.login(settings.smtp_user, settings.smtp_password)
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
