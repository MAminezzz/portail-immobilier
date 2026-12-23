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
    r = httpx.post(f"{API_URL}/api/auth/login", json={"email": email, "password": password}, timeout=30)
    assert r.status_code == 200, r.text
    return r.json()["access_token"]


def test_health_and_30k_seed_consistency():
    r = httpx.get(f"{API_URL}/api/health", timeout=30)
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
        timeout=30,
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
        timeout=30,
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
        timeout=30,
    )
    assert r_poly.status_code == 200
    assert r_poly.json()["total"] > 0

    # Exact viewport pins (e.g. Sidi Maârouf bounding box)
    r_pins = httpx.post(
        f"{API_URL}/api/properties/map-pins",
        json={"north": 33.56, "south": 33.51, "east": -7.60, "west": -7.68, "limit": 1500},
        timeout=30,
    )
    assert r_pins.status_code == 200
    pins_body = r_pins.json()
    assert pins_body["count"] > 100
    assert all("location" in item and "lat" in item["location"] for item in pins_body["items"])

    # Separated vente vs location price/m2
    r_analytics = httpx.get(f"{API_URL}/api/analytics/price-per-m2", timeout=30)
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
        timeout=30,
    ).json()
    prop_id = search_res["items"][0]["id"]

    # Book a visit at a unique future date
    start = (datetime.now(timezone.utc) + timedelta(days=25)).replace(hour=14, minute=0, second=0, microsecond=0)
    end = start + timedelta(hours=1)
    v1 = httpx.post(
        f"{API_URL}/api/visits",
        headers={"Authorization": f"Bearer {client_token}"},
        json={"property_id": prop_id, "scheduled_start": start.isoformat(), "scheduled_end": end.isoformat()},
        timeout=30,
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
        timeout=30,
    )
    assert v2.status_code == 409

    # Confirm visit (as admin/agent) -> client immediately sees confirmed status on property endpoint
    admin_token = _login("admin@atlasimmo.ma", "AtlasAdmin2026!")
    conf = httpx.patch(
        f"{API_URL}/api/visits/{visit_id}/status",
        headers={"Authorization": f"Bearer {admin_token}"},
        json={"status": "confirmee"},
        timeout=30,
    )
    assert conf.status_code == 200
    assert conf.json()["status"] == "confirmee"

    prop_visits = httpx.get(
        f"{API_URL}/api/visits/property/{prop_id}",
        headers={"Authorization": f"Bearer {client_token}"},
        timeout=30,
    ).json()
    assert any(mv["id"] == visit_id and mv["status"] == "confirmee" for mv in prop_visits["my_visits"])

    # Cleanup visit
    httpx.patch(
        f"{API_URL}/api/visits/{visit_id}/status",
        headers={"Authorization": f"Bearer {client_token}"},
        json={"status": "annulee"},
        timeout=30,
    )

    # Test Percolator alert + Mailpit email when agent publishes matching property
    nbs = httpx.get(f"{API_URL}/api/reference/neighborhoods?city=Casablanca", timeout=30).json()["items"]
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
        timeout=30,
    )
    assert created.status_code == 201, created.text
    new_prop_id = created.json()["id"]

    # Wait up to 20s for sync_worker to process outbox + trigger percolator + send email
    matching_alert = None
    for _ in range(20):
        alerts = httpx.get(
            f"{API_URL}/api/alerts",
            headers={"Authorization": f"Bearer {client_token}"},
            timeout=30,
        ).json()["items"]
        candidate = next((a for a in alerts if a["property_id"] == new_prop_id), None)
        if candidate is not None and candidate.get("email_sent_at") is not None:
            matching_alert = candidate
            break
        time.sleep(1)

    assert matching_alert is not None, "Expected percolator alert with email_sent_at in client alerts!"

    # Verify email delivery (via Mailpit when using local Mailpit, or via Alert.email_sent_at when using external SMTP like Gmail)
    assert matching_alert["email_sent_at"] is not None
    if os.getenv("SMTP_HOST", "mailpit") == "mailpit":
        mp = httpx.get(f"{MAILPIT_URL}/api/v1/messages", timeout=30).json()
        assert mp.get("total", 0) >= 1

    # Delete test property and wait for worker outbox DELETE sync
    d = httpx.delete(
        f"{API_URL}/api/properties/{new_prop_id}",
        headers={"Authorization": f"Bearer {agent_token}"},
        timeout=30,
    )
    assert d.status_code == 200
    time.sleep(2.5)


