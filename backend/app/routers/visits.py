import time
import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.auth import get_agent_for_user, get_current_user, require_roles
from app.db import get_db
from app.models import Agent, Property, User, Visit
from app.schemas import VisitCreate, VisitStatusUpdate

router = APIRouter(prefix="/api/visits", tags=["Visites"])


@router.get("")
def list_visits(
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    t0 = time.perf_counter()
    q = (
        db.query(Visit, Property, User, Agent)
        .join(Property, Visit.property_id == Property.id)
        .join(User, Visit.client_id == User.id)
        .join(Agent, Visit.agent_id == Agent.id)
    )
    if user.role == "client":
        q = q.filter(Visit.client_id == user.id)
    elif user.role == "agent":
        agent = get_agent_for_user(db, user)
        if agent:
            q = q.filter(Visit.agent_id == agent.id)

    rows = q.order_by(Visit.scheduled_start.asc()).all()
    duration_ms = round((time.perf_counter() - t0) * 1000, 2)

    items = []
    for v, p, client, agent in rows:
        agent_user = db.get(User, agent.user_id)
        items.append(
            {
                "id": str(v.id),
                "property_id": str(v.property_id),
                "property_title": p.title,
                "property_city": p.city,
                "property_neighborhood": p.neighborhood,
                "agent_id": str(v.agent_id),
                "agent_name": agent_user.full_name if agent_user else "Agent",
                "client_id": str(v.client_id),
                "client_name": client.full_name,
                "client_email": client.email,
                "scheduled_start": v.scheduled_start.isoformat(),
                "scheduled_end": v.scheduled_end.isoformat(),
                "status": v.status,
                "notes": v.notes,
                "created_at": v.created_at.isoformat() if v.created_at else None,
            }
        )
    return {
        "items": items,
        "observability": {
            "engine": "PostgreSQL (ACID + GiST Exclusion)",
            "duration_ms": duration_ms,
            "query": "SELECT v.*, p.*, u.* FROM visits v JOIN properties p ... ORDER BY scheduled_start ASC",
        },
    }


@router.post("", status_code=status.HTTP_201_CREATED)
def book_visit(
    payload: VisitCreate,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    t0 = time.perf_counter()
    if payload.scheduled_end <= payload.scheduled_start:
        raise HTTPException(status_code=422, detail="L'heure de fin doit être postérieure à l'heure de début")

    prop = db.get(Property, payload.property_id)
    if not prop:
        raise HTTPException(status_code=404, detail="Bien introuvable")
    if prop.status != "disponible":
        raise HTTPException(status_code=409, detail=f"Ce bien n'est plus disponible (statut : {prop.status})")

    visit = Visit(
        property_id=prop.id,
        agent_id=prop.agent_id,
        client_id=user.id,
        scheduled_start=payload.scheduled_start,
        scheduled_end=payload.scheduled_end,
        status="planifiee",
        notes=payload.notes,
    )
    db.add(visit)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        err_str = str(exc.orig)
        if "ex_visits_no_property_overlap" in err_str:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Créneau indisponible : une visite existe déjà sur ce créneau pour ce bien (contrainte PostgreSQL GiST).",
            )
        if "ex_visits_no_agent_overlap" in err_str:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Créneau indisponible : l'agent responsable a déjà une visite sur ce créneau (contrainte PostgreSQL GiST).",
            )
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=f"Conflit de réservation : {err_str}")

    db.refresh(visit)
    duration_ms = round((time.perf_counter() - t0) * 1000, 2)
    return {
        "id": str(visit.id),
        "property_id": str(visit.property_id),
        "agent_id": str(visit.agent_id),
        "client_id": str(visit.client_id),
        "scheduled_start": visit.scheduled_start.isoformat(),
        "scheduled_end": visit.scheduled_end.isoformat(),
        "status": visit.status,
        "notes": visit.notes,
        "observability": {
            "engine": "PostgreSQL (Contrainte GiST anti-chevauchement)",
            "duration_ms": duration_ms,
            "query": "INSERT INTO visits (property_id, agent_id, client_id, scheduled_start, scheduled_end, status) VALUES (...)",
        },
    }


@router.patch("/{visit_id}/status")
def update_visit_status(
    visit_id: uuid.UUID,
    payload: VisitStatusUpdate,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    t0 = time.perf_counter()
    visit = db.get(Visit, visit_id)
    if not visit:
        raise HTTPException(status_code=404, detail="Visite introuvable")

    if user.role == "client" and (visit.client_id != user.id or payload.status != "annulee"):
        raise HTTPException(status_code=403, detail="Un client ne peut qu'annuler ses propres visites")
    if user.role == "agent":
        agent = get_agent_for_user(db, user)
        if agent and visit.agent_id != agent.id:
            raise HTTPException(status_code=403, detail="Accès refusé à cette visite")

    visit.status = payload.status
    db.commit()
    duration_ms = round((time.perf_counter() - t0) * 1000, 2)
    return {
        "id": str(visit.id),
        "status": visit.status,
        "observability": {
            "engine": "PostgreSQL",
            "duration_ms": duration_ms,
            "query": f"UPDATE visits SET status = '{payload.status}' WHERE id = '{visit_id}'",
        },
    }
