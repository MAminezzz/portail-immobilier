from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.db import SessionLocal
from app.es_client import ensure_indices, get_es_client
from app.routers import (
    alerts,
    analytics,
    auth,
    favorites,
    properties,
    reference,
    saved_searches,
    supervision,
    transactions,
    visits,
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        es = get_es_client()
        ensure_indices(es)
    except Exception:
        # API stays able to serve PostgreSQL health/auth even during ES outage
        pass
    yield


app = FastAPI(
    title="AtlasImmo API — Portail Immobilier Maroc (PG + PostGIS + Elasticsearch)",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(reference.router)
app.include_router(properties.router)
app.include_router(visits.router)
app.include_router(transactions.router)
app.include_router(favorites.router)
app.include_router(saved_searches.router)
app.include_router(alerts.router)
app.include_router(analytics.router)
app.include_router(supervision.router)


@app.get("/api/health")
def health():
    pg_ok = False
    try:
        with SessionLocal() as db:
            db.execute(text("SELECT 1"))
            pg_ok = True
    except Exception:
        pg_ok = False

    es_ok = False
    try:
        es = get_es_client()
        es_ok = bool(es.ping())
    except Exception:
        es_ok = False

    return {
        "status": "ok" if pg_ok else "degraded",
        "postgres": pg_ok,
        "elasticsearch": es_ok,
    }
