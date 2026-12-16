import json
import time
import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.auth import hash_password, require_roles
from app.db import get_db
from app.models import Agency, Agent, Owner, User
from app.schemas import (
    AgencyCreate,
    AgencyUpdate,
    AgentCreate,
    AgentUpdate,
    OwnerCreate,
    OwnerUpdate,
)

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


@router.post("/agencies", status_code=status.HTTP_201_CREATED)
def create_agency(
    payload: AgencyCreate,
    _: Annotated[User, Depends(require_roles("admin"))],
    db: Session = Depends(get_db),
):
    if db.query(Agency).filter(Agency.email == payload.email.lower()).first():
        raise HTTPException(status_code=409, detail="Une agence utilise déjà cet e-mail")
    agency = Agency(
        name=payload.name.strip(),
        city=payload.city.strip(),
        address=payload.address.strip(),
        phone=payload.phone.strip(),
        email=payload.email.lower(),
    )
    db.add(agency)
    db.commit()
    db.refresh(agency)
    return {
        "id": str(agency.id),
        "name": agency.name,
        "city": agency.city,
        "address": agency.address,
        "phone": agency.phone,
        "email": agency.email,
    }


@router.put("/agencies/{agency_id}")
def update_agency(
    agency_id: uuid.UUID,
    payload: AgencyUpdate,
    _: Annotated[User, Depends(require_roles("admin"))],
    db: Session = Depends(get_db),
):
    agency = db.get(Agency, agency_id)
    if not agency:
        raise HTTPException(status_code=404, detail="Agence introuvable")
    data = payload.model_dump(exclude_unset=True)
    if "email" in data and data["email"]:
        data["email"] = data["email"].lower()
    for k, v in data.items():
        setattr(agency, k, v)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Cet e-mail d'agence existe déjà")
    return {
        "id": str(agency.id),
        "name": agency.name,
        "city": agency.city,
        "address": agency.address,
        "phone": agency.phone,
        "email": agency.email,
    }


@router.delete("/agencies/{agency_id}")
def delete_agency(
    agency_id: uuid.UUID,
    _: Annotated[User, Depends(require_roles("admin"))],
    db: Session = Depends(get_db),
):
    agency = db.get(Agency, agency_id)
    if not agency:
        raise HTTPException(status_code=404, detail="Agence introuvable")
    try:
        db.delete(agency)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Impossible de supprimer une agence liée à des agents ou des biens",
        )
    return {"deleted": True, "id": str(agency_id)}


@router.get("/owners")
def list_owners(
    _: Annotated[User, Depends(require_roles("agent", "admin"))],
    db: Session = Depends(get_db),
):
    owners = db.query(Owner).order_by(Owner.created_at.desc(), Owner.full_name).limit(100).all()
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


@router.post("/owners", status_code=status.HTTP_201_CREATED)
def create_owner(
    payload: OwnerCreate,
    _: Annotated[User, Depends(require_roles("agent", "admin"))],
    db: Session = Depends(get_db),
):
    owner = Owner(
        full_name=payload.full_name.strip(),
        email=payload.email.lower(),
        phone=payload.phone.strip(),
        owner_type=payload.owner_type,
        city=payload.city.strip(),
    )
    db.add(owner)
    db.commit()
    db.refresh(owner)
    return {
        "id": str(owner.id),
        "full_name": owner.full_name,
        "email": owner.email,
        "phone": owner.phone,
        "owner_type": owner.owner_type,
        "city": owner.city,
    }


@router.put("/owners/{owner_id}")
def update_owner(
    owner_id: uuid.UUID,
    payload: OwnerUpdate,
    _: Annotated[User, Depends(require_roles("agent", "admin"))],
    db: Session = Depends(get_db),
):
    owner = db.get(Owner, owner_id)
    if not owner:
        raise HTTPException(status_code=404, detail="Propriétaire introuvable")
    data = payload.model_dump(exclude_unset=True)
    if "email" in data and data["email"]:
        data["email"] = data["email"].lower()
    for k, v in data.items():
        setattr(owner, k, v)
    db.commit()
    return {
        "id": str(owner.id),
        "full_name": owner.full_name,
        "email": owner.email,
        "phone": owner.phone,
        "owner_type": owner.owner_type,
        "city": owner.city,
    }


