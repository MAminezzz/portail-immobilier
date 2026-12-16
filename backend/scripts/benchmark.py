"""
Real latency benchmark script (no invented numbers).
Measures median and p95 latencies over 30 iterations per scenario against live PG + ES.
"""
import json
import statistics
import time

from sqlalchemy import text

from app.db import SessionLocal
from app.es_client import get_es_client
from app.services.search_service import get_price_per_m2_analytics, search_properties


def percentile(sorted_vals: list[float], p: float) -> float:
    if not sorted_vals:
        return 0.0
    k = (len(sorted_vals) - 1) * (p / 100.0)
    f = int(k)
    c = min(f + 1, len(sorted_vals) - 1)
    if f == c:
        return round(sorted_vals[f], 2)
    return round(sorted_vals[f] + (sorted_vals[c] - sorted_vals[f]) * (k - f), 2)


def measure(label: str, fn, iterations: int = 30) -> dict:
    # Warmup
    fn()
    samples = []
    last_total = None
    for _ in range(iterations):
        t0 = time.perf_counter()
        res = fn()
        samples.append((time.perf_counter() - t0) * 1000.0)
        if isinstance(res, dict) and "total" in res:
            last_total = res["total"]
    samples.sort()
    return {
        "scenario": label,
        "iterations": iterations,
        "median_ms": round(statistics.median(samples), 2),
        "p95_ms": percentile(samples, 95),
        "min_ms": round(samples[0], 2),
        "max_ms": round(samples[-1], 2),
        "hits": last_total,
    }


def main() -> None:
    es = get_es_client()
    db = SessionLocal()

    sample_id = db.execute(text("SELECT id::text FROM properties LIMIT 1")).scalar()

    results = [
        measure(
            "ES Recherche plein texte floue ('vila piscne anfa')",
            lambda: search_properties(es, {"q": "vila piscne anfa"}, page=1, page_size=20),
        ),
        measure(
            "ES Filtres combinés + Facettes (Casablanca, vente, 500k-2.5M)",
            lambda: search_properties(
                es,
                {"city": "Casablanca", "transaction_type": "vente", "min_price": 500000, "max_price": 2500000},
                page=1,
                page_size=20,
            ),
        ),
        measure(
            "ES Géospatial Rayon (geo_distance 5 km autour de Maârif)",
            lambda: search_properties(
                es,
                {"center_lat": 33.5815, "center_lon": -7.6345, "radius_km": 5},
                sort_by="distance",
                page=1,
                page_size=20,
            ),
        ),
        measure(
            "ES Géospatial Polygone (geo_polygon Anfa-Maârif)",
            lambda: search_properties(
                es,
                {
                    "polygon": [
                        {"lat": 33.575, "lon": -7.665},
                        {"lat": 33.602, "lon": -7.665},
                        {"lat": 33.602, "lon": -7.625},
                        {"lat": 33.575, "lon": -7.625},
                    ]
                },
                page=1,
                page_size=20,
            ),
        ),
        measure(
            "ES Analytique Prix/m² (Vente & Location séparés)",
            lambda: get_price_per_m2_analytics(es),
        ),
        measure(
            "PG Fiche bien + jointures (agence, agent, propriétaire)",
            lambda: db.execute(
                text(
                    """
                    SELECT p.id, p.title, a.name, u.full_name, o.full_name
                    FROM properties p
                    JOIN agencies a ON a.id = p.agency_id
                    JOIN agents ag ON ag.id = p.agent_id
                    JOIN users u ON u.id = ag.user_id
                    JOIN owners o ON o.id = p.owner_id
                    WHERE p.id = :pid
                    """
                ),
                {"pid": sample_id},
            ).first(),
        ),
        measure(
            "PG Vérification spatiale ST_Contains (PostGIS)",
            lambda: db.execute(
                text(
                    """
                    SELECT COUNT(*) FROM properties p
                    JOIN neighborhoods n ON n.id = p.neighborhood_id
                    WHERE p.city = 'Rabat' AND ST_Contains(n.boundary, p.location)
                    """
                )
            ).scalar(),
            iterations=15,
        ),
    ]
    db.close()
    print(json.dumps(results, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
