import time

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.db import get_db
from app.es_client import get_es_client
from app.services.search_service import get_price_per_m2_analytics

router = APIRouter(prefix="/api/analytics", tags=["Analytique"])


@router.get("/overview")
def overview_counts(db: Session = Depends(get_db)):
    t0 = time.perf_counter()
    counts = db.execute(
        text(
            """
            SELECT
                (SELECT COUNT(*) FROM agencies) AS agencies,
                (SELECT COUNT(*) FROM agents) AS agents,
                (SELECT COUNT(*) FROM owners) AS owners,
                (SELECT COUNT(*) FROM properties) AS properties,
                (SELECT COUNT(*) FROM properties WHERE status = 'disponible') AS available_properties,
                (SELECT COUNT(*) FROM visits) AS visits,
                (SELECT COUNT(*) FROM transactions) AS transactions,
                (SELECT COUNT(*) FROM neighborhoods) AS neighborhoods
            """
        )
    ).mappings().one()
    duration_ms = round((time.perf_counter() - t0) * 1000, 2)
    return {
        "counts": dict(counts),
        "observability": {
            "engine": "PostgreSQL",
            "duration_ms": duration_ms,
            "query": "SELECT COUNT(*) FROM agencies, agents, owners, properties, visits, transactions, neighborhoods",
        },
    }


@router.get("/price-per-m2")
def price_per_m2(city: str | None = None, transaction_type: str | None = None):
    es = get_es_client()
    try:
        return get_price_per_m2_analytics(es, city=city, transaction_type=transaction_type)
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"Elasticsearch indisponible pour l'analytique : {exc}")
