"""
End-to-end integration tests against the live Docker Compose stack:
- PostgreSQL + PostGIS (port 5434)
- Elasticsearch (port 9200)
- FastAPI API (port 8000)
- Sync Worker + Mailpit (port 8025)
"""
from datetime import datetime, timedelta, timezone
import os
import time

import httpx
from sqlalchemy import text

from app.db import SessionLocal
from app.es_client import get_es_client
from app.services.reindex_service import check_pg_es_consistency

API_URL = os.getenv("API_URL", "http://localhost:8000")
MAILPIT_URL = os.getenv("MAILPIT_URL", "http://mailpit:8025")


def _login(email: str, password: str) -> str:
    r = httpx.post(f"{API_URL}/api/auth/login", json={"email": email, "password": password}, timeout=10)
    assert r.status_code == 200, r.text
    return r.json()["access_token"]


def test_health_and_30k_seed_consistency():
    r = httpx.get(f"{API_URL}/api/health", timeout=10)
    assert r.status_code == 200
    data = r.json()
    assert data["postgres"] is True
    assert data["elasticsearch"] is True

    db = SessionLocal()
    es = get_es_client()
    try:
        pg_count = db.execute(text("SELECT COUNT(*) FROM properties")).scalar()
        assert pg_count >= 30000

        # Verify every property point is strictly inside its PostGIS neighborhood polygon
        outside = db.execute(
            text(
                """
                SELECT COUNT(*) FROM properties p
                JOIN neighborhoods n ON n.id = p.neighborhood_id
                WHERE NOT ST_Contains(n.boundary, p.location)
                """
            )
        ).scalar()
        assert outside == 0

        cons = check_pg_es_consistency(db, es)
        assert cons["pg_count"] >= 30000
        assert cons["es_count"] == cons["pg_count"]
    finally:
        db.close()


def test_elasticsearch_fuzzy_geo_facets_and_analytics():
    # Fuzzy French search with deliberate typos
    r = httpx.post(
        f"{API_URL}/api/properties/search",
        json={"q": "vila piscne anfa", "page_size": 10},
        timeout=15,
    )
    assert r.status_code == 200
    body = r.json()
    assert body["total"] > 0
    assert body["observability"]["engine"] == "Elasticsearch"
    assert len(body["facets"]["cities"]) > 0

    # Geo distance (5 km around Maarif, Casablanca)
    r_dist = httpx.post(
        f"{API_URL}/api/properties/search",
        json={"center_lat": 33.5815, "center_lon": -7.6345, "radius_km": 5, "sort_by": "distance"},
        timeout=15,
    )
    assert r_dist.status_code == 200
    assert r_dist.json()["total"] > 0

    # Geo polygon
    r_poly = httpx.post(
        f"{API_URL}/api/properties/search",
        json={
            "polygon": [
                {"lat": 33.575, "lon": -7.665},
                {"lat": 33.602, "lon": -7.665},
                {"lat": 33.602, "lon": -7.625},
                {"lat": 33.575, "lon": -7.625},
            ]
        },
        timeout=15,
    )
    assert r_poly.status_code == 200
    assert r_poly.json()["total"] > 0

    # Separated vente vs location price/m2
    r_analytics = httpx.get(f"{API_URL}/api/analytics/price-per-m2", timeout=15)
    assert r_analytics.status_code == 200
    an = r_analytics.json()
    assert an["vente"]["avg_price_m2"] > an["location"]["avg_price_m2"] * 10


def test_visit_no_double_booking_and_percolator_alert():
    client_token = _login("client@atlasimmo.ma", "AtlasClient2026!")
    agent_token = _login("agent.casa@atlasimmo.ma", "AtlasAgent2026!")

    # Pick an available property
    search_res = httpx.post(
        f"{API_URL}/api/properties/search",
        json={"city": "Casablanca", "transaction_type": "vente", "page_size": 1},
        timeout=10,
    ).json()
    prop_id = search_res["items"][0]["id"]

    # Book a visit at a unique future date
    start = (datetime.now(timezone.utc) + timedelta(days=25)).replace(hour=14, minute=0, second=0, microsecond=0)
    end = start + timedelta(hours=1)
    v1 = httpx.post(
        f"{API_URL}/api/visits",
        headers={"Authorization": f"Bearer {client_token}"},
        json={"property_id": prop_id, "scheduled_start": start.isoformat(), "scheduled_end": end.isoformat()},
        timeout=10,
    )
    assert v1.status_code == 201, v1.text
    visit_id = v1.json()["id"]

    # Attempt overlapping visit -> must be rejected by PostgreSQL GiST exclusion constraint (409)
    v2 = httpx.post(
        f"{API_URL}/api/visits",
        headers={"Authorization": f"Bearer {client_token}"},
        json={
            "property_id": prop_id,
            "scheduled_start": (start + timedelta(minutes=30)).isoformat(),
            "scheduled_end": (end + timedelta(minutes=30)).isoformat(),
        },
        timeout=10,
    )
    assert v2.status_code == 409

    # Cleanup visit
    httpx.patch(
        f"{API_URL}/api/visits/{visit_id}/status",
        headers={"Authorization": f"Bearer {client_token}"},
        json={"status": "annulee"},
        timeout=10,
    )

    # Test Percolator alert + Mailpit email when agent publishes matching property
    nbs = httpx.get(f"{API_URL}/api/reference/neighborhoods?city=Casablanca", timeout=10).json()["items"]
    anfa = next(n for n in nbs if n["name"] == "Anfa")

    created = httpx.post(
        f"{API_URL}/api/properties",
        headers={"Authorization": f"Bearer {agent_token}"},
        json={
            "title": "Appartement test Percolator Anfa",
            "description": "Appartement de test pour validation outbox et alerte percolator sans doublon.",
            "transaction_type": "vente",
            "property_type": "appartement",
            "price_mad": 1950000,
            "surface_m2": 110,
            "rooms": 4,
            "bedrooms": 2,
            "bathrooms": 2,
            "city": "Casablanca",
            "neighborhood_id": anfa["id"],
            "address": "12 Rue test Anfa",
            "latitude": anfa["center_lat"],
            "longitude": anfa["center_lon"],
        },
        timeout=10,
    )
    assert created.status_code == 201, created.text
    new_prop_id = created.json()["id"]

    # Wait up to 10s for sync_worker to process outbox + trigger percolator + send email
    found_alert = False
    for _ in range(10):
        alerts = httpx.get(
            f"{API_URL}/api/alerts",
            headers={"Authorization": f"Bearer {client_token}"},
            timeout=10,
        ).json()["items"]
        if any(a["property_id"] == new_prop_id for a in alerts):
            found_alert = True
            break
        time.sleep(1)

    assert found_alert, "Expected percolator alert in client alerts!"

    # Verify Mailpit received at least 1 message
    mp = httpx.get(f"{MAILPIT_URL}/api/v1/messages", timeout=10).json()
    assert mp.get("total", 0) >= 1

    # Delete test property and wait for worker outbox DELETE sync
    d = httpx.delete(
        f"{API_URL}/api/properties/{new_prop_id}",
        headers={"Authorization": f"Bearer {agent_token}"},
        timeout=10,
    )
    assert d.status_code == 200
    time.sleep(2.5)
