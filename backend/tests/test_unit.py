from app.auth import hash_password, verify_password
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
