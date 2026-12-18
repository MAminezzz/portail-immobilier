import time
import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.db import get_db
from app.models import Alert, ClientNotification, Property, SavedSearch, User

router = APIRouter(prefix="/api/alerts", tags=["Alertes"])


@router.get("")
def list_alerts(
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    t0 = time.perf_counter()
    rows = (
        db.query(Alert, SavedSearch, Property)
        .join(SavedSearch, Alert.saved_search_id == SavedSearch.id)
        .join(Property, Alert.property_id == Property.id)
        .filter(Alert.user_id == user.id)
        .order_by(Alert.created_at.desc())
        .limit(100)
        .all()
    )
    notif_rows = (
        db.query(ClientNotification)
        .filter(ClientNotification.user_id == user.id)
        .order_by(ClientNotification.created_at.desc())
        .limit(50)
        .all()
    )
    duration_ms = round((time.perf_counter() - t0) * 1000, 2)
    items = [
        {
            "id": str(a.id),
            "saved_search_id": str(a.saved_search_id),
            "saved_search_name": s.name,
            "property_id": str(a.property_id),
            "property_title": p.title,
            "property_city": p.city,
            "property_neighborhood": p.neighborhood,
            "price_mad": float(p.price_mad),
            "transaction_type": p.transaction_type,
            "channel_in_app": a.channel_in_app,
            "channel_email": a.channel_email,
            "is_read": a.is_read,
            "email_sent_at": a.email_sent_at.isoformat() if a.email_sent_at else None,
            "created_at": a.created_at.isoformat() if a.created_at else None,
        }
        for a, s, p in rows
    ]
    notifications = [
        {
            "id": str(n.id),
            "kind": n.kind,
            "title": n.title,
            "message": n.message,
            "property_id": str(n.property_id) if n.property_id else None,
            "visit_id": str(n.visit_id) if n.visit_id else None,
            "email_sent_at": n.email_sent_at.isoformat() if n.email_sent_at else None,
            "is_read": n.is_read,
            "created_at": n.created_at.isoformat() if n.created_at else None,
        }
        for n in notif_rows
    ]
    unread_count = sum(1 for item in items if not item["is_read"]) + sum(
        1 for n in notifications if not n["is_read"]
    )
    return {
        "items": items,
        "notifications": notifications,
        "unread_count": unread_count,
        "observability": {
            "engine": "PostgreSQL (Déduplication UNIQUE saved_search_id, property_id)",
            "duration_ms": duration_ms,
            "query": "SELECT a.*, s.name, p.* FROM alerts a JOIN saved_searches s ... WHERE a.user_id = :uid",
        },
    }


@router.patch("/notifications/{notif_id}/read")
def mark_notification_read(
    notif_id: uuid.UUID,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    notif = (
        db.query(ClientNotification)
        .filter(ClientNotification.id == notif_id, ClientNotification.user_id == user.id)
        .first()
    )
    if not notif:
        raise HTTPException(status_code=404, detail="Notification introuvable")
    notif.is_read = True
    db.commit()
    return {"id": str(notif.id), "is_read": True}


@router.patch("/{alert_id}/read")
def mark_read(
    alert_id: uuid.UUID,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    alert = db.query(Alert).filter(Alert.id == alert_id, Alert.user_id == user.id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Alerte introuvable")
    alert.is_read = True
    db.commit()
    return {"id": str(alert.id), "is_read": True}


@router.post("/read-all")
def mark_all_read(
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    db.query(Alert).filter(Alert.user_id == user.id, Alert.is_read.is_(False)).update({"is_read": True})
    db.query(ClientNotification).filter(ClientNotification.user_id == user.id, ClientNotification.is_read.is_(False)).update(
        {"is_read": True}
    )
    db.commit()
    return {"ok": True}