def test_percolator_match_vs_non_match_and_deduplication():
    client_token = _login("client@atlasimmo.ma", "AtlasClient2026!")
    agent_token = _login("agent.casa@atlasimmo.ma", "AtlasAgent2026!")

    nbs = httpx.get(f"{API_URL}/api/reference/neighborhoods", timeout=30).json()["items"]
    anfa = next(n for n in nbs if n["name"] == "Anfa" and n["city"] == "Casablanca")
    gueliz = next(n for n in nbs if n["name"] == "Guéliz" and n["city"] == "Marrakech")

    # 1. Create a specific saved search using radius + pool + max price around Anfa
    ss_resp = httpx.post(
        f"{API_URL}/api/saved-searches",
        headers={"Authorization": f"Bearer {client_token}"},
        json={
            "name": "Test Percolator Villa Anfa Piscine",
            "criteria": {
                "city": "Casablanca",
                "transaction_type": "vente",
                "property_type": "villa",
                "has_pool": True,
                "max_price": 8000000,
                "center_lat": anfa["center_lat"],
                "center_lon": anfa["center_lon"],
                "radius_km": 4,
            },
            "email_alerts": True,
        },
        timeout=30,
    )
    assert ss_resp.status_code == 201, ss_resp.text
    ss_id = ss_resp.json()["id"]

    # 2. Publish a MATCHING villa in Anfa
    p_match = httpx.post(
        f"{API_URL}/api/properties",
        headers={"Authorization": f"Bearer {agent_token}"},
        json={
            "title": "Villa Percolator Match Anfa Piscine",
            "description": "Magnifique villa contemporaine avec piscine à Anfa correspondant exactement à l'alerte.",
            "transaction_type": "vente",
            "property_type": "villa",
            "price_mad": 6500000,
            "surface_m2": 320,
            "rooms": 7,
            "bedrooms": 4,
            "bathrooms": 4,
            "city": "Casablanca",
            "neighborhood_id": anfa["id"],
            "address": "8 Rue Anfa Prestige",
            "latitude": anfa["center_lat"],
            "longitude": anfa["center_lon"],
            "has_pool": True,
        },
        timeout=30,
    )
    assert p_match.status_code == 201, p_match.text
    match_id = p_match.json()["id"]

    # 3. Publish a NON-MATCHING apartment in Marrakech (wrong city, wrong type, no pool)
    p_nomatch = httpx.post(
        f"{API_URL}/api/properties",
        headers={"Authorization": f"Bearer {agent_token}"},
        json={
            "title": "Studio Percolator Non-Match Guéliz",
            "description": "Studio urbain à Marrakech ne devant pas déclencher l'alerte villa Casablanca.",
            "transaction_type": "location",
            "property_type": "studio",
            "price_mad": 4500,
            "surface_m2": 40,
            "rooms": 1,
            "bedrooms": 1,
            "bathrooms": 1,
            "city": "Marrakech",
            "neighborhood_id": gueliz["id"],
            "address": "10 Avenue Mohammed V, Guéliz",
            "latitude": gueliz["center_lat"],
            "longitude": gueliz["center_lon"],
            "has_pool": False,
        },
        timeout=30,
    )
    assert p_nomatch.status_code == 201, p_nomatch.text
    nomatch_id = p_nomatch.json()["id"]

    try:
        matched_alerts = []
        for _ in range(12):
            alerts = httpx.get(
                f"{API_URL}/api/alerts",
                headers={"Authorization": f"Bearer {client_token}"},
                timeout=30,
            ).json()["items"]
            matched_alerts = [a for a in alerts if a["saved_search_id"] == ss_id]
            if any(a["property_id"] == match_id for a in matched_alerts):
                break
            time.sleep(1)

        assert len([a for a in matched_alerts if a["property_id"] == match_id]) == 1
        assert not any(a["property_id"] == nomatch_id for a in matched_alerts)

        # Updating the matching property must NOT create a duplicate alert (UNIQUE saved_search_id, property_id)
        upd = httpx.put(
            f"{API_URL}/api/properties/{match_id}",
            headers={"Authorization": f"Bearer {agent_token}"},
            json={"price_mad": 6450000},
            timeout=30,
        )
        assert upd.status_code == 200
        time.sleep(2.5)
        alerts_after = httpx.get(
            f"{API_URL}/api/alerts",
            headers={"Authorization": f"Bearer {client_token}"},
            timeout=30,
        ).json()["items"]
        assert len([a for a in alerts_after if a["saved_search_id"] == ss_id and a["property_id"] == match_id]) == 1
    finally:
        httpx.delete(f"{API_URL}/api/saved-searches/{ss_id}", headers={"Authorization": f"Bearer {client_token}"}, timeout=30)
        httpx.delete(f"{API_URL}/api/properties/{match_id}", headers={"Authorization": f"Bearer {agent_token}"}, timeout=30)
        httpx.delete(f"{API_URL}/api/properties/{nomatch_id}", headers={"Authorization": f"Bearer {agent_token}"}, timeout=30)
        for _ in range(15):
            r_chk = httpx.get(f"{API_URL}/api/properties/{match_id}", timeout=10)
            s_chk = httpx.post(f"{API_URL}/api/properties/search", json={"q": "Percolator Match Anfa"}, timeout=15).json()
            if r_chk.status_code == 404 and not any(it["id"] in (match_id, nomatch_id) for it in s_chk.get("items", [])):
                break
            time.sleep(1)


