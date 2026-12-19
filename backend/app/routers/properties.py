import time
import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import text
from sqlalchemy.orm import Session, joinedload

from app.auth import get_agent_for_user, get_current_user, require_roles
from app.db import get_db
from app.es_client import get_es_client
from app.models import Agency, Agent, Neighborhood, Owner, Property, User
from app.schemas import MapPinsRequest, PropertyCreate, PropertyUpdate, SearchRequest
from app.services.outbox import enqueue_property_event
from app.services.search_service import fetch_viewport_map_pins, search_properties

router = APIRouter(prefix="/api/properties", tags=["Biens immobiliers"])

DEFAULT_IMAGES = [
    "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80",
    "https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1200&q=80",
    "https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1200&q=80",
]


def _serialize_property_pg(prop: Property) -> dict:
    return {
        "id": str(prop.id),
        "reference_code": prop.reference_code,
        "title": prop.title,
        "description": prop.description,
        "transaction_type": prop.transaction_type,
        "property_type": prop.property_type,
        "status": prop.status,
        "price_mad": float(prop.price_mad),
        "surface_m2": float(prop.surface_m2),
        "price_per_m2": float(prop.price_per_m2) if prop.price_per_m2 is not None else round(float(prop.price_mad) / float(prop.surface_m2), 2),
        "rooms": prop.rooms,
        "bedrooms": prop.bedrooms,
        "bathrooms": prop.bathrooms,
        "floor": prop.floor,
        "has_elevator": prop.has_elevator,
        "has_parking": prop.has_parking,
        "has_garden": prop.has_garden,
        "has_pool": prop.has_pool,
        "city": prop.city,
        "neighborhood_id": str(prop.neighborhood_id),
        "neighborhood": prop.neighborhood,
        "address": prop.address,
        "latitude": prop.latitude,
        "longitude": prop.longitude,
        "location": {"lat": prop.latitude, "lon": prop.longitude},
        "images": prop.images or DEFAULT_IMAGES,
        "agency": {
            "id": str(prop.agency.id),
            "name": prop.agency.name,
            "city": prop.agency.city,
            "phone": prop.agency.phone,
            "email": prop.agency.email,
        }
        if prop.agency
        else None,
        "agent": {
            "id": str(prop.agent.id),
            "full_name": prop.agent.user.full_name if prop.agent.user else None,
            "email": prop.agent.user.email if prop.agent.user else None,
            "phone": prop.agent.user.phone if prop.agent.user else None,
            "license_number": prop.agent.license_number,
        }
        if prop.agent
        else None,
        "owner": {
            "id": str(prop.owner.id),
            "full_name": prop.owner.full_name,
            "owner_type": prop.owner.owner_type,
        }
        if prop.owner
        else None,
        "published_at": prop.published_at.isoformat() if prop.published_at else None,
        "updated_at": prop.updated_at.isoformat() if prop.updated_at else None,
    }


@router.post("/search")
def search_post(payload: SearchRequest):
    es = get_es_client()
    criteria = payload.model_dump(exclude={"page", "page_size", "sort_by"})
    if payload.polygon:
        criteria["polygon"] = [{"lat": p.lat, "lon": p.lon} for p in payload.polygon]
    try:
        return search_properties(
            es,
            criteria=criteria,
            page=payload.page,
            page_size=payload.page_size,
            sort_by=payload.sort_by,
        )
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Moteur Elasticsearch indisponible : {exc}",
        )


@router.post("/map-pins")
def search_map_pins(payload: MapPinsRequest):
    es = get_es_client()
    criteria = payload.model_dump(exclude={"page", "page_size", "sort_by", "north", "south", "east", "west", "limit"})
    if payload.polygon:
        criteria["polygon"] = [{"lat": p.lat, "lon": p.lon} for p in payload.polygon]
    if all(v is not None for v in (payload.north, payload.south, payload.east, payload.west)):
        criteria["bbox"] = {
            "north": payload.north,
            "south": payload.south,
            "east": payload.east,
            "west": payload.west,
        }
    try:
        return fetch_viewport_map_pins(es, criteria=criteria, limit=payload.limit)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Moteur Elasticsearch indisponible : {exc}",
        )


@router.get("/search")
def search_get(
    q: str | None = None,
    city: str | None = None,
    neighborhood: str | None = None,
    transaction_type: str | None = None,
    property_type: str | None = None,
    min_price: float | None = None,
    max_price: float | None = None,
    min_surface: float | None = None,
    max_surface: float | None = None,
    min_rooms: int | None = None,
    center_lat: float | None = None,
    center_lon: float | None = None,
    radius_km: float | None = None,
    sort_by: str = "relevance",
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
):
    es = get_es_client()
    criteria = {
        "q": q,
        "city": city,
        "neighborhood": neighborhood,
        "transaction_type": transaction_type,
        "property_type": property_type,
        "min_price": min_price,
        "max_price": max_price,
        "min_surface": min_surface,
        "max_surface": max_surface,
        "min_rooms": min_rooms,
        "center_lat": center_lat,
        "center_lon": center_lon,
        "radius_km": radius_km,
    }
    try:
        return search_properties(es, criteria=criteria, page=page, page_size=page_size, sort_by=sort_by)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Moteur Elasticsearch indisponible : {exc}",
        )


