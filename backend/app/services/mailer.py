import smtplib
from email.message import EmailMessage

from app.config import settings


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
    with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=5) as server:
        server.send_message(msg)
    return True