def test_rbac_roles_and_agent_admin_workflows():
    client_token = _login("client@atlasimmo.ma", "AtlasClient2026!")
    agent_token = _login("agent.casa@atlasimmo.ma", "AtlasAgent2026!")
    admin_token = _login("admin@atlasimmo.ma", "AtlasAdmin2026!")

    # 1. Visitor (unauthenticated) must receive 401 on protected routes
    assert httpx.get(f"{API_URL}/api/alerts", timeout=30).status_code == 401
    assert httpx.post(f"{API_URL}/api/saved-searches", json={"name": "x", "criteria": {}}, timeout=30).status_code == 401
    assert httpx.post(f"{API_URL}/api/reference/owners", json={"full_name": "X", "email": "x@x.ma", "phone": "06000000", "city": "Rabat"}, timeout=30).status_code == 401

    # 2. Client must receive 403 on Agent & Admin endpoints
    assert httpx.post(f"{API_URL}/api/reference/owners", headers={"Authorization": f"Bearer {client_token}"}, json={"full_name": "X", "email": "x@x.ma", "phone": "06000000", "city": "Rabat"}, timeout=30).status_code == 403
    assert httpx.post(f"{API_URL}/api/reference/agencies", headers={"Authorization": f"Bearer {client_token}"}, json={"name": "A", "city": "Rabat", "address": "Rue 1", "phone": "05370000", "email": "a@a.ma"}, timeout=30).status_code == 403

    # 3. Agent cannot access Admin-only agency/agent creation (403)
    assert httpx.post(f"{API_URL}/api/reference/agencies", headers={"Authorization": f"Bearer {agent_token}"}, json={"name": "A", "city": "Rabat", "address": "Rue 1", "phone": "05370000", "email": "a@a.ma"}, timeout=30).status_code == 403

    # 4. Agent Owner CRUD + Property Create/Edit/Archive + Transaction removing property from Search
    owner_r = httpx.post(
        f"{API_URL}/api/reference/owners",
        headers={"Authorization": f"Bearer {agent_token}"},
        json={"full_name": "Propriétaire RBAC Test", "email": "prop.rbac@atlasimmo.ma", "phone": "+212611223344", "owner_type": "particulier", "city": "Casablanca"},
        timeout=30,
    )
    assert owner_r.status_code == 201, owner_r.text
    owner_id = owner_r.json()["id"]

    nbs = httpx.get(f"{API_URL}/api/reference/neighborhoods?city=Casablanca", timeout=30).json()["items"]
    anfa = next(n for n in nbs if n["name"] == "Anfa")

    unique_title = "Appartement RBAC UniqueTest7788"
    prop_r = httpx.post(
        f"{API_URL}/api/properties",
        headers={"Authorization": f"Bearer {agent_token}"},
        json={
            "title": unique_title,
            "description": "Annonce créée pour test RBAC archivage et finalisation de transaction.",
            "transaction_type": "vente",
            "property_type": "appartement",
            "price_mad": 2100000,
            "surface_m2": 105,
            "rooms": 4,
            "bedrooms": 2,
            "bathrooms": 2,
            "city": "Casablanca",
            "neighborhood_id": anfa["id"],
            "address": "22 Boulevard Anfa",
            "latitude": anfa["center_lat"],
            "longitude": anfa["center_lon"],
            "images": ["/images/hero-villa-anfa.jpg", "/images/gal-salon-luxe.jpg"],
            "owner_id": owner_id,
        },
        timeout=30,
    )
    assert prop_r.status_code == 201, prop_r.text
    prop_id = prop_r.json()["id"]

    # Wait for worker to index into ES
    found = False
    for _ in range(8):
        s_res = httpx.post(f"{API_URL}/api/properties/search", json={"q": "UniqueTest7788"}, timeout=30).json()
        if any(it["id"] == prop_id for it in s_res["items"]):
            found = True
            break
        time.sleep(1)
    assert found, "Newly created property should appear in Elasticsearch search"

    # Archive property -> disappears from search
    arch = httpx.put(
        f"{API_URL}/api/properties/{prop_id}",
        headers={"Authorization": f"Bearer {agent_token}"},
        json={"status": "archive"},
        timeout=30,
    )
    assert arch.status_code == 200
    archived_gone = False
    for _ in range(10):
        s_arch = httpx.post(f"{API_URL}/api/properties/search", json={"q": "UniqueTest7788"}, timeout=30).json()
        if not any(it["id"] == prop_id for it in s_arch["items"]):
            archived_gone = True
            break
        time.sleep(0.8)
    assert archived_gone, "Archived property must disappear from search"

    # Republish then record & finalize a sale -> disappears again from search
    httpx.put(f"{API_URL}/api/properties/{prop_id}", headers={"Authorization": f"Bearer {agent_token}"}, json={"status": "disponible"}, timeout=30)
    time.sleep(2.0)
    clients = httpx.get(f"{API_URL}/api/reference/clients", headers={"Authorization": f"Bearer {agent_token}"}, timeout=30).json()
    client_id = clients[0]["id"]
    tx_r = httpx.post(
        f"{API_URL}/api/transactions",
        headers={"Authorization": f"Bearer {agent_token}"},
        json={"property_id": prop_id, "client_id": client_id, "transaction_type": "vente", "amount_mad": 2100000, "commission_mad": 52500},
        timeout=30,
    )
    assert tx_r.status_code == 201, tx_r.text
    tx_id = tx_r.json()["id"]
    fin_r = httpx.patch(
        f"{API_URL}/api/transactions/{tx_id}/status",
        headers={"Authorization": f"Bearer {agent_token}"},
        json={"status": "finalisee"},
        timeout=30,
    )
    assert fin_r.status_code == 200
    assert fin_r.json()["property_status"] == "vendu"
    sold_gone = False
    for _ in range(10):
        s_sold = httpx.post(f"{API_URL}/api/properties/search", json={"q": "UniqueTest7788"}, timeout=30).json()
        if not any(it["id"] == prop_id for it in s_sold["items"]):
            sold_gone = True
            break
        time.sleep(0.8)
    assert sold_gone, "Sold property must disappear from search"

    # 5. Admin creates & deletes an Agency and Agent
    ag_r = httpx.post(
        f"{API_URL}/api/reference/agencies",
        headers={"Authorization": f"Bearer {admin_token}"},
        json={"name": "Agence RBAC Admin", "city": "Rabat", "address": "10 Avenue Mohammed VI", "phone": "+212537112233", "email": "rbac.agency@atlasimmo.ma"},
        timeout=30,
    )
    assert ag_r.status_code == 201, ag_r.text
    new_agency_id = ag_r.json()["id"]

    agent_r = httpx.post(
        f"{API_URL}/api/reference/agents",
        headers={"Authorization": f"Bearer {admin_token}"},
        json={"full_name": "Agent RBAC Test", "email": "agent.rbac@atlasimmo.ma", "password": "Password123!", "phone": "+212699887766", "agency_id": new_agency_id, "license_number": "LIC-RBAC-999", "specialty": "Villas"},
        timeout=30,
    )
    assert agent_r.status_code == 201, agent_r.text
    new_agent_id = agent_r.json()["id"]

    assert httpx.delete(f"{API_URL}/api/reference/agents/{new_agent_id}", headers={"Authorization": f"Bearer {admin_token}"}, timeout=30).status_code == 200
    assert httpx.delete(f"{API_URL}/api/reference/agencies/{new_agency_id}", headers={"Authorization": f"Bearer {admin_token}"}, timeout=30).status_code == 200

    # Cleanup test property (delete tx first via direct DB or leave clean) and owner if unlinked
    from app.db import SessionLocal
    from app.models import Transaction
    db = SessionLocal()
    try:
        tx_obj = db.query(Transaction).filter(Transaction.id == tx_id).first()
        if tx_obj:
            db.delete(tx_obj)
            db.commit()
    finally:
        db.close()

    assert httpx.delete(f"{API_URL}/api/properties/{prop_id}", headers={"Authorization": f"Bearer {agent_token}"}, timeout=30).status_code == 200
    assert httpx.delete(f"{API_URL}/api/reference/owners/{owner_id}", headers={"Authorization": f"Bearer {agent_token}"}, timeout=30).status_code == 200
    time.sleep(2.0)


