from sqlalchemy.orm import Session

from app.models import Agency, Agent, OutboxEvent, Property, User


def property_to_es_doc(prop: Property, db: Session | None = None) -> dict:
    agency_name = None
    agent_name = None
    if prop.agency is not None:
        agency_name = prop.agency.name
    elif db is not None:
        agency = db.get(Agency, prop.agency_id)
        agency_name = agency.name if agency else None

    if prop.agent is not None and prop.agent.user is not None:
        agent_name = prop.agent.user.full_name
    elif db is not None:
        agent = db.get(Agent, prop.agent_id)
        if agent is not None:
            user = db.get(User, agent.user_id)
            agent_name = user.full_name if user else None

    price_mad = float(prop.price_mad)
    surface_m2 = float(prop.surface_m2)
    price_per_m2 = float(prop.price_per_m2) if prop.price_per_m2 is not None else round(price_mad / surface_m2, 2)

    return {
        "id": str(prop.id),
        "reference_code": prop.reference_code,
        "title": prop.title,
        "description": prop.description,
        "transaction_type": prop.transaction_type,
        "property_type": prop.property_type,
        "status": prop.status,
        "price_mad": price_mad,
        "surface_m2": surface_m2,
        "price_per_m2": price_per_m2,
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
        "location": {"lat": prop.latitude, "lon": prop.longitude},
        "images": prop.images or [],
        "agency_id": str(prop.agency_id),
        "agency_name": agency_name,
        "agent_id": str(prop.agent_id),
        "agent_name": agent_name,
        "published_at": prop.published_at.isoformat() if prop.published_at else None,
        "updated_at": prop.updated_at.isoformat() if prop.updated_at else None,
    }


def enqueue_property_event(db: Session, prop: Property, event_type: str = "UPSERT") -> OutboxEvent:
    payload = property_to_es_doc(prop, db=db) if event_type == "UPSERT" else {"id": str(prop.id)}
    ev = OutboxEvent(
        aggregate_type="property",
        aggregate_id=prop.id,
        event_type=event_type,
        payload=payload,
        status="pending",
    )
    db.add(ev)
    return ev
