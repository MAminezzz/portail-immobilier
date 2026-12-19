from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6, max_length=128)
    full_name: str = Field(min_length=2, max_length=150)
    phone: str | None = None


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class UserOut(BaseModel):
    id: UUID
    email: str
    full_name: str
    phone: str | None
    role: str
    agent_id: UUID | None = None
    agency_id: UUID | None = None


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class PropertyCreate(BaseModel):
    title: str = Field(min_length=5, max_length=220)
    description: str = Field(min_length=10)
    transaction_type: str = Field(pattern="^(vente|location)$")
    property_type: str = Field(pattern="^(appartement|villa|riad|duplex|studio|terrain|bureau)$")
    status: str = Field(default="disponible", pattern="^(disponible|reserve|vendu|loue|archive)$")
    price_mad: float = Field(gt=0)
    surface_m2: float = Field(gt=0)
    rooms: int = Field(ge=0, default=1)
    bedrooms: int = Field(ge=0, default=1)
    bathrooms: int = Field(ge=0, default=1)
    floor: int | None = None
    has_elevator: bool = False
    has_parking: bool = False
    has_garden: bool = False
    has_pool: bool = False
    city: str
    neighborhood_id: UUID
    address: str
    latitude: float
    longitude: float
    images: list[str] = Field(default_factory=list)
    owner_id: UUID | None = None
    agent_id: UUID | None = None


class PropertyUpdate(BaseModel):
    title: str | None = None
    description: str | None = None
    transaction_type: str | None = Field(default=None, pattern="^(vente|location)$")
    property_type: str | None = Field(default=None, pattern="^(appartement|villa|riad|duplex|studio|terrain|bureau)$")
    status: str | None = Field(default=None, pattern="^(disponible|reserve|vendu|loue|archive)$")
    price_mad: float | None = Field(default=None, gt=0)
    surface_m2: float | None = Field(default=None, gt=0)
    rooms: int | None = Field(default=None, ge=0)
    bedrooms: int | None = Field(default=None, ge=0)
    bathrooms: int | None = Field(default=None, ge=0)
    floor: int | None = None
    has_elevator: bool | None = None
    has_parking: bool | None = None
    has_garden: bool | None = None
    has_pool: bool | None = None
    address: str | None = None
    neighborhood_id: UUID | None = None
    owner_id: UUID | None = None
    latitude: float | None = None
    longitude: float | None = None
    images: list[str] | None = None


class OwnerCreate(BaseModel):
    full_name: str = Field(min_length=2, max_length=150)
    email: EmailStr
    phone: str = Field(min_length=6, max_length=40)
    owner_type: str = Field(default="particulier", pattern="^(particulier|promoteur|entreprise)$")
    city: str = Field(min_length=2, max_length=80)


class OwnerUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=150)
    email: EmailStr | None = None
    phone: str | None = Field(default=None, min_length=6, max_length=40)
    owner_type: str | None = Field(default=None, pattern="^(particulier|promoteur|entreprise)$")
    city: str | None = Field(default=None, min_length=2, max_length=80)


class AgencyCreate(BaseModel):
    name: str = Field(min_length=2, max_length=150)
    city: str = Field(min_length=2, max_length=80)
    address: str = Field(min_length=4, max_length=255)
    phone: str = Field(min_length=6, max_length=40)
    email: EmailStr


class AgencyUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=150)
    city: str | None = Field(default=None, min_length=2, max_length=80)
    address: str | None = Field(default=None, min_length=4, max_length=255)
    phone: str | None = Field(default=None, min_length=6, max_length=40)
    email: EmailStr | None = None


class AgentCreate(BaseModel):
    full_name: str = Field(min_length=2, max_length=150)
    email: EmailStr
    password: str = Field(min_length=6, max_length=128)
    phone: str | None = None
    agency_id: UUID
    license_number: str = Field(min_length=3, max_length=60)
    specialty: str = Field(default="Résidentiel", max_length=120)


class AgentUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=150)
    phone: str | None = None
    agency_id: UUID | None = None
    license_number: str | None = Field(default=None, min_length=3, max_length=60)
    specialty: str | None = Field(default=None, max_length=120)
    is_active: bool | None = None


class GeoPointIn(BaseModel):
    lat: float
    lon: float


class SearchRequest(BaseModel):
    q: str | None = None
    city: str | None = None
    neighborhood: str | None = None
    transaction_type: str | None = None
    property_type: str | list[str] | None = None
    status: str | None = None
    min_price: float | None = None
    max_price: float | None = None
    min_surface: float | None = None
    max_surface: float | None = None
    min_rooms: int | None = None
    has_elevator: bool | None = None
    has_parking: bool | None = None
    has_garden: bool | None = None
    has_pool: bool | None = None
    center_lat: float | None = None
    center_lon: float | None = None
    radius_km: float | None = None
    polygon: list[GeoPointIn] | None = None
    sort_by: str = "relevance"
    page: int = Field(default=1, ge=1)
    page_size: int = Field(default=20, ge=1, le=100)


class MapPinsRequest(SearchRequest):
    north: float | None = None
    south: float | None = None
    east: float | None = None
    west: float | None = None
    limit: int = Field(default=2500, ge=1, le=3000)


class VisitCreate(BaseModel):
    property_id: UUID
    scheduled_start: datetime
    scheduled_end: datetime
    notes: str | None = None


class VisitStatusUpdate(BaseModel):
    status: str = Field(pattern="^(planifiee|confirmee|annulee|terminee)$")


class TransactionCreate(BaseModel):
    property_id: UUID
    client_id: UUID
    transaction_type: str = Field(pattern="^(vente|location)$")
    amount_mad: float = Field(gt=0)
    commission_mad: float = Field(ge=0, default=0)
    notes: str | None = None


class TransactionStatusUpdate(BaseModel):
    status: str = Field(pattern="^(en_cours|finalisee|annulee)$")


class SavedSearchCreate(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    criteria: dict[str, Any] = Field(default_factory=dict)
    email_alerts: bool = True


class ReindexOut(BaseModel):
    indexed: int
    percolators_synced: int
    duration_ms: float