@router.post("/map-pins")
def search_map_pins(payload: MapPinsRequest):
    es = get_es_client()
    criteria = payload.model_dump(exclude={"page", "page_size", "sort_by", "north", "south", "east", "west", "limit"})
    if payload.polygon:
        criteria["polygon"] = [{"lat": p.lat, "lon": p.lon} for p in payload.polygon]
    if all(v is not None for v in (payload.north, payload.south, payload.east, payload.west)):
        criteria["bbox"] = {
            "north": payload.north,
            "south": payload.south,
            "east": payload.east,
            "west": payload.west,
        }
    try:
        return fetch_viewport_map_pins(es, criteria=criteria, limit=payload.limit)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Moteur Elasticsearch indisponible : {exc}",
        )


@router.get("/manage/mine")
def list_managed_properties(
    user: Annotated[User, Depends(require_roles("agent", "admin"))],
    db: Annotated[Session, Depends(get_db)],
    limit: int = Query(default=30, ge=1, le=100),
):
    t0 = time.perf_counter()
    query = (
        db.query(Property)
        .options(joinedload(Property.agency), joinedload(Property.agent).joinedload(Agent.user), joinedload(Property.owner))
        .order_by(Property.created_at.desc())
    )
    if user.role == "agent":
        agent = get_agent_for_user(db, user)
        if agent:
            query = query.filter(Property.agent_id == agent.id)
    props = query.limit(limit).all()
    duration_ms = round((time.perf_counter() - t0) * 1000, 2)
    return {
        "items": [_serialize_property_pg(p) for p in props],
        "observability": {
            "engine": "PostgreSQL + PostGIS",
            "duration_ms": duration_ms,
            "query": "SELECT properties.*, agencies.*, agents.*, owners.* FROM properties ... ORDER BY created_at DESC LIMIT :limit",
        },
    }


@router.get("/{property_id}")
def get_property_detail(property_id: uuid.UUID, db: Annotated[Session, Depends(get_db)]):
    t0 = time.perf_counter()
    prop = (
        db.query(Property)
        .options(joinedload(Property.agency), joinedload(Property.agent).joinedload(Agent.user), joinedload(Property.owner))
        .filter(Property.id == property_id)
        .first()
    )
    duration_ms = round((time.perf_counter() - t0) * 1000, 2)
    if not prop:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Bien introuvable")
    data = _serialize_property_pg(prop)
    data["observability"] = {
        "engine": "PostgreSQL + PostGIS",
        "duration_ms": duration_ms,
        "query": f"SELECT p.*, a.*, ag.*, o.* FROM properties p JOIN agencies a ... WHERE p.id = '{property_id}'",
    }
    return data


@router.post("", status_code=status.HTTP_201_CREATED)
def create_property(
    payload: PropertyCreate,
    user: Annotated[User, Depends(require_roles("agent", "admin"))],
    db: Annotated[Session, Depends(get_db)],
):
    t0 = time.perf_counter()
    nb = db.get(Neighborhood, payload.neighborhood_id)
    if not nb:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Quartier introuvable")

    # Verify with PostGIS ST_Contains that point is inside neighborhood (or allow slight tolerance check)
    contained = db.execute(
        text(
            "SELECT ST_Contains(boundary, ST_SetSRID(ST_MakePoint(:lon, :lat), 4326)) FROM neighborhoods WHERE id = :nid"
        ),
        {"lon": payload.longitude, "lat": payload.latitude, "nid": str(nb.id)},
    ).scalar()
    if not contained:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Les coordonnées ({payload.latitude}, {payload.longitude}) ne sont pas dans le polygone du quartier {nb.name} ({nb.city}).",
        )

    agent = get_agent_for_user(db, user)
    if user.role == "admin" and payload.agent_id:
        agent = db.get(Agent, payload.agent_id)
    if agent is None:
        agent = db.query(Agent).first()
    if agent is None:
        raise HTTPException(status_code=400, detail="Aucun agent disponible")

    owner = db.get(Owner, payload.owner_id) if payload.owner_id else db.query(Owner).first()
    if owner is None:
        raise HTTPException(status_code=400, detail="Aucun propriétaire disponible")

    prop_id = uuid.uuid4()
    ref_code = f"MA-{nb.city[:3].upper()}-{str(prop_id)[:8].upper()}"
    wkt = f"SRID=4326;POINT({payload.longitude} {payload.latitude})"
    prop = Property(
        id=prop_id,
        reference_code=ref_code,
        title=payload.title,
        description=payload.description,
        transaction_type=payload.transaction_type,
        property_type=payload.property_type,
        status=payload.status,
        price_mad=payload.price_mad,
        surface_m2=payload.surface_m2,
        rooms=payload.rooms,
        bedrooms=payload.bedrooms,
        bathrooms=payload.bathrooms,
        floor=payload.floor,
        has_elevator=payload.has_elevator,
        has_parking=payload.has_parking,
        has_garden=payload.has_garden,
        has_pool=payload.has_pool,
        city=nb.city,
        neighborhood_id=nb.id,
        neighborhood=nb.name,
        address=payload.address,
        latitude=payload.latitude,
        longitude=payload.longitude,
        location=wkt,
        images=payload.images or DEFAULT_IMAGES,
        agency_id=agent.agency_id,
        agent_id=agent.id,
        owner_id=owner.id,
    )
    db.add(prop)
    db.flush()
    enqueue_property_event(db, prop, event_type="UPSERT")
    db.commit()
    db.refresh(prop)

    duration_ms = round((time.perf_counter() - t0) * 1000, 2)
    prop_loaded = (
        db.query(Property)
        .options(joinedload(Property.agency), joinedload(Property.agent).joinedload(Agent.user), joinedload(Property.owner))
        .filter(Property.id == prop.id)
        .first()
    )
    res = _serialize_property_pg(prop_loaded)
    res["observability"] = {
        "engine": "PostgreSQL + Outbox",
        "duration_ms": duration_ms,
        "query": "BEGIN; INSERT INTO properties ...; INSERT INTO outbox_events (aggregate_type='property', event_type='UPSERT'); COMMIT;",
    }
    return res


