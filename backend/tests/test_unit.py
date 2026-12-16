from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.testclient import TestClient
from pydantic import BaseModel

from app.auth import hash_password, verify_password
from app.main import validation_exception_handler
from app.middleware import RateLimitMiddleware, SecurityHeadersMiddleware, SlidingWindowRateLimiter, rate_limiter
from app.services.search_service import build_es_query_from_criteria, build_text_query


def test_password_hashing():
    h = hash_password("AtlasDemo2026!")
    assert h != "AtlasDemo2026!"
    assert verify_password("AtlasDemo2026!", h) is True
    assert verify_password("wrong-password", h) is False


def test_build_text_query_splits_tokens_with_fuzziness():
    q = build_text_query("vila piscne anfa")
    must = q["bool"]["must"]
    assert len(must) == 3
    assert must[0]["multi_match"]["query"] == "vila"
    assert must[0]["multi_match"]["fuzziness"] == "AUTO"


def test_build_es_query_from_criteria_filters_and_geo():
    query = build_es_query_from_criteria(
        {
            "q": "appartement lumineux",
            "city": "Casablanca",
            "transaction_type": "vente",
            "min_price": 500000,
            "max_price": 2500000,
            "has_parking": True,
            "center_lat": 33.58,
            "center_lon": -7.63,
            "radius_km": 5,
            "polygon": [
                {"lat": 33.57, "lon": -7.65},
                {"lat": 33.60, "lon": -7.65},
                {"lat": 33.60, "lon": -7.61},
            ],
        }
    )
    filters = query["bool"]["filter"]
    assert {"term": {"status": "disponible"}} in filters
    assert {"term": {"city": "Casablanca"}} in filters
    assert {"term": {"transaction_type": "vente"}} in filters
    assert {"term": {"has_parking": True}} in filters
    assert any("geo_distance" in f for f in filters)
    assert any("geo_polygon" in f for f in filters)


def test_sliding_window_rate_limiter_allows_then_blocks_and_recovers():
    limiter = SlidingWindowRateLimiter(window_seconds=60)
    key = ("127.0.0.1", "auth")
    ok1, rem1, _ = limiter.check(key, limit=2, now=100.0)
    ok2, rem2, _ = limiter.check(key, limit=2, now=110.0)
    ok3, rem3, retry_after = limiter.check(key, limit=2, now=120.0)
    ok4, rem4, _ = limiter.check(key, limit=2, now=161.0)
    ok5, rem5, _ = limiter.check(key, limit=2, now=222.0)
    assert ok1 is True and rem1 == 1
    assert ok2 is True and rem2 == 0
    assert ok3 is False and rem3 == 0 and retry_after >= 40
    assert ok4 is True and rem4 == 0
    assert ok5 is True and rem5 == 1


def test_security_headers_rate_limit_middleware_and_validation_handler():
    rate_limiter.reset()

    class _Item(BaseModel):
        price: int

    mini_app = FastAPI()
    mini_app.add_middleware(RateLimitMiddleware, enabled=True, general_limit=3, auth_limit=2)
    mini_app.add_middleware(SecurityHeadersMiddleware)
    mini_app.add_exception_handler(RequestValidationError, validation_exception_handler)

    @mini_app.post("/api/test")
    def _echo(item: _Item):
        return {"price": item.price}

    client = TestClient(mini_app)

    # 1) Security headers + structured 422 JSON
    bad = client.post("/api/test", json={"price": "not-an-int"})
    assert bad.status_code == 422
    assert bad.json()["error"] == "validation_error"
    assert bad.headers["X-Content-Type-Options"] == "nosniff"
    assert bad.headers["X-Frame-Options"] == "DENY"
    assert "geolocation=(self)" in bad.headers["Permissions-Policy"]
    assert bad.headers["Cache-Control"] == "no-store"

    # 2) Valid calls until 429 triggered on 4th call (general_limit=3)
    assert client.post("/api/test", json={"price": 100}).status_code == 200
    assert client.post("/api/test", json={"price": 200}).status_code == 200
    blocked = client.post("/api/test", json={"price": 300})
    assert blocked.status_code == 429
    assert blocked.json()["error"] == "rate_limit_exceeded"
    assert int(blocked.headers["Retry-After"]) >= 1
    rate_limiter.reset()
