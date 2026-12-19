import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError, SQLAlchemyError

from app.config import settings
from app.db import Base, SessionLocal, engine
from app.es_client import ensure_indices, get_es_client
from app.middleware import RateLimitMiddleware, SecurityHeadersMiddleware
from app.models import AssistantConversation, ClientNotification
from app.routers import (
    alerts,
    analytics,
    assistant,
    auth,
    favorites,
    properties,
    reference,
    saved_searches,
    supervision,
    transactions,
    visits,
)

logger = logging.getLogger("atlasimmo.api")


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        Base.metadata.create_all(
            bind=engine,
            tables=[ClientNotification.__table__, AssistantConversation.__table__],
            checkfirst=True,
        )
    except Exception:
        pass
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

allowed_origins = [o.strip() for o in settings.cors_origins.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)
app.add_middleware(
    RateLimitMiddleware,
    enabled=settings.rate_limit_enabled,
    general_limit=settings.rate_limit_requests_per_minute,
    auth_limit=settings.rate_limit_auth_per_minute,
)
app.add_middleware(SecurityHeadersMiddleware)


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    return JSONResponse(
        status_code=422,
        content={
            "error": "validation_error",
            "message": "Les paramètres fournis sont invalides.",
            "detail": exc.errors(),
        },
    )


@app.exception_handler(IntegrityError)
async def integrity_exception_handler(request: Request, exc: IntegrityError):
    logger.warning("Integrity error on %s: %s", request.url.path, type(exc).__name__)
    return JSONResponse(
        status_code=409,
        content={
            "error": "integrity_conflict",
            "message": "Conflit d'intégrité ou doublon détecté en base de données.",
        },
    )


@app.exception_handler(SQLAlchemyError)
async def sqlalchemy_exception_handler(request: Request, exc: SQLAlchemyError):
    logger.exception("Database error on %s", request.url.path)
    return JSONResponse(
        status_code=500,
        content={
            "error": "database_error",
            "message": "Erreur lors de l'accès à la base de données.",
        },
    )


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    logger.exception("Unhandled exception on %s", request.url.path)
    return JSONResponse(
        status_code=500,
        content={
            "error": "internal_error",
            "message": "Une erreur interne est survenue.",
        },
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
app.include_router(assistant.router)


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