def test_assistant_private_access_and_conversation_isolation():
    # 1. Anonymous visitor cannot access assistant endpoints
    assert httpx.get(f"{API_URL}/api/assistant/conversations", timeout=30).status_code == 401
    assert httpx.post(f"{API_URL}/api/assistant/chat", json={"message": "Bonjour"}, timeout=30).status_code == 401

    client_token = _login("client@atlasimmo.ma", "AtlasClient2026!")
    agent_token = _login("agent.casa@atlasimmo.ma", "AtlasAgent2026!")

    # 2. Client creates a private conversation and tests intelligent ChatGPT-like multi-turn responses
    chat_resp = httpx.post(
        f"{API_URL}/api/assistant/chat",
        headers={"Authorization": f"Bearer {client_token}"},
        json={"message": "villa piscine Casablanca"},
        timeout=30,
    )
    assert chat_resp.status_code == 200, chat_resp.text
    chat_data = chat_resp.json()
    conv_id = chat_data["conversation_id"]
    assert len(chat_data.get("properties", [])) >= 1

    # 2b. Follow-up question referring to the 1st property in context + personal account summary + comparison + credit sim
    followup = httpx.post(
        f"{API_URL}/api/assistant/chat",
        headers={"Authorization": f"Bearer {client_token}"},
        json={"message": "détails du 1er", "conversation_id": conv_id},
        timeout=30,
    )
    assert followup.status_code == 200
    assert followup.json().get("intent") == "property_detail_followup"
    assert "Coordonnées GPS" in followup.json()["reply"]

    summary = httpx.post(
        f"{API_URL}/api/assistant/chat",
        headers={"Authorization": f"Bearer {client_token}"},
        json={"message": "résume toutes mes données", "conversation_id": conv_id},
        timeout=30,
    )
    assert summary.status_code == 200
    assert "client@atlasimmo.ma" in summary.json()["reply"]

    cmp_resp = httpx.post(
        f"{API_URL}/api/assistant/chat",
        headers={"Authorization": f"Bearer {client_token}"},
        json={"message": "compare Casablanca et Rabat", "conversation_id": conv_id},
        timeout=30,
    )
    assert cmp_resp.status_code == 200
    assert "Casablanca" in cmp_resp.json()["reply"] and "Rabat" in cmp_resp.json()["reply"]

    sim_resp = httpx.post(
        f"{API_URL}/api/assistant/chat",
        headers={"Authorization": f"Bearer {client_token}"},
        json={"message": "simule un crédit de 2M sur 20 ans", "conversation_id": conv_id},
        timeout=30,
    )
    assert sim_resp.status_code == 200
    assert "Mensualité" in sim_resp.json()["reply"]

    # 3. Client sees their private conversation in GET /conversations
    list_c = httpx.get(
        f"{API_URL}/api/assistant/conversations",
        headers={"Authorization": f"Bearer {client_token}"},
        timeout=30,
    )
    assert list_c.status_code == 200
    assert any(c["id"] == conv_id for c in list_c.json()["items"])

    # 4. Another user (agent) does NOT see client's conversation and gets 403 on read/write/delete
    list_a = httpx.get(
        f"{API_URL}/api/assistant/conversations",
        headers={"Authorization": f"Bearer {agent_token}"},
        timeout=30,
    )
    assert list_a.status_code == 200
    assert not any(c["id"] == conv_id for c in list_a.json()["items"])

    assert (
        httpx.get(
            f"{API_URL}/api/assistant/conversations/{conv_id}",
            headers={"Authorization": f"Bearer {agent_token}"},
            timeout=30,
        ).status_code
        == 403
    )
    assert (
        httpx.post(
            f"{API_URL}/api/assistant/chat",
            headers={"Authorization": f"Bearer {agent_token}"},
            json={"message": "espionnage", "conversation_id": conv_id},
            timeout=30,
        ).status_code
        == 403
    )
    assert (
        httpx.delete(
            f"{API_URL}/api/assistant/conversations/{conv_id}",
            headers={"Authorization": f"Bearer {agent_token}"},
            timeout=30,
        ).status_code
        == 403
    )

    # 5. Owner deletes their own private conversation cleanly
    del_resp = httpx.delete(
        f"{API_URL}/api/assistant/conversations/{conv_id}",
        headers={"Authorization": f"Bearer {client_token}"},
        timeout=30,
    )
    assert del_resp.status_code == 200
    assert del_resp.json()["deleted"] is True

