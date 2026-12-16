import json
import time
from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.auth import require_roles
from app.db import get_db
from app.models import Agency, Agent, Owner, User

router = APIRouter(prefix="/api/reference", tags=["Référentiels"])


@router.get("/neighborhoods")
def list_neighborhoods(city: str | None = None, db: Session = Depends(get_db)):
    t0 = time.perf_counter()
    sql = """
        SELECT id::text, city, name, center_lat, center_lon, ST_AsGeoJSON(boundary) AS geojson
        FROM neighborhoods
    """
    params = {}
    if city:
        sql += " WHERE city = :city"
        params["city"] = city
    sql += " ORDER BY city, name"
    rows = db.execute(text(sql), params).mappings().all()
    duration_ms = round((time.perf_counter() - t0) * 1000, 2)

    items = []
    for r in rows:
        geom = json.loads(r["geojson"])
        ring = geom["coordinates"][0]
        polygon = [{"lat": pt[1], "lon": pt[0]} for pt in ring[:-1]]
        items.append(
            {
                "id": r["id"],
                "city": r["city"],
                "name": r["name"],
                "center_lat": r["center_lat"],
                "center_lon": r["center_lon"],
                "polygon": polygon,
            }
        )
    return {
        "items": items,
        "observability": {
            "engine": "PostgreSQL + PostGIS",
            "duration_ms": duration_ms,
            "query": sql.strip(),
        },
    }


@router.get("/agencies")
def list_agencies(db: Session = Depends(get_db)):
    agencies = db.query(Agency).order_by(Agency.city, Agency.name).all()
    return [
        {
            "id": str(a.id),
            "name": a.name,
            "city": a.city,
            "address": a.address,
            "phone": a.phone,
            "email": a.email,
        }
        for a in agencies
    ]


@router.get("/owners")
def list_owners(
    _: Annotated[User, Depends(require_roles("agent", "admin"))],
    db: Session = Depends(get_db),
):
    owners = db.query(Owner).order_by(Owner.full_name).limit(50).all()
    return [
        {
            "id": str(o.id),
            "full_name": o.full_name,
            "email": o.email,
            "phone": o.phone,
            "owner_type": o.owner_type,
            "city": o.city,
        }
        for o in owners
    ]


@router.get("/agents")
def list_agents(db: Session = Depends(get_db)):
    rows = (
        db.query(Agent, User, Agency)
        .join(User, Agent.user_id == User.id)
        .join(Agency, Agent.agency_id == Agency.id)
        .order_by(Agency.city, User.full_name)
        .all()
    )
    return [
        {
            "id": str(ag.id),
            "user_id": str(u.id),
            "full_name": u.full_name,
            "email": u.email,
            "phone": u.phone,
            "license_number": ag.license_number,
            "specialty": ag.specialty,
            "agency_id": str(agency.id),
            "agency_name": agency.name,
            "city": agency.city,
        }
        for ag, u, agency in rows
    ]


@router.get("/clients")
def list_clients(
    _: Annotated[User, Depends(require_roles("agent", "admin"))],
    db: Session = Depends(get_db),
):
    clients = db.query(User).filter(User.role == "client").order_by(User.full_name).limit(50).all()
    return [
        {"id": str(c.id), "full_name": c.full_name, "email": c.email, "phone": c.phone}
        for c in clients
    ]
