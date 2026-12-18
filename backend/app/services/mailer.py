import html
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


def _render_atlas_email(
    *,
    badge: str,
    badge_bg: str,
    badge_color: str,
    heading: str,
    greeting_name: str,
    intro_html: str,
    details: list[tuple[str, str]],
    cta_label: str,
    cta_url: str,
    secondary_label: str | None = None,
    secondary_url: str | None = None,
    closing_note: str = "L'équipe AtlasImmo reste à votre entière disposition pour vous accompagner dans vos projets immobiliers au Maroc.",
) -> str:
    rows_html = "".join(
        f"""
        <tr>
          <td style="padding:10px 14px;border-bottom:1px solid #E2E8F0;color:#64748B;font-size:13px;font-weight:600;width:38%;vertical-align:top;">
            {html.escape(label)}
          </td>
          <td style="padding:10px 14px;border-bottom:1px solid #E2E8F0;color:#0F172A;font-size:13px;font-weight:700;vertical-align:top;">
            {html.escape(value)}
          </td>
        </tr>
        """
        for label, value in details
    )

    secondary_btn = ""
    if secondary_label and secondary_url:
        secondary_btn = f"""
        <a href="{html.escape(secondary_url)}"
           style="display:inline-block;margin-left:10px;margin-top:8px;padding:12px 22px;border-radius:10px;border:1.5px solid #CBD5E1;background-color:#FFFFFF;color:#0B132B;font-size:13px;font-weight:700;text-decoration:none;">
          {html.escape(secondary_label)}
        </a>
        """

    return f"""<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
</head>
<body style="margin:0;padding:0;background-color:#F1F5F9;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0F172A;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F1F5F9;padding:32px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;width:100%;background-color:#FFFFFF;border-radius:18px;overflow:hidden;border:1px solid #E2E8F0;box-shadow:0 16px 40px rgba(11,19,43,0.12);">
          <!-- Luxury Navy & Gold Header -->
          <tr>
            <td style="background:linear-gradient(135deg,#070D1F 0%,#0F1F44 55%,#070D1F 100%);padding:28px 32px;border-bottom:3px solid #D4AF37;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td>
                    <div style="font-size:24px;font-weight:800;letter-spacing:-0.4px;color:#FFFFFF;line-height:1;">
                      Atlas<span style="color:#E5C158;">Immo</span>
                    </div>
                    <div style="margin-top:6px;font-size:10px;letter-spacing:2.8px;text-transform:uppercase;color:#FDE68A;font-weight:700;">
                      IMMOBILIER DE PRESTIGE · MAROC
                    </div>
                  </td>
                  <td align="right" style="vertical-align:middle;">
                    <span style="display:inline-block;padding:6px 13px;border-radius:999px;background-color:{badge_bg};color:{badge_color};font-size:11px;font-weight:800;letter-spacing:0.4px;text-transform:uppercase;">
                      {html.escape(badge)}
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Main Card Content -->
          <tr>
            <td style="padding:32px;">
              <h1 style="margin:0 0 14px 0;font-size:22px;line-height:1.3;color:#0B132B;font-weight:800;">
                {html.escape(heading)}
              </h1>
              <p style="margin:0 0 12px 0;font-size:15px;line-height:1.6;color:#334155;">
                Bonjour <strong style="color:#0B132B;">{html.escape(greeting_name)}</strong>,
              </p>
              <div style="margin:0 0 22px 0;font-size:14.5px;line-height:1.65;color:#475569;">
                {intro_html}
              </div>

              <!-- Structured Gold-Accented Summary Card -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F8FAFC;border-radius:12px;border:1px solid #E2E8F0;border-left:4px solid #D4AF37;margin-bottom:26px;overflow:hidden;">
                {rows_html}
              </table>

              <!-- Primary & Optional Secondary CTA -->
              <div style="text-align:left;margin-bottom:24px;">
                <a href="{html.escape(cta_url)}"
                   style="display:inline-block;margin-top:8px;padding:13px 26px;border-radius:10px;background:linear-gradient(135deg,#FDE68A 0%,#D4AF37 100%);color:#0B132B;font-size:14px;font-weight:800;text-decoration:none;box-shadow:0 6px 18px rgba(212,175,55,0.35);">
                  {html.escape(cta_label)} →
                </a>
                {secondary_btn}
              </div>

              <p style="margin:0;padding-top:18px;border-top:1px solid #E2E8F0;font-size:13px;line-height:1.6;color:#64748B;">
                {html.escape(closing_note)}
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color:#0B132B;padding:20px 32px;text-align:center;">
              <div style="font-size:12px;color:#E2E8F0;font-weight:600;">
                AtlasImmo · Portail Immobilier Maroc
              </div>
              <div style="margin-top:4px;font-size:11px;color:#94A3B8;">
                Casablanca · Rabat · Marrakech · Tanger · Agadir · Fès · Meknès · Tétouan
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""


def _send_multipart_email(
    *,
    to_email: str,
    subject: str,
    plain_text: str,
    html_body: str,
) -> bool:
    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = settings.mail_from
    msg["To"] = to_email
    msg.set_content(plain_text)
    msg.add_alternative(html_body, subtype="html")
    return _deliver_email(msg)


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
    price_str = f"{price_mad:,.0f} {unit}".replace(",", " ")
    url = f"http://localhost:5173/biens/{property_id}"
    plain = (
        f"Bonjour {user_name},\n\n"
        f"Une nouvelle annonce correspond à votre recherche sauvegardée « {search_name} » :\n"
        f"- Bien : {property_title}\n"
        f"- Localisation : {property_city} — {property_neighborhood}\n"
        f"- Transaction : {transaction_type.capitalize()}\n"
        f"- Prix : {price_str}\n\n"
        f"Consultez la fiche complète : {url}\n\nCordialement,\nL'équipe AtlasImmo\n"
    )
    body = _render_atlas_email(
        badge="Alerte Temps Réel",
        badge_bg="#FEF3C7",
        badge_color="#92400E",
        heading="Un nouveau bien correspond à votre alerte",
        greeting_name=user_name,
        intro_html=f"Une nouvelle annonce vient d'être publiée et correspond exactement aux critères de votre recherche sauvegardée <strong>« {html.escape(search_name)} »</strong>.",
        details=[
            ("Bien", property_title),
            ("Localisation", f"{property_neighborhood}, {property_city}"),
            ("Transaction", transaction_type.capitalize()),
            ("Prix", price_str),
        ],
        cta_label="Découvrir le bien",
        cta_url=url,
        secondary_label="Mes alertes",
        secondary_url="http://localhost:5173/favoris-alertes",
    )
    return _send_multipart_email(
        to_email=to_email,
        subject=f"[AtlasImmo Alerte] Nouveau bien pour « {search_name} »",
        plain_text=plain,
        html_body=body,
    )


def send_saved_search_confirmation_email(
    to_email: str,
    user_name: str,
    search_name: str,
    matching_count: int,
) -> bool:
    url = "http://localhost:5173/favoris-alertes"
    plain = (
        f"Bonjour {user_name},\n\n"
        f"Votre alerte immobilière « {search_name} » est désormais active sur AtlasImmo.\n"
        f"- Annonces actuellement disponibles : {matching_count}\n"
        f"- Dès qu'un nouveau bien correspondant est publié, vous recevrez un e-mail sur {to_email}.\n\n"
        f"Gérez vos alertes : {url}\n\nCordialement,\nL'équipe AtlasImmo\n"
    )
    body = _render_atlas_email(
        badge="Alerte Activée",
        badge_bg="#D1FAE5",
        badge_color="#065F46",
        heading=f"Votre veille « {search_name} » est active",
        greeting_name=user_name,
        intro_html="Nous surveillons désormais automatiquement chaque nouvelle publication correspondant à vos critères pour vous prévenir en avant-première.",
        details=[
            ("Recherche sauvegardée", search_name),
            ("Biens déjà disponibles", f"{matching_count:,}".replace(",", " ")),
            ("E-mail de réception", to_email),
            ("Fréquence", "Instantanée (temps réel)"),
        ],
        cta_label="Gérer mes alertes",
        cta_url=url,
        secondary_label="Explorer les biens",
        secondary_url="http://localhost:5173/recherche",
    )
    return _send_multipart_email(
        to_email=to_email,
        subject=f"[AtlasImmo] Alerte activée : « {search_name} »",
        plain_text=plain,
        html_body=body,
    )


def send_welcome_email(to_email: str, full_name: str) -> bool:
    url = "http://localhost:5173/recherche"
    plain = (
        f"Bonjour {full_name},\n\n"
        f"Bienvenue sur AtlasImmo, votre portail immobilier de référence au Maroc !\n"
        f"Votre compte est désormais actif avec votre adresse {to_email}.\n"
        f"Accédez à la recherche : {url}\n\nÀ très bientôt sur AtlasImmo,\nL'équipe AtlasImmo\n"
    )
    body = _render_atlas_email(
        badge="Bienvenue",
        badge_bg="#FEF3C7",
        badge_color="#92400E",
        heading="Bienvenue dans l'univers AtlasImmo",
        greeting_name=full_name,
        intro_html="Votre espace personnel a été créé avec succès. Profitez dès maintenant de toutes les fonctionnalités de notre portail immobilier de prestige au Maroc.",
        details=[
            ("Compte activé", to_email),
            ("Catalogue disponible", "30 000 biens géolocalisés"),
            ("Recherche carte", "Par quartier, rayon GPS ou polygone"),
            ("Services inclus", "Favoris, alertes temps réel & visites privées"),
        ],
        cta_label="Commencer la recherche",
        cta_url=url,
    )
    return _send_multipart_email(
        to_email=to_email,
        subject=f"[AtlasImmo] Bienvenue sur AtlasImmo, {full_name} !",
        plain_text=plain,
        html_body=body,
    )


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
    visits_url = "http://localhost:5173/visites"
    prop_url = f"http://localhost:5173/biens/{property_id}"
    details: list[tuple[str, str]] = [
        ("Bien concerné", property_title),
        ("Adresse", property_address),
        ("Créneau demandé", scheduled_start_str),
        ("Conseiller dédié", agent_name),
    ]
    if agent_phone:
        details.append(("Téléphone conseiller", agent_phone))
    details.append(("Statut actuel", "En attente de confirmation"))

    plain = (
        f"Bonjour {client_name},\n\n"
        f"Votre demande de réservation de visite a bien été enregistrée :\n"
        f"- Bien : {property_title}\n"
        f"- Adresse : {property_address}\n"
        f"- Créneau : {scheduled_start_str}\n"
        f"- Conseiller : {agent_name}\n\n"
        f"Suivez votre visite : {visits_url}\n\nCordialement,\nL'équipe AtlasImmo\n"
    )
    body = _render_atlas_email(
        badge="Demande Enregistrée",
        badge_bg="#FEF3C7",
        badge_color="#92400E",
        heading="Votre réservation de visite est enregistrée",
        greeting_name=client_name,
        intro_html="Votre demande de rendez-vous a bien été transmise à votre conseiller immobilier dédié. Vous serez notifié par e-mail et dans votre interface client dès sa confirmation.",
        details=details,
        cta_label="Suivre mes visites",
        cta_url=visits_url,
        secondary_label="Voir le bien",
        secondary_url=prop_url,
    )
    return _send_multipart_email(
        to_email=to_email,
        subject=f"[AtlasImmo Visite] Réservation enregistrée — {property_title}",
        plain_text=plain,
        html_body=body,
    )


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
    status_meta = {
        "confirmee": (
            "Visite Confirmée",
            "#D1FAE5",
            "#065F46",
            "Bonne nouvelle : votre visite est confirmée !",
            "Votre conseiller immobilier a accepté votre demande de rendez-vous. Toutes les informations pratiques pour le jour de la visite figurent ci-dessous.",
        ),
        "annulee": (
            "Visite Annulée",
            "#FFE4E6",
            "#9F1239",
            "Votre visite planifiée a été annulée",
            "Nous vous informons que ce créneau de visite a été annulé. Vous pouvez à tout moment choisir un nouveau créneau ou explorer d'autres biens similaires.",
        ),
        "terminee": (
            "Visite Effectuée",
            "#E0F2FE",
            "#075985",
            "Merci pour votre visite avec AtlasImmo",
            "Votre visite avec votre conseiller est maintenant clôturée. N'hésitez pas à le recontacter pour toute offre ou question complémentaire.",
        ),
    }
    badge, badge_bg, badge_color, heading, intro = status_meta.get(
        new_status,
        (
            new_status,
            "#E2E8F0",
            "#1E293B",
            "Mise à jour de votre rendez-vous",
            "Le statut de votre visite immobilière a été mis à jour.",
        ),
    )
    visits_url = "http://localhost:5173/visites"
    prop_url = f"http://localhost:5173/biens/{property_id}"
    plain = (
        f"Bonjour {client_name},\n\n"
        f"{intro}\n"
        f"- Bien : {property_title}\n"
        f"- Adresse : {property_address}\n"
        f"- Créneau : {scheduled_start_str}\n"
        f"- Conseiller : {agent_name}\n"
        f"- Statut : {badge}\n\n"
        f"Agenda des visites : {visits_url}\n\nCordialement,\nL'équipe AtlasImmo\n"
    )
    body = _render_atlas_email(
        badge=badge,
        badge_bg=badge_bg,
        badge_color=badge_color,
        heading=heading,
        greeting_name=client_name,
        intro_html=html.escape(intro),
        details=[
            ("Bien concerné", property_title),
            ("Adresse", property_address),
            ("Créneau", scheduled_start_str),
            ("Conseiller dédié", agent_name),
            ("Statut", badge),
        ],
        cta_label="Ouvrir mon agenda",
        cta_url=visits_url,
        secondary_label="Fiche du bien",
        secondary_url=prop_url,
    )
    return _send_multipart_email(
        to_email=to_email,
        subject=f"[AtlasImmo Visite] {badge} — {property_title}",
        plain_text=plain,
        html_body=body,
    )
