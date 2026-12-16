import time
import uuid
from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.auth import get_agent_for_user, get_current_user, require_roles
from app.db import get_db
from app.models import Agent, Property, Transaction, User
from app.schemas import TransactionCreate, TransactionStatusUpdate
from app.services.outbox import enqueue_property_event

router = APIRouter(prefix="/api/transactions", tags=["Transactions"])


@router.get("")
def list_transactions(
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    t0 = time.perf_counter()
    q = (
        db.query(Transaction, Property, User, Agent)
        .join(Property, Transaction.property_id == Property.id)
        .join(User, Transaction.client_id == User.id)
        .join(Agent, Transaction.agent_id == Agent.id)
    )
    if user.role == "client":
        q = q.filter(Transaction.client_id == user.id)
    elif user.role == "agent":
        agent = get_agent_for_user(db, user)
        if agent:
            q = q.filter(Transaction.agent_id == agent.id)

    rows = q.order_by(Transaction.created_at.desc()).all()
    duration_ms = round((time.perf_counter() - t0) * 1000, 2)
    items = []
    for tx, prop, client, agent in rows:
        agent_user = db.get(User, agent.user_id)
        items.append(
            {
                "id": str(tx.id),
                "property_id": str(tx.property_id),
                "property_title": prop.title,
                "property_city": prop.city,
                "property_status": prop.status,
                "agent_id": str(tx.agent_id),
                "agent_name": agent_user.full_name if agent_user else "Agent",
                "client_id": str(tx.client_id),
                "client_name": client.full_name,
                "transaction_type": tx.transaction_type,
                "amount_mad": float(tx.amount_mad),
                "commission_mad": float(tx.commission_mad),
                "status": tx.status,
                "signed_at": tx.signed_at.isoformat() if tx.signed_at else None,
                "notes": tx.notes,
                "created_at": tx.created_at.isoformat() if tx.created_at else None,
            }
        )
    return {
        "items": items,
        "observability": {
            "engine": "PostgreSQL (ACID + Index partiel unique)",
            "duration_ms": duration_ms,
            "query": "SELECT t.*, p.*, u.* FROM transactions t JOIN properties p ... ORDER BY t.created_at DESC",
        },
    }


@router.post("", status_code=status.HTTP_201_CREATED)
def create_transaction(
    payload: TransactionCreate,
    user: Annotated[User, Depends(require_roles("agent", "admin"))],
    db: Annotated[Session, Depends(get_db)],
):
    t0 = time.perf_counter()
    prop = db.get(Property, payload.property_id)
    if not prop:
        raise HTTPException(status_code=404, detail="Bien introuvable")
    if prop.status in ("vendu", "loue"):
        raise HTTPException(status_code=409, detail=f"Ce bien est déjà {prop.status}")

    client = db.get(User, payload.client_id)
    if not client:
        raise HTTPException(status_code=404, detail="Client introuvable")

    agent = get_agent_for_user(db, user) or db.get(Agent, prop.agent_id)
    if agent is None:
        raise HTTPException(status_code=400, detail="Agent introuvable")

    tx = Transaction(
        property_id=prop.id,
        agent_id=agent.id,
        client_id=client.id,
        transaction_type=payload.transaction_type,
        amount_mad=payload.amount_mad,
        commission_mad=payload.commission_mad,
        status="en_cours",
        notes=payload.notes,
    )
    prop.status = "reserve"
    db.add(tx)
    db.flush()
    enqueue_property_event(db, prop, event_type="UPSERT")
    db.commit()
    db.refresh(tx)
    duration_ms = round((time.perf_counter() - t0) * 1000, 2)
    return {
        "id": str(tx.id),
        "property_id": str(tx.property_id),
        "status": tx.status,
        "property_status": prop.status,
        "observability": {
            "engine": "PostgreSQL + Outbox",
            "duration_ms": duration_ms,
            "query": "BEGIN; INSERT INTO transactions ...; UPDATE properties SET status='reserve'; INSERT INTO outbox_events; COMMIT;",
        },
    }


@router.patch("/{tx_id}/status")
def update_transaction_status(
    tx_id: uuid.UUID,
    payload: TransactionStatusUpdate,
    user: Annotated[User, Depends(require_roles("agent", "admin"))],
    db: Annotated[Session, Depends(get_db)],
):
    t0 = time.perf_counter()
    tx = db.get(Transaction, tx_id)
    if not tx:
        raise HTTPException(status_code=404, detail="Transaction introuvable")
    prop = db.get(Property, tx.property_id)
    if not prop:
        raise HTTPException(status_code=404, detail="Bien introuvable")

    tx.status = payload.status
    if payload.status == "finalisee":
        tx.signed_at = datetime.now(timezone.utc)
        prop.status = "vendu" if tx.transaction_type == "vente" else "loue"
    elif payload.status == "annulee":
        prop.status = "disponible"

    try:
        db.flush()
        enqueue_property_event(db, prop, event_type="UPSERT")
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Impossible de finaliser : ce bien possède déjà une transaction finalisée ({exc.orig})",
        )

    duration_ms = round((time.perf_counter() - t0) * 1000, 2)
    return {
        "id": str(tx.id),
        "status": tx.status,
        "property_status": prop.status,
        "signed_at": tx.signed_at.isoformat() if tx.signed_at else None,
        "observability": {
            "engine": "PostgreSQL + Outbox",
            "duration_ms": duration_ms,
            "query": f"BEGIN; UPDATE transactions SET status='{payload.status}'; UPDATE properties SET status='{prop.status}'; INSERT INTO outbox_events; COMMIT;",
        },
    }
