import time
import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.db import get_db
from app.es_client import ensure_indices, get_es_client
from app.models import Alert, SavedSearch, User
from app.schemas import SavedSearchCreate
from app.services.mailer import send_saved_search_confirmation_email
from app.services.percolator_service import delete_saved_search_percolator, index_saved_search_percolator
from app.services.search_service import build_es_query_from_criteria
from app.config import settings
from sqlalchemy.dialects.postgresql import insert as pg_insert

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

    matching_count = 0
    try:
        es = get_es_client()
        ensure_indices(es)
        index_saved_search_percolator(es, saved)
        es_query = build_es_query_from_criteria(saved.criteria or {})
        match_resp = es.search(
            index=settings.es_index_properties,
            body={"size": 3, "track_total_hits": True, "query": es_query, "sort": [{"published_at": "desc"}]},
        )
        total_obj = match_resp["hits"]["total"]
        matching_count = total_obj["value"] if isinstance(total_obj, dict) else int(total_obj or 0)
        for hit in match_resp["hits"]["hits"]:
            prop_uuid = uuid.UUID(hit["_id"])
            stmt = (
                pg_insert(Alert)
                .values(
                    saved_search_id=saved.id,
                    user_id=user.id,
                    property_id=prop_uuid,
                    channel_in_app=True,
                    channel_email=saved.email_alerts,
                    is_read=False,
                )
                .on_conflict_do_nothing(constraint="uq_alerts_search_property")
            )
            db.execute(stmt)
        db.commit()
    except Exception as exc:
        raise HTTPException(
            status_code=503,
            detail=f"Recherche enregistrée en SQL mais erreur Percolator Elasticsearch : {exc}",
        )

    if saved.email_alerts:
        try:
            send_saved_search_confirmation_email(
                to_email=user.email,
                user_name=user.full_name,
                search_name=saved.name,
                matching_count=matching_count,
            )
        except Exception:
            pass

    duration_ms = round((time.perf_counter() - t0) * 1000, 2)
    return {
        "id": str(saved.id),
        "name": saved.name,
        "criteria": saved.criteria,
        "is_active": saved.is_active,
        "email_alerts": saved.email_alerts,
        "matching_count": matching_count,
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
