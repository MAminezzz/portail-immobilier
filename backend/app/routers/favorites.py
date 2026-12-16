import time
import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.db import get_db
from app.models import Favorite, Property, User

router = APIRouter(prefix="/api/favorites", tags=["Favoris"])


@router.get("")
def list_favorites(
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    t0 = time.perf_counter()
    rows = (
        db.query(Favorite, Property)
        .join(Property, Favorite.property_id == Property.id)
        .filter(Favorite.user_id == user.id)
        .order_by(Favorite.created_at.desc())
        .all()
    )
    duration_ms = round((time.perf_counter() - t0) * 1000, 2)
    items = [
        {
            "favorite_id": str(fav.id),
            "created_at": fav.created_at.isoformat() if fav.created_at else None,
            "property": {
                "id": str(p.id),
                "reference_code": p.reference_code,
                "title": p.title,
                "transaction_type": p.transaction_type,
                "property_type": p.property_type,
                "status": p.status,
                "price_mad": float(p.price_mad),
                "surface_m2": float(p.surface_m2),
                "price_per_m2": float(p.price_per_m2) if p.price_per_m2 else None,
                "rooms": p.rooms,
                "bedrooms": p.bedrooms,
                "city": p.city,
                "neighborhood": p.neighborhood,
                "images": p.images or [],
            },
        }
        for fav, p in rows
    ]
    return {
        "items": items,
        "property_ids": [str(p.id) for _, p in rows],
        "observability": {
            "engine": "PostgreSQL",
            "duration_ms": duration_ms,
            "query": "SELECT f.*, p.* FROM favorites f JOIN properties p ON f.property_id = p.id WHERE f.user_id = :uid",
        },
    }


@router.post("/{property_id}", status_code=status.HTTP_201_CREATED)
def add_favorite(
    property_id: uuid.UUID,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    prop = db.get(Property, property_id)
    if not prop:
        raise HTTPException(status_code=404, detail="Bien introuvable")
    stmt = (
        pg_insert(Favorite)
        .values(user_id=user.id, property_id=property_id)
        .on_conflict_do_nothing(constraint="uq_favorites_user_property")
    )
    db.execute(stmt)
    db.commit()
    return {"saved": True, "property_id": str(property_id)}


@router.delete("/{property_id}")
def remove_favorite(
    property_id: uuid.UUID,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    db.query(Favorite).filter(Favorite.user_id == user.id, Favorite.property_id == property_id).delete()
    db.commit()
    return {"removed": True, "property_id": str(property_id)}