@router.delete("/owners/{owner_id}")
def delete_owner(
    owner_id: uuid.UUID,
    _: Annotated[User, Depends(require_roles("agent", "admin"))],
    db: Session = Depends(get_db),
):
    owner = db.get(Owner, owner_id)
    if not owner:
        raise HTTPException(status_code=404, detail="Propriétaire introuvable")
    try:
        db.delete(owner)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Impossible de supprimer un propriétaire associé à des biens",
        )
    return {"deleted": True, "id": str(owner_id)}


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
            "is_active": u.is_active,
            "license_number": ag.license_number,
            "specialty": ag.specialty,
            "agency_id": str(agency.id),
            "agency_name": agency.name,
            "city": agency.city,
        }
        for ag, u, agency in rows
    ]


@router.post("/agents", status_code=status.HTTP_201_CREATED)
def create_agent(
    payload: AgentCreate,
    _: Annotated[User, Depends(require_roles("admin"))],
    db: Session = Depends(get_db),
):
    agency = db.get(Agency, payload.agency_id)
    if not agency:
        raise HTTPException(status_code=404, detail="Agence introuvable")
    if db.query(User).filter(User.email == payload.email.lower()).first():
        raise HTTPException(status_code=409, detail="Un compte existe déjà avec cet e-mail")
    if db.query(Agent).filter(Agent.license_number == payload.license_number.strip()).first():
        raise HTTPException(status_code=409, detail="Ce numéro de licence est déjà attribué")

    u = User(
        email=payload.email.lower(),
        password_hash=hash_password(payload.password),
        full_name=payload.full_name.strip(),
        phone=payload.phone,
        role="agent",
        is_active=True,
    )
    db.add(u)
    db.flush()
    ag = Agent(
        user_id=u.id,
        agency_id=agency.id,
        license_number=payload.license_number.strip(),
        specialty=payload.specialty.strip(),
    )
    db.add(ag)
    db.commit()
    db.refresh(ag)
    return {
        "id": str(ag.id),
        "user_id": str(u.id),
        "full_name": u.full_name,
        "email": u.email,
        "phone": u.phone,
        "is_active": u.is_active,
        "license_number": ag.license_number,
        "specialty": ag.specialty,
        "agency_id": str(agency.id),
        "agency_name": agency.name,
        "city": agency.city,
    }


@router.put("/agents/{agent_id}")
def update_agent(
    agent_id: uuid.UUID,
    payload: AgentUpdate,
    _: Annotated[User, Depends(require_roles("admin"))],
    db: Session = Depends(get_db),
):
    ag = db.get(Agent, agent_id)
    if not ag:
        raise HTTPException(status_code=404, detail="Agent introuvable")
    u = db.get(User, ag.user_id)
    data = payload.model_dump(exclude_unset=True)
    if "agency_id" in data and data["agency_id"] is not None:
        if not db.get(Agency, data["agency_id"]):
            raise HTTPException(status_code=404, detail="Agence introuvable")
        ag.agency_id = data["agency_id"]
    if "license_number" in data and data["license_number"]:
        ag.license_number = data["license_number"].strip()
    if "specialty" in data and data["specialty"]:
        ag.specialty = data["specialty"].strip()
    if u:
        if "full_name" in data and data["full_name"]:
            u.full_name = data["full_name"].strip()
        if "phone" in data:
            u.phone = data["phone"]
        if "is_active" in data and data["is_active"] is not None:
            u.is_active = data["is_active"]
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Conflit de licence lors de la mise à jour")

    agency = db.get(Agency, ag.agency_id)
    return {
        "id": str(ag.id),
        "user_id": str(u.id) if u else None,
        "full_name": u.full_name if u else "",
        "email": u.email if u else "",
        "phone": u.phone if u else None,
        "is_active": u.is_active if u else True,
        "license_number": ag.license_number,
        "specialty": ag.specialty,
        "agency_id": str(ag.agency_id),
        "agency_name": agency.name if agency else "",
        "city": agency.city if agency else "",
    }


@router.delete("/agents/{agent_id}")
def delete_agent(
    agent_id: uuid.UUID,
    _: Annotated[User, Depends(require_roles("admin"))],
    db: Session = Depends(get_db),
):
    ag = db.get(Agent, agent_id)
    if not ag:
        raise HTTPException(status_code=404, detail="Agent introuvable")
    u = db.get(User, ag.user_id)
    try:
        db.delete(ag)
        if u:
            db.delete(u)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Impossible de supprimer un agent ayant déjà des biens, visites ou transactions",
        )
    return {"deleted": True, "id": str(agent_id)}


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
