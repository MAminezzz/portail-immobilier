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
def price_per_m2(
    city: str | None = None,
    transaction_type: str | None = None,
    db: Session = Depends(get_db),
):
    es = get_es_client()
    try:
        return get_price_per_m2_analytics(es, city=city, transaction_type=transaction_type)
    except Exception:
        t0 = time.perf_counter()
        where_clauses = ["status = 'disponible'"]
        params: dict[str, object] = {}
        if city:
            where_clauses.append("city = :city")
            params["city"] = city
        if transaction_type:
            where_clauses.append("transaction_type = :tx")
            params["tx"] = transaction_type
        where_sql = " AND ".join(where_clauses)

        rows = db.execute(
            text(
                f"""
                SELECT transaction_type, city, neighborhood,
                       COUNT(*) AS cnt,
                       ROUND(AVG(price_per_m2)::numeric, 2)::float8 AS avg_m2,
                       ROUND(AVG(price_mad)::numeric, 2)::float8 AS avg_mad,
                       ROUND(MIN(price_per_m2)::numeric, 2)::float8 AS min_m2,
                       ROUND(MAX(price_per_m2)::numeric, 2)::float8 AS max_m2,
                       ROUND(AVG(surface_m2)::numeric, 1)::float8 AS avg_surface
                FROM properties
                WHERE {where_sql}
                GROUP BY transaction_type, city, neighborhood
                ORDER BY avg_m2 DESC
                """
            ),
            params,
        ).mappings().all()

        sections: dict[str, dict] = {}
        for tx_key in ("vente", "location"):
            tx_rows = [r for r in rows if r["transaction_type"] == tx_key]
            tot = sum(int(r["cnt"]) for r in tx_rows)
            avg_m2_all = round(sum(r["avg_m2"] * r["cnt"] for r in tx_rows) / tot, 2) if tot else 0
            avg_mad_all = round(sum(r["avg_mad"] * r["cnt"] for r in tx_rows) / tot, 2) if tot else 0
            city_map: dict[str, dict] = {}
            nbs = []
            for r in tx_rows:
                c = city_map.setdefault(r["city"], {"city": r["city"], "count": 0, "sum_m2": 0.0})
                c["count"] += int(r["cnt"])
                c["sum_m2"] += float(r["avg_m2"]) * int(r["cnt"])
                nbs.append(
                    {
                        "city": r["city"],
                        "neighborhood": r["neighborhood"],
                        "count": int(r["cnt"]),
                        "avg_price_m2": r["avg_m2"],
                        "min_price_m2": r["min_m2"],
                        "max_price_m2": r["max_m2"],
                        "avg_surface": r["avg_surface"],
                    }
                )
            cities = [
                {
                    "city": v["city"],
                    "count": v["count"],
                    "avg_price_m2": round(v["sum_m2"] / v["count"], 2) if v["count"] else 0,
                    "median_price_m2": round(v["sum_m2"] / v["count"], 2) if v["count"] else 0,
                }
                for v in city_map.values()
            ]
            sections[tx_key] = {
                "total": tot,
                "avg_price_m2": avg_m2_all,
                "avg_price_mad": avg_mad_all,
                "cities": cities,
                "neighborhoods": nbs,
            }

        return {
            "vente": sections["vente"],
            "location": sections["location"],
            "observability": {
                "engine": "PostgreSQL (mode secours ES en démarrage)",
                "duration_ms": round((time.perf_counter() - t0) * 1000, 2),
                "query": f"SELECT ... FROM properties WHERE {where_sql} GROUP BY transaction_type, city, neighborhood",
            },
        }
