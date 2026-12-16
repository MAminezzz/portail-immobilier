import time
import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.db import get_db
from app.es_client import ensure_indices, get_es_client
from app.models import SavedSearch, User
from app.schemas import SavedSearchCreate
from app.services.percolator_service import delete_saved_search_percolator, index_saved_search_percolator

router = APIRouter(prefix="/api/saved-searches", tags=["Recherches sauvegardées"])


@router.get("")
def list_saved_searches(
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    t0 = time.perf_counter()
    items = (
        db.query(SavedSearch)
        .filter(SavedSearch.user_id == user.id)
        .order_by(SavedSearch.created_at.desc())
        .all()
    )
    duration_ms = round((time.perf_counter() - t0) * 1000, 2)
    return {
        "items": [
            {
                "id": str(s.id),
                "name": s.name,
                "criteria": s.criteria,
                "is_active": s.is_active,
                "email_alerts": s.email_alerts,
                "created_at": s.created_at.isoformat() if s.created_at else None,
            }
            for s in items
        ],
        "observability": {
            "engine": "PostgreSQL + Elasticsearch Percolator",
            "duration_ms": duration_ms,
            "query": "SELECT * FROM saved_searches WHERE user_id = :uid ORDER BY created_at DESC",
        },
    }


@router.post("", status_code=status.HTTP_201_CREATED)
def create_saved_search(
    payload: SavedSearchCreate,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    t0 = time.perf_counter()
    saved = SavedSearch(
        user_id=user.id,
        name=payload.name.strip(),
        criteria=payload.criteria,
        is_active=True,
        email_alerts=payload.email_alerts,
    )
    db.add(saved)
    db.commit()
    db.refresh(saved)

    try:
        es = get_es_client()
        ensure_indices(es)
        index_saved_search_percolator(es, saved)
    except Exception as exc:
        raise HTTPException(
            status_code=503,
            detail=f"Recherche enregistrée en SQL mais erreur Percolator Elasticsearch : {exc}",
        )

    duration_ms = round((time.perf_counter() - t0) * 1000, 2)
    return {
        "id": str(saved.id),
        "name": saved.name,
        "criteria": saved.criteria,
        "is_active": saved.is_active,
        "email_alerts": saved.email_alerts,
        "observability": {
            "engine": "PostgreSQL + ES Percolator",
            "duration_ms": duration_ms,
            "query": f"INSERT INTO saved_searches ...; PUT /saved_searches_percolator/_doc/{saved.id}",
        },
    }


@router.patch("/{search_id}/toggle")
def toggle_saved_search(
    search_id: uuid.UUID,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    saved = db.query(SavedSearch).filter(SavedSearch.id == search_id, SavedSearch.user_id == user.id).first()
    if not saved:
        raise HTTPException(status_code=404, detail="Recherche introuvable")
    saved.is_active = not saved.is_active
    db.commit()
    try:
        es = get_es_client()
        index_saved_search_percolator(es, saved)
    except Exception:
        pass
    return {"id": str(saved.id), "is_active": saved.is_active}


@router.delete("/{search_id}")
def delete_saved_search(
    search_id: uuid.UUID,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    saved = db.query(SavedSearch).filter(SavedSearch.id == search_id, SavedSearch.user_id == user.id).first()
    if not saved:
        raise HTTPException(status_code=404, detail="Recherche introuvable")
    db.delete(saved)
    db.commit()
    try:
        es = get_es_client()
        delete_saved_search_percolator(es, str(search_id))
    except Exception:
        pass
    return {"deleted": True, "id": str(search_id)}