@router.put("/{property_id}")
def update_property(
    property_id: uuid.UUID,
    payload: PropertyUpdate,
    user: Annotated[User, Depends(require_roles("agent", "admin"))],
    db: Annotated[Session, Depends(get_db)],
):
    t0 = time.perf_counter()
    prop = db.get(Property, property_id)
    if not prop:
        raise HTTPException(status_code=404, detail="Bien introuvable")

    if user.role == "agent":
        agent = get_agent_for_user(db, user)
        if agent and prop.agent_id != agent.id:
            raise HTTPException(status_code=403, detail="Vous ne pouvez modifier que vos propres annonces")

    data = payload.model_dump(exclude_unset=True)
    if "neighborhood_id" in data and data["neighborhood_id"] is not None:
        nb = db.get(Neighborhood, data["neighborhood_id"])
        if not nb:
            raise HTTPException(status_code=404, detail="Quartier introuvable")
        prop.neighborhood_id = nb.id
        prop.neighborhood = nb.name
        prop.city = nb.city
        if "latitude" not in data:
            prop.latitude = nb.center_lat
        if "longitude" not in data:
            prop.longitude = nb.center_lon

    for k, v in data.items():
        if k == "neighborhood_id":
            continue
        setattr(prop, k, v)

    if "latitude" in data or "longitude" in data or "neighborhood_id" in data:
        contained = db.execute(
            text(
                "SELECT ST_Contains(boundary, ST_SetSRID(ST_MakePoint(:lon, :lat), 4326)) FROM neighborhoods WHERE id = :nid"
            ),
            {"lon": prop.longitude, "lat": prop.latitude, "nid": str(prop.neighborhood_id)},
        ).scalar()
        if not contained:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Les coordonnées ne appartiennent pas au polygone du quartier sélectionné.",
            )
        prop.location = f"SRID=4326;POINT({prop.longitude} {prop.latitude})"

    db.flush()
    enqueue_property_event(db, prop, event_type="UPSERT")
    db.commit()
    duration_ms = round((time.perf_counter() - t0) * 1000, 2)

    prop_loaded = (
        db.query(Property)
        .options(joinedload(Property.agency), joinedload(Property.agent).joinedload(Agent.user), joinedload(Property.owner))
        .filter(Property.id == prop.id)
        .first()
    )
    res = _serialize_property_pg(prop_loaded)
    res["observability"] = {
        "engine": "PostgreSQL + Outbox",
        "duration_ms": duration_ms,
        "query": f"BEGIN; UPDATE properties SET ... WHERE id='{property_id}'; INSERT INTO outbox_events (UPSERT); COMMIT;",
    }
    return res


@router.delete("/{property_id}")
def delete_property(
    property_id: uuid.UUID,
    user: Annotated[User, Depends(require_roles("agent", "admin"))],
    db: Annotated[Session, Depends(get_db)],
):
    t0 = time.perf_counter()
    prop = db.get(Property, property_id)
    if not prop:
        raise HTTPException(status_code=404, detail="Bien introuvable")
    if user.role == "agent":
        agent = get_agent_for_user(db, user)
        if agent and prop.agent_id != agent.id:
            raise HTTPException(status_code=403, detail="Vous ne pouvez supprimer que vos propres annonces")

    enqueue_property_event(db, prop, event_type="DELETE")
    db.delete(prop)
    db.commit()
    duration_ms = round((time.perf_counter() - t0) * 1000, 2)
    return {
        "deleted": True,
        "id": str(property_id),
        "observability": {
            "engine": "PostgreSQL + Outbox",
            "duration_ms": duration_ms,
            "query": f"BEGIN; INSERT INTO outbox_events (DELETE); DELETE FROM properties WHERE id='{property_id}'; COMMIT;",
        },
    }
