"""
Real latency & throughput benchmark script (no invented numbers).
Measures median and p95 latencies over >= 100 iterations per scenario comparing
PostgreSQL + PostGIS vs Elasticsearch, plus bulk synchronization throughput.
"""
import argparse
import json
import statistics
import time

from elasticsearch import helpers
from sqlalchemy import text

from app.config import settings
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


def measure(scenario: str, engine: str, fn, iterations: int = 100) -> dict:
    # Warmup call so caches/connection pools are initialized
    fn()
    samples = []
    last_hits = None
    for _ in range(iterations):
        t0 = time.perf_counter()
        res = fn()
        samples.append((time.perf_counter() - t0) * 1000.0)
        if isinstance(res, dict) and "total" in res:
            last_hits = res["total"]
        elif isinstance(res, int):
            last_hits = res
    samples.sort()
    return {
        "scenario": scenario,
        "engine": engine,
        "iterations": iterations,
        "median_ms": round(statistics.median(samples), 2),
        "p95_ms": percentile(samples, 95),
        "min_ms": round(samples[0], 2),
        "max_ms": round(samples[-1], 2),
        "hits": last_hits,
    }


def benchmark_sync_throughput(db, es, batch_size: int = 1000, rounds: int = 5) -> dict:
    """Measure real PostgreSQL -> Elasticsearch _bulk indexing throughput (idempotent on existing docs)."""
    sql = text(
        """
        SELECT
            p.id::text AS id,
            p.reference_code,
            p.title,
            p.description,
            p.transaction_type,
            p.property_type,
            p.status,
            p.price_mad::float8 AS price_mad,
            p.surface_m2::float8 AS surface_m2,
            p.price_per_m2::float8 AS price_per_m2,
            p.rooms,
            p.bedrooms,
            p.bathrooms,
            p.floor,
            p.has_elevator,
            p.has_parking,
            p.has_garden,
            p.has_pool,
            p.city,
            p.neighborhood_id::text AS neighborhood_id,
            p.neighborhood,
            p.address,
            p.latitude,
            p.longitude,
            p.images,
            p.agency_id::text AS agency_id,
            a.name AS agency_name,
            p.agent_id::text AS agent_id,
            u.full_name AS agent_name,
            p.published_at,
            p.updated_at
        FROM properties p
        JOIN agencies a ON a.id = p.agency_id
        JOIN agents ag ON ag.id = p.agent_id
        JOIN users u ON u.id = ag.user_id
        LIMIT :lim
        """
    )

    t_fetch0 = time.perf_counter()
    rows = db.execute(sql, {"lim": batch_size}).mappings().all()
    fetch_ms = (time.perf_counter() - t_fetch0) * 1000.0

    actions = [
        {
            "_op_type": "index",
            "_index": settings.es_index_properties,
            "_id": r["id"],
            "_source": {
                "id": r["id"],
                "reference_code": r["reference_code"],
                "title": r["title"],
                "description": r["description"],
                "transaction_type": r["transaction_type"],
                "property_type": r["property_type"],
                "status": r["status"],
                "price_mad": r["price_mad"],
                "surface_m2": r["surface_m2"],
                "price_per_m2": r["price_per_m2"],
                "rooms": r["rooms"],
                "bedrooms": r["bedrooms"],
                "bathrooms": r["bathrooms"],
                "floor": r["floor"],
                "has_elevator": r["has_elevator"],
                "has_parking": r["has_parking"],
                "has_garden": r["has_garden"],
                "has_pool": r["has_pool"],
                "city": r["city"],
                "neighborhood_id": r["neighborhood_id"],
                "neighborhood": r["neighborhood"],
                "address": r["address"],
                "location": {"lat": r["latitude"], "lon": r["longitude"]},
                "images": r["images"] or [],
                "agency_id": r["agency_id"],
                "agency_name": r["agency_name"],
                "agent_id": r["agent_id"],
                "agent_name": r["agent_name"],
                "published_at": r["published_at"].isoformat() if r["published_at"] else None,
                "updated_at": r["updated_at"].isoformat() if r["updated_at"] else None,
            },
        }
        for r in rows
    ]

    round_durations_ms = []
    for _ in range(rounds):
        t0 = time.perf_counter()
        helpers.bulk(es, actions, request_timeout=60)
        round_durations_ms.append((time.perf_counter() - t0) * 1000.0)

    round_durations_ms.sort()
    median_ms = statistics.median(round_durations_ms)
    total_docs = len(actions) * rounds
    total_sec = sum(round_durations_ms) / 1000.0
    return {
        "batch_size": len(actions),
        "rounds": rounds,
        "pg_fetch_ms": round(fetch_ms, 2),
        "bulk_median_ms": round(median_ms, 2),
        "bulk_p95_ms": percentile(round_durations_ms, 95),
        "throughput_docs_per_sec": round(total_docs / total_sec, 1) if total_sec > 0 else 0.0,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Benchmark PostgreSQL+PostGIS vs Elasticsearch")
    parser.add_argument("--iterations", type=int, default=100, help="Number of repetitions per query (default: 100)")
    args = parser.parse_args()
    n = max(100, args.iterations)

    es = get_es_client()
    db = SessionLocal()
    sample_id = db.execute(text("SELECT id::text FROM properties LIMIT 1")).scalar()

    polygon_wkt = "POLYGON((-7.665 33.575, -7.665 33.602, -7.625 33.602, -7.625 33.575, -7.665 33.575))"
    polygon_coords = [
        {"lat": 33.575, "lon": -7.665},
        {"lat": 33.602, "lon": -7.665},
        {"lat": 33.602, "lon": -7.625},
        {"lat": 33.575, "lon": -7.625},
    ]

    def pg_text_exact():
        rows = db.execute(
            text(
                """
                SELECT id, title, price_mad FROM properties
                WHERE status = 'disponible'
                  AND (title ILIKE '%villa%' OR description ILIKE '%villa%')
                  AND (title ILIKE '%piscine%' OR description ILIKE '%piscine%')
                  AND (neighborhood ILIKE '%anfa%' OR title ILIKE '%anfa%')
                ORDER BY price_mad DESC
                LIMIT 20
                """
            )
        ).all()
        return len(rows)

    def pg_text_typo():
        rows = db.execute(
            text(
                """
                SELECT id, title FROM properties
                WHERE status = 'disponible'
                  AND (title ILIKE '%vila%' OR description ILIKE '%vila%')
                  AND (title ILIKE '%piscne%' OR description ILIKE '%piscne%')
                LIMIT 20
                """
            )
        ).all()
        return len(rows)

    def pg_radius():
        rows = db.execute(
            text(
                """
                SELECT id, ST_Distance(location::geography, ST_SetSRID(ST_MakePoint(-7.6345, 33.5815), 4326)::geography) AS dist_m
                FROM properties
                WHERE status = 'disponible'
                  AND ST_DWithin(location::geography, ST_SetSRID(ST_MakePoint(-7.6345, 33.5815), 4326)::geography, 5000)
                ORDER BY dist_m ASC
                LIMIT 20
                """
            )
        ).all()
        return len(rows)

    def pg_polygon():
        rows = db.execute(
            text(
                """
                SELECT id, title, price_mad
                FROM properties
                WHERE status = 'disponible'
                  AND ST_Contains(ST_GeomFromText(:wkt, 4326), location)
                LIMIT 20
                """
            ),
            {"wkt": polygon_wkt},
        ).all()
        return len(rows)

    def pg_facets():
        rows = db.execute(
            text(
                """
                SELECT property_type, neighborhood, COUNT(*) AS cnt
                FROM properties
                WHERE status = 'disponible'
                  AND city = 'Casablanca'
                  AND transaction_type = 'vente'
                  AND price_mad BETWEEN 500000 AND 2500000
                GROUP BY property_type, neighborhood
                """
            )
        ).all()
        total = sum(r.cnt for r in rows)
        return total

    def pg_price_m2():
        rows = db.execute(
            text(
                """
                SELECT transaction_type, city, neighborhood,
                       ROUND(AVG(price_mad / surface_m2)::numeric, 2) AS avg_m2,
                       COUNT(*) AS cnt
                FROM properties
                WHERE status = 'disponible' AND surface_m2 > 0
                GROUP BY transaction_type, city, neighborhood
                """
            )
        ).all()
        return len(rows)

    def pg_detail():
        db.execute(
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
        ).first()
        return 1

    benchmarks = [
        # 1. Texte
        measure("1a. Texte exact ('villa piscine anfa')", "PostgreSQL (ILIKE)", pg_text_exact, n),
        measure(
            "1a. Texte exact ('villa piscine anfa')",
            "Elasticsearch (multi_match)",
            lambda: search_properties(es, {"q": "villa piscine anfa"}, page=1, page_size=20),
            n,
        ),
        measure("1b. Texte avec fautes ('vila piscne anfa')", "PostgreSQL (ILIKE)", pg_text_typo, n),
        measure(
            "1b. Texte avec fautes ('vila piscne anfa')",
            "Elasticsearch (fuzziness AUTO)",
            lambda: search_properties(es, {"q": "vila piscne anfa"}, page=1, page_size=20),
            n,
        ),
        # 2. Rayon
        measure("2. Géospatial Rayon 5 km (Maârif)", "PostGIS (ST_DWithin)", pg_radius, n),
        measure(
            "2. Géospatial Rayon 5 km (Maârif)",
            "Elasticsearch (geo_distance)",
            lambda: search_properties(
                es,
                {"center_lat": 33.5815, "center_lon": -7.6345, "radius_km": 5},
                sort_by="distance",
                page=1,
                page_size=20,
            ),
            n,
        ),
        # 3. Polygone
        measure("3. Géospatial Polygone (Anfa-Maârif)", "PostGIS (ST_Contains)", pg_polygon, n),
        measure(
            "3. Géospatial Polygone (Anfa-Maârif)",
            "Elasticsearch (geo_polygon)",
            lambda: search_properties(es, {"polygon": polygon_coords}, page=1, page_size=20),
            n,
        ),
        # 4. Filtres + Facettes
        measure("4. Filtres + Facettes (Casa vente 500k-2.5M)", "PostgreSQL (GROUP BY)", pg_facets, n),
        measure(
            "4. Filtres + Facettes (Casa vente 500k-2.5M)",
            "Elasticsearch (aggs + post_filter)",
            lambda: search_properties(
                es,
                {"city": "Casablanca", "transaction_type": "vente", "min_price": 500000, "max_price": 2500000},
                page=1,
                page_size=20,
            ),
            n,
        ),
        # 5. Prix moyen au m2 (Vente vs Location)
        measure("5. Analytique Prix/m² (Vente & Location)", "PostgreSQL (AVG GROUP BY)", pg_price_m2, n),
        measure(
            "5. Analytique Prix/m² (Vente & Location)",
            "Elasticsearch (terms + avg)",
            lambda: get_price_per_m2_analytics(es),
            n,
        ),
        # 6. Fiche detail transactionnelle (avantage PostgreSQL)
        measure("6. Fiche bien + 4 jointures ACID", "PostgreSQL (PK + JOIN)", pg_detail, n),
    ]

    sync_perf = benchmark_sync_throughput(db, es, batch_size=1000, rounds=5)
    db.close()

    output = {
        "iterations_per_query": n,
        "benchmarks": benchmarks,
        "sync_throughput": sync_perf,
    }
    print(json.dumps(output, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
