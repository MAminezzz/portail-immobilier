"""
Reproducible seed script generating:
- Moroccan agencies, agents, owners, demo users (client, agent, admin)
- 31 Moroccan neighborhoods with real Shapely/PostGIS polygons across 8 cities
- 30,000 geolocated properties with coherent MAD prices and guaranteed ST_Contains geometry
- Initial visits, transactions, favorites, saved searches (synced to ES percolator)
- Full Elasticsearch bulk indexing sharing identical UUIDs with PostgreSQL
"""
import math
import random
import time
import uuid
from datetime import datetime, timedelta, timezone

from elasticsearch import helpers
from shapely.geometry import Point, Polygon
from sqlalchemy import text

from app.auth import hash_password
from app.config import settings
from app.db import SessionLocal
from app.es_client import ensure_indices, get_es_client
from app.models import (
    Agency,
    Agent,
    Favorite,
    Neighborhood,
    Owner,
    Property,
    SavedSearch,
    Transaction,
    User,
    Visit,
)
from app.services.percolator_service import sync_all_saved_searches_to_percolator

SEED = 20260418
TARGET_PROPERTIES = 30000

NEIGHBORHOOD_SPECS = [
    # Casablanca
    {"city": "Casablanca", "name": "Anfa", "lat": 33.5935, "lon": -7.6565, "r_lat": 0.011, "r_lon": 0.013, "vente_m2": 26000, "loc_m2": 170, "weight": 8},
    {"city": "Casablanca", "name": "Maârif", "lat": 33.5815, "lon": -7.6345, "r_lat": 0.009, "r_lon": 0.010, "vente_m2": 18500, "loc_m2": 125, "weight": 10},
    {"city": "Casablanca", "name": "Gauthier", "lat": 33.5895, "lon": -7.6245, "r_lat": 0.006, "r_lon": 0.007, "vente_m2": 21000, "loc_m2": 145, "weight": 7},
    {"city": "Casablanca", "name": "Aïn Diab", "lat": 33.5955, "lon": -7.6780, "r_lat": 0.010, "r_lon": 0.014, "vente_m2": 25000, "loc_m2": 165, "weight": 6},
    {"city": "Casablanca", "name": "Sidi Maârouf", "lat": 33.5320, "lon": -7.6480, "r_lat": 0.012, "r_lon": 0.014, "vente_m2": 13500, "loc_m2": 95, "weight": 8},
    {"city": "Casablanca", "name": "Hay Hassani", "lat": 33.5560, "lon": -7.6680, "r_lat": 0.013, "r_lon": 0.015, "vente_m2": 11000, "loc_m2": 75, "weight": 8},
    # Rabat
    {"city": "Rabat", "name": "Agdal", "lat": 33.9985, "lon": -6.8495, "r_lat": 0.010, "r_lon": 0.012, "vente_m2": 20500, "loc_m2": 140, "weight": 8},
    {"city": "Rabat", "name": "Hay Riad", "lat": 33.9615, "lon": -6.8725, "r_lat": 0.014, "r_lon": 0.016, "vente_m2": 23000, "loc_m2": 155, "weight": 8},
    {"city": "Rabat", "name": "Souissi", "lat": 33.9720, "lon": -6.8260, "r_lat": 0.013, "r_lon": 0.015, "vente_m2": 26500, "loc_m2": 175, "weight": 5},
    {"city": "Rabat", "name": "Hassan", "lat": 34.0205, "lon": -6.8295, "r_lat": 0.008, "r_lon": 0.010, "vente_m2": 17500, "loc_m2": 120, "weight": 6},
    # Marrakech
    {"city": "Marrakech", "name": "Guéliz", "lat": 31.6355, "lon": -8.0125, "r_lat": 0.010, "r_lon": 0.012, "vente_m2": 17500, "loc_m2": 125, "weight": 8},
    {"city": "Marrakech", "name": "Hivernage", "lat": 31.6225, "lon": -8.0135, "r_lat": 0.008, "r_lon": 0.010, "vente_m2": 24000, "loc_m2": 160, "weight": 6},
    {"city": "Marrakech", "name": "Palmeraie", "lat": 31.6780, "lon": -7.9680, "r_lat": 0.020, "r_lon": 0.025, "vente_m2": 21500, "loc_m2": 145, "weight": 5},
    {"city": "Marrakech", "name": "Médina", "lat": 31.6295, "lon": -7.9860, "r_lat": 0.009, "r_lon": 0.011, "vente_m2": 19500, "loc_m2": 135, "weight": 6},
    {"city": "Marrakech", "name": "Targa", "lat": 31.6495, "lon": -8.0480, "r_lat": 0.014, "r_lon": 0.016, "vente_m2": 12500, "loc_m2": 85, "weight": 6},
    # Tanger
    {"city": "Tanger", "name": "Malabata", "lat": 35.7810, "lon": -5.7740, "r_lat": 0.011, "r_lon": 0.014, "vente_m2": 19500, "loc_m2": 130, "weight": 7},
    {"city": "Tanger", "name": "Centre Ville", "lat": 35.7760, "lon": -5.8065, "r_lat": 0.008, "r_lon": 0.010, "vente_m2": 16000, "loc_m2": 110, "weight": 7},
    {"city": "Tanger", "name": "Iberia", "lat": 35.7775, "lon": -5.8195, "r_lat": 0.007, "r_lon": 0.009, "vente_m2": 18000, "loc_m2": 120, "weight": 5},
    {"city": "Tanger", "name": "Mesnana", "lat": 35.7470, "lon": -5.8390, "r_lat": 0.013, "r_lon": 0.016, "vente_m2": 10500, "loc_m2": 70, "weight": 6},
    # Agadir
    {"city": "Agadir", "name": "Founty", "lat": 30.4025, "lon": -9.5915, "r_lat": 0.010, "r_lon": 0.012, "vente_m2": 17000, "loc_m2": 115, "weight": 6},
    {"city": "Agadir", "name": "Talborjt", "lat": 30.4250, "lon": -9.5980, "r_lat": 0.009, "r_lon": 0.011, "vente_m2": 12500, "loc_m2": 85, "weight": 5},
    {"city": "Agadir", "name": "Hay Mohammadi", "lat": 30.4220, "lon": -9.5580, "r_lat": 0.012, "r_lon": 0.015, "vente_m2": 11500, "loc_m2": 78, "weight": 6},
    {"city": "Agadir", "name": "Sonaba", "lat": 30.3950, "lon": -9.5850, "r_lat": 0.008, "r_lon": 0.010, "vente_m2": 18000, "loc_m2": 125, "weight": 5},
    # Fès
    {"city": "Fès", "name": "Ville Nouvelle", "lat": 34.0355, "lon": -4.9995, "r_lat": 0.011, "r_lon": 0.013, "vente_m2": 11500, "loc_m2": 75, "weight": 6},
    {"city": "Fès", "name": "Route d'Immouzzer", "lat": 33.9980, "lon": -5.0020, "r_lat": 0.014, "r_lon": 0.016, "vente_m2": 10500, "loc_m2": 68, "weight": 5},
    {"city": "Fès", "name": "Fès El Bali", "lat": 34.0645, "lon": -4.9740, "r_lat": 0.009, "r_lon": 0.012, "vente_m2": 13500, "loc_m2": 90, "weight": 5},
    {"city": "Fès", "name": "Narjiss", "lat": 34.0120, "lon": -4.9850, "r_lat": 0.012, "r_lon": 0.014, "vente_m2": 9200, "loc_m2": 60, "weight": 5},
    # Meknès
    {"city": "Meknès", "name": "Hamria", "lat": 33.8935, "lon": -5.5470, "r_lat": 0.011, "r_lon": 0.013, "vente_m2": 9800, "loc_m2": 62, "weight": 5},
    {"city": "Meknès", "name": "Marjane", "lat": 33.8680, "lon": -5.5680, "r_lat": 0.013, "r_lon": 0.015, "vente_m2": 8800, "loc_m2": 55, "weight": 5},
    # Tétouan
    {"city": "Tétouan", "name": "Martil", "lat": 35.6165, "lon": -5.2755, "r_lat": 0.011, "r_lon": 0.013, "vente_m2": 11500, "loc_m2": 75, "weight": 5},
    {"city": "Tétouan", "name": "Wilaya", "lat": 35.5730, "lon": -5.3680, "r_lat": 0.010, "r_lon": 0.012, "vente_m2": 10800, "loc_m2": 68, "weight": 4},
]

PROPERTY_IMAGES = {
    "appartement": [
        "/images/hero-salon-rabat.jpg",
        "/images/col-appart-meuble.jpg",
        "/images/gal-salon-luxe.jpg",
        "/images/gal-cuisine-design.jpg",
        "/images/gal-loft-lumineux.jpg",
        "/images/gal-suite-parentale.jpg",
        "https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=1200&q=80",
        "https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=1200&q=80",
        "https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?auto=format&fit=crop&w=1200&q=80",
    ],
    "villa": [
        "/images/hero-villa-anfa.jpg",
        "/images/hero-villa-tanger.jpg",
        "/images/col-villa-piscine.jpg",
        "/images/gal-villa-facade.jpg",
        "/images/gal-terrasse-piscine.jpg",
        "https://images.unsplash.com/photo-1613490493576-7fde63acd811?auto=format&fit=crop&w=1200&q=80",
        "https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1200&q=80",
        "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80",
    ],
    "riad": [
        "/images/hero-riad-marrakech.jpg",
        "/images/col-riad-patio.jpg",
        "/images/gal-chambre-riad.jpg",
        "/images/gal-terrasse-piscine.jpg",
        "https://images.unsplash.com/photo-1590073242678-70ee3fc28e8e?auto=format&fit=crop&w=1200&q=80",
        "https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=1200&q=80",
        "https://images.unsplash.com/photo-1540518614846-7eded433c457?auto=format&fit=crop&w=1200&q=80",
    ],
    "duplex": [
        "/images/col-duplex-design.jpg",
        "/images/gal-loft-lumineux.jpg",
        "/images/gal-salon-luxe.jpg",
        "/images/gal-suite-parentale.jpg",
        "/images/gal-cuisine-design.jpg",
        "https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1200&q=80",
        "https://images.unsplash.com/photo-1600566753376-12c8ab7fb75b?auto=format&fit=crop&w=1200&q=80",
        "https://images.unsplash.com/photo-1600585154526-990dced4db0d?auto=format&fit=crop&w=1200&q=80",
    ],
    "studio": [
        "/images/gal-studio-cosy.jpg",
        "/images/col-appart-meuble.jpg",
        "/images/gal-cuisine-design.jpg",
        "https://images.unsplash.com/photo-1554995207-c18c203602cb?auto=format&fit=crop&w=1200&q=80",
        "https://images.unsplash.com/photo-1536376072261-38c75010e6c9?auto=format&fit=crop&w=1200&q=80",
    ],
    "bureau": [
        "/images/gal-loft-lumineux.jpg",
        "/images/gal-salon-luxe.jpg",
        "https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=1200&q=80",
        "https://images.unsplash.com/photo-1497366811353-6870744d04b2?auto=format&fit=crop&w=1200&q=80",
    ],
    "terrain": [
        "/images/gal-terrasse-piscine.jpg",
        "/images/gal-villa-facade.jpg",
        "https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=1200&q=80",
        "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=1200&q=80",
    ],
}


def pick_property_images(prop_type: str, seed_idx: int) -> list[str]:
    pool = PROPERTY_IMAGES.get(prop_type) or PROPERTY_IMAGES["appartement"]
    n = len(pool)
    start = seed_idx % n
    return [pool[(start + i) % n] for i in range(min(3, n))]

STREET_PREFIXES = [
    "Boulevard Mohammed V",
    "Avenue Hassan II",
    "Boulevard d'Anfa",
    "Avenue des FAR",
    "Rue de la Liberté",
    "Avenue Mohammed VI",
    "Boulevard Zerktouni",
    "Rue Oued Ziz",
    "Avenue Al Massira",
    "Boulevard Abdelkrim Al Khattabi",
]

ADJECTIVES = [
    "lumineux",
    "haut standing",
    "rénové avec goût",
    "contemporain",
    "spacieux",
    "d'exception",
    "avec vue dégagée",
    "calme et ensoleillé",
    "prestige",
    "moderne",
]

FEATURES_TEXT = [
    "cuisine équipée et finitions en marbre",
    "grande terrasse exposée sud",
    "séjour double avec baies vitrées",
    "résidence sécurisée 24h/24 avec concierge",
    "proche du tramway, écoles et commerces",
    "climatisation centralisée et double vitrage",
    "architecture marocaine raffinée et patio arboré",
    "espace de stationnement titré en sous-sol",
]


def make_neighborhood_polygon(rng: random.Random, lat: float, lon: float, r_lat: float, r_lon: float) -> Polygon:
    pts = []
    n_vertices = 8
    for i in range(n_vertices):
        angle = (2 * math.pi * i) / n_vertices
        jitter = rng.uniform(0.78, 1.12)
        p_lon = lon + math.cos(angle) * r_lon * jitter
        p_lat = lat + math.sin(angle) * r_lat * jitter
        pts.append((round(p_lon, 6), round(p_lat, 6)))
    pts.append(pts[0])
    return Polygon(pts)


def random_point_in_polygon(rng: random.Random, poly: Polygon) -> tuple[float, float]:
    inner = poly.buffer(-1e-5)
    target = inner if not inner.is_empty else poly
    minx, miny, maxx, maxy = target.bounds
    for _ in range(100):
        rx = round(rng.uniform(minx, maxx), 6)
        ry = round(rng.uniform(miny, maxy), 6)
        if poly.contains(Point(rx, ry)):
            return ry, rx
    c = poly.representative_point()
    return round(c.y, 6), round(c.x, 6)


def seed_all(target_count: int = TARGET_PROPERTIES, force: bool = False) -> None:
    t0 = time.perf_counter()
    rng = random.Random(SEED)
    db = SessionLocal()

    existing_count = db.execute(text("SELECT COUNT(*) FROM properties")).scalar() or 0
    if existing_count >= target_count and not force:
        print(f"Database already contains {existing_count} properties. Skipping seed.")
        db.close()
        return

    es = get_es_client()
    for attempt in range(30):
        try:
            if es.ping():
                break
        except Exception:
            pass
        if attempt == 0:
            print("Waiting for Elasticsearch to be ready...")
        time.sleep(2)
    else:
        db.close()
        raise RuntimeError("Elasticsearch did not become ready within 60s.")

    print("Cleaning partial data before fresh deterministic seed...")
    db.execute(
        text(
            "TRUNCATE TABLE sync_dead_letters, outbox_events, alerts, saved_searches, favorites, transactions, visits, properties, neighborhoods, owners, agents, agencies, users RESTART IDENTITY CASCADE"
        )
    )
    db.commit()

    # 1. Agencies
    agencies_data = [
        ("AtlasImmo Casablanca Prestige", "Casablanca", "142 Boulevard d'Anfa, Casablanca", "+212 522 39 10 00", "casa@atlasimmo.ma"),
        ("AtlasImmo Rabat Capitale", "Rabat", "45 Avenue Fal Ould Oumeir, Agdal, Rabat", "+212 537 68 22 00", "rabat@atlasimmo.ma"),
        ("AtlasImmo Marrakech Riads", "Marrakech", "18 Avenue Mohammed VI, Guéliz, Marrakech", "+212 524 44 15 00", "marrakech@atlasimmo.ma"),
        ("AtlasImmo Tanger Détroit", "Tanger", "29 Boulevard Pasteur, Tanger", "+212 539 94 31 00", "tanger@atlasimmo.ma"),
        ("AtlasImmo Agadir Baie", "Agadir", "10 Boulevard du 20 Août, Founty, Agadir", "+212 528 84 19 00", "agadir@atlasimmo.ma"),
        ("AtlasImmo Fès Patrimoine", "Fès", "8 Avenue Hassan II, Ville Nouvelle, Fès", "+212 535 62 45 00", "fes@atlasimmo.ma"),
    ]
    agencies_by_city: dict[str, Agency] = {}
    agencies: list[Agency] = []
    for name, city, addr, phone, email in agencies_data:
        ag = Agency(id=uuid.UUID(int=rng.getrandbits(128)), name=name, city=city, address=addr, phone=phone, email=email)
        db.add(ag)
        agencies.append(ag)
        agencies_by_city[city] = ag
    agencies_by_city["Meknès"] = agencies_by_city["Fès"]
    agencies_by_city["Tétouan"] = agencies_by_city["Tanger"]

    # 2. Demo Users (Admin, Agents, Clients)
    admin_pwd = hash_password("AtlasAdmin2026!")
    agent_pwd = hash_password("AtlasAgent2026!")
    client_pwd = hash_password("AtlasClient2026!")

    admin_user = User(
        id=uuid.UUID(int=rng.getrandbits(128)),
        email="admin@atlasimmo.ma",
        password_hash=admin_pwd,
        full_name="Karim Benjelloun (Admin)",
        phone="+212 661 00 00 01",
        role="admin",
    )
    db.add(admin_user)

    demo_client = User(
        id=uuid.UUID(int=rng.getrandbits(128)),
        email="client@atlasimmo.ma",
        password_hash=client_pwd,
        full_name="Salma El Amrani",
        phone="+212 661 11 22 33",
        role="client",
    )
    db.add(demo_client)

    client_users = [demo_client]
    client_names = [
        "Youssef Berrada", "Nadia Tazi", "Omar Chraïbi", "Kenza Idrissi",
        "Mehdi Filali", "Hajar Bennani", "Tariq Alaoui", "Zineb Lazrak",
        "Adil Kettani", "Imane Skalli", "Rachid Ouazzani", "Soukaina Benali",
    ]
    for idx, cname in enumerate(client_names, start=1):
        cu = User(
            id=uuid.UUID(int=rng.getrandbits(128)),
            email=f"client{idx}@atlasimmo.ma",
            password_hash=client_pwd,
            full_name=cname,
            phone=f"+212 662 {10+idx:02d} {20+idx:02d} {30+idx:02d}",
            role="client",
        )
        db.add(cu)
        client_users.append(cu)

    agent_specs = [
        ("agent.casa@atlasimmo.ma", "Amine Mansouri", "Casablanca", "LIC-MA-1001", "Luxe & Résidentiel"),
        ("agent.rabat@atlasimmo.ma", "Mouad Benali", "Rabat", "LIC-MA-1002", "Villas & Quartiers Diplomatiques"),
        ("agent.marrakech@atlasimmo.ma", "Laila Naciri", "Marrakech", "LIC-MA-1003", "Riads & Domaines"),
        ("agent.tanger@atlasimmo.ma", "Hamza El Fassi", "Tanger", "LIC-MA-1004", "Front de Mer & Neuf"),
        ("agent.agadir@atlasimmo.ma", "Sanaa Oukili", "Agadir", "LIC-MA-1005", "Balnéaire & Investissement"),
        ("agent.fes@atlasimmo.ma", "Driss Tahiri", "Fès", "LIC-MA-1006", "Patrimoine & Résidentiel"),
        ("agent2.casa@atlasimmo.ma", "Yasmine Zemmouri", "Casablanca", "LIC-MA-1007", "Appartements & Bureaux"),
        ("agent2.rabat@atlasimmo.ma", "Othmane Sefrioui", "Rabat", "LIC-MA-1008", "Locations Cadres"),
    ]
    agents_by_city: dict[str, list[Agent]] = {}
    all_agents: list[Agent] = []
    for idx, (email, full_name, city, lic, spec) in enumerate(agent_specs):
        u = User(
            id=uuid.UUID(int=rng.getrandbits(128)),
            email=email,
            password_hash=agent_pwd,
            full_name=full_name,
            phone=f"+212 660 {40+idx:02d} 55 {10+idx:02d}",
            role="agent",
        )
        db.add(u)
        ag = Agent(
            id=uuid.UUID(int=rng.getrandbits(128)),
            user_id=u.id,
            agency_id=agencies_by_city[city].id,
            license_number=lic,
            specialty=spec,
        )
        db.add(ag)
        all_agents.append(ag)
        agents_by_city.setdefault(city, []).append(ag)

    # 3. Owners
    owner_first = ["Hassan", "Fatima", "Abdellah", "Khadija", "Mohammed", "Amina", "Mustapha", "Nawal", "Samir", "Latifa"]
    owner_last = ["Bennani", "Tazi", "Alami", "Chraïbi", "Kettani", "Berrada", "Fassi", "El Idrissi", "Benmoussa", "Lahlou"]
    cities_list = ["Casablanca", "Rabat", "Marrakech", "Tanger", "Agadir", "Fès", "Meknès", "Tétouan"]
    owners: list[Owner] = []
    for i in range(60):
        otype = "promoteur" if i % 6 == 0 else ("entreprise" if i % 9 == 0 else "particulier")
        fname = f"{rng.choice(owner_first)} {rng.choice(owner_last)}"
        if otype == "promoteur":
            fname = f"Promoteur Atlas Build #{i+1}"
        elif otype == "entreprise":
            fname = f"SCI Maghreb Immo #{i+1}"
        ow = Owner(
            id=uuid.UUID(int=rng.getrandbits(128)),
            full_name=fname,
            email=f"proprietaire{i+1}@atlasimmo.ma",
            phone=f"+212 663 {10+i:02d} 44 12",
            owner_type=otype,
            city=cities_list[i % len(cities_list)],
        )
        db.add(ow)
        owners.append(ow)

    # 4. Neighborhoods with Shapely Polygons
    nb_records = []
    for spec in NEIGHBORHOOD_SPECS:
        poly = make_neighborhood_polygon(rng, spec["lat"], spec["lon"], spec["r_lat"], spec["r_lon"])
        nb_id = uuid.UUID(int=rng.getrandbits(128))
        nb = Neighborhood(
            id=nb_id,
            city=spec["city"],
            name=spec["name"],
            boundary=f"SRID=4326;{poly.wkt}",
            center_lat=spec["lat"],
            center_lon=spec["lon"],
        )
        db.add(nb)
        nb_records.append((nb, poly, spec))

    db.commit()
    print(f"Seeded {len(agencies)} agencies, {len(all_agents)} agents, {len(owners)} owners, {len(nb_records)} neighborhoods.")

    # 5. Generate 30,000 Properties in bulk batches
    nb_weights = [item[2]["weight"] for item in nb_records]
    prop_types = ["appartement", "villa", "riad", "duplex", "studio", "bureau", "terrain"]
    prop_type_weights = [48, 15, 6, 10, 9, 7, 5]

    now = datetime.now(timezone.utc)
    sample_available_props: list[dict] = []

    es = get_es_client()
    for idx_name in (settings.es_index_properties, settings.es_index_percolator):
        if es.indices.exists(index=idx_name):
            es.indices.delete(index=idx_name)
    ensure_indices(es)

    # Pre-lookup agent & agency names for ES payload
    agent_name_map = {}
    for ag in all_agents:
        u = db.get(User, ag.user_id)
        agent_name_map[ag.id] = u.full_name if u else "Agent AtlasImmo"
    agency_name_map = {a.id: a.name for a in agencies}

    batch_size = 2000
    pg_rows: list[dict] = []
    es_actions: list[dict] = []

    insert_sql = text(
        """
        INSERT INTO properties (
            id, reference_code, title, description, transaction_type, property_type, status,
            price_mad, surface_m2, rooms, bedrooms, bathrooms, floor,
            has_elevator, has_parking, has_garden, has_pool,
            city, neighborhood_id, neighborhood, address,
            latitude, longitude, location, images,
            agency_id, agent_id, owner_id, published_at, created_at, updated_at
        ) VALUES (
            :id, :reference_code, :title, :description, :transaction_type, :property_type, :status,
            :price_mad, :surface_m2, :rooms, :bedrooms, :bathrooms, :floor,
            :has_elevator, :has_parking, :has_garden, :has_pool,
            :city, :neighborhood_id, :neighborhood, :address,
            :latitude, :longitude, ST_SetSRID(ST_MakePoint(:longitude, :latitude), 4326), CAST(:images AS jsonb),
            :agency_id, :agent_id, :owner_id, :published_at, :created_at, :updated_at
        )
        """
    )

    import json

    for idx in range(1, target_count + 1):
        nb, poly, spec = rng.choices(nb_records, weights=nb_weights, k=1)[0]
        tx_type = "vente" if rng.random() < 0.64 else "location"

        # Riads mostly in Medina / Fes El Bali
        if nb.name in ("Médina", "Fès El Bali") and rng.random() < 0.45:
            p_type = "riad"
        else:
            p_type = rng.choices(prop_types, weights=prop_type_weights, k=1)[0]

        if p_type == "studio":
            surface = round(rng.uniform(28, 55), 1)
            rooms, bedrooms, bathrooms = 1, 1, 1
        elif p_type == "appartement":
            surface = round(rng.uniform(55, 195), 1)
            bedrooms = max(1, min(4, int(surface // 42)))
            rooms = bedrooms + 1
            bathrooms = 1 if bedrooms <= 2 else 2
        elif p_type == "duplex":
            surface = round(rng.uniform(120, 280), 1)
            bedrooms = rng.randint(3, 5)
            rooms = bedrooms + 2
            bathrooms = rng.randint(2, 3)
        elif p_type == "villa":
            surface = round(rng.uniform(240, 750), 1)
            bedrooms = rng.randint(4, 7)
            rooms = bedrooms + 2
            bathrooms = rng.randint(3, 5)
        elif p_type == "riad":
            surface = round(rng.uniform(140, 420), 1)
            bedrooms = rng.randint(3, 8)
            rooms = bedrooms + 2
            bathrooms = rng.randint(3, 6)
        elif p_type == "bureau":
            surface = round(rng.uniform(45, 320), 1)
            rooms = max(2, int(surface // 35))
            bedrooms = 0
            bathrooms = rng.randint(1, 2)
        else:  # terrain
            surface = round(rng.uniform(180, 1500), 1)
            rooms, bedrooms, bathrooms = 0, 0, 0

        # Coherent MAD pricing
        base_m2 = spec["vente_m2"] if tx_type == "vente" else spec["loc_m2"]
        type_mult = {
            "villa": 1.18,
            "riad": 1.15,
            "duplex": 1.08,
            "appartement": 1.0,
            "studio": 1.06,
            "bureau": 0.95,
            "terrain": 0.62 if tx_type == "vente" else 0.45,
        }[p_type]
        noise = rng.uniform(0.84, 1.18)
        unit_m2 = base_m2 * type_mult * noise
        if tx_type == "vente":
            price = round((unit_m2 * surface) / 5000.0) * 5000.0
            price = max(220000.0, price)
        else:
            price = round((unit_m2 * surface) / 250.0) * 250.0
            price = max(2500.0, price)

        price_per_m2 = round(price / surface, 2)

        r_status = rng.random()
        if r_status < 0.88:
            status_val = "disponible"
        elif r_status < 0.93:
            status_val = "reserve"
        else:
            status_val = "vendu" if tx_type == "vente" else "loue"

        lat, lon = random_point_in_polygon(rng, poly)
        has_pool = (p_type in ("villa", "riad") and rng.random() < 0.55) or (p_type == "duplex" and rng.random() < 0.15)
        has_garden = p_type in ("villa", "riad") or rng.random() < 0.18
        has_elevator = p_type in ("appartement", "duplex", "studio", "bureau") and rng.random() < 0.65
        has_parking = p_type != "terrain" and rng.random() < 0.72
        floor = None if p_type in ("villa", "riad", "terrain") else rng.randint(1, 8)

        adj = rng.choice(ADJECTIVES)
        feat = rng.choice(FEATURES_TEXT)
        street = f"{rng.randint(4, 240)} {rng.choice(STREET_PREFIXES)}"
        type_label = {
            "appartement": "Appartement",
            "villa": "Villa",
            "riad": "Riad",
            "duplex": "Duplex",
            "studio": "Studio",
            "bureau": "Bureau",
            "terrain": "Terrain",
        }[p_type]
        tx_label = "à vendre" if tx_type == "vente" else "à louer"
        title = f"{type_label} {adj} {tx_label} à {nb.name}, {nb.city}"
        pool_txt = " Piscine privée et jardin paysager." if has_pool else ""
        park_txt = " Parking titré inclus." if has_parking else ""
        desc = (
            f"Magnifique {type_label.lower()} de {int(surface)} m² situé au cœur du quartier {nb.name} à {nb.city} "
            f"({street}). Ce bien {adj} offre {rooms} pièces dont {bedrooms} chambres, avec {feat}.{pool_txt}{park_txt} "
            f"Idéal pour un achat résidentiel ou un investissement locatif au Maroc."
        )

        prop_id = uuid.UUID(int=rng.getrandbits(128))
        ref_code = f"MA-{nb.city[:3].upper()}-{idx:05d}"
        pub_dt = now - timedelta(days=rng.randint(0, 120), hours=rng.randint(0, 23))

        city_agents = agents_by_city.get(nb.city) or all_agents
        ag = rng.choice(city_agents)
        agency_id = ag.agency_id
        owner = rng.choice(owners)
        imgs = pick_property_images(p_type, idx)

        pg_rows.append(
            {
                "id": str(prop_id),
                "reference_code": ref_code,
                "title": title,
                "description": desc,
                "transaction_type": tx_type,
                "property_type": p_type,
                "status": status_val,
                "price_mad": price,
                "surface_m2": surface,
                "rooms": rooms,
                "bedrooms": bedrooms,
                "bathrooms": bathrooms,
                "floor": floor,
                "has_elevator": has_elevator,
                "has_parking": has_parking,
                "has_garden": has_garden,
                "has_pool": has_pool,
                "city": nb.city,
                "neighborhood_id": str(nb.id),
                "neighborhood": nb.name,
                "address": f"{street}, {nb.name}, {nb.city}",
                "latitude": lat,
                "longitude": lon,
                "images": json.dumps(imgs),
                "agency_id": str(agency_id),
                "agent_id": str(ag.id),
                "owner_id": str(owner.id),
                "published_at": pub_dt,
                "created_at": pub_dt,
                "updated_at": pub_dt,
            }
        )

        es_doc = {
            "id": str(prop_id),
            "reference_code": ref_code,
            "title": title,
            "description": desc,
            "transaction_type": tx_type,
            "property_type": p_type,
            "status": status_val,
            "price_mad": price,
            "surface_m2": surface,
            "price_per_m2": price_per_m2,
            "rooms": rooms,
            "bedrooms": bedrooms,
            "bathrooms": bathrooms,
            "floor": floor,
            "has_elevator": has_elevator,
            "has_parking": has_parking,
            "has_garden": has_garden,
            "has_pool": has_pool,
            "city": nb.city,
            "neighborhood_id": str(nb.id),
            "neighborhood": nb.name,
            "address": f"{street}, {nb.name}, {nb.city}",
            "location": {"lat": lat, "lon": lon},
            "images": imgs,
            "agency_id": str(agency_id),
            "agency_name": agency_name_map[agency_id],
            "agent_id": str(ag.id),
            "agent_name": agent_name_map[ag.id],
            "published_at": pub_dt.isoformat(),
            "updated_at": pub_dt.isoformat(),
        }
        es_actions.append(
            {
                "_op_type": "index",
                "_index": settings.es_index_properties,
                "_id": str(prop_id),
                "_source": es_doc,
            }
        )

        if status_val == "disponible" and len(sample_available_props) < 30:
            sample_available_props.append(
                {"id": prop_id, "agent_id": ag.id, "tx_type": tx_type, "price": price}
            )

        if len(pg_rows) >= batch_size:
            db.execute(insert_sql, pg_rows)
            db.commit()
            helpers.bulk(es.options(request_timeout=60), es_actions)
            print(f"Inserted & indexed {idx}/{target_count} properties...")
            pg_rows.clear()
            es_actions.clear()

    if pg_rows:
        db.execute(insert_sql, pg_rows)
        db.commit()
        helpers.bulk(es.options(request_timeout=60), es_actions)
        pg_rows.clear()
        es_actions.clear()

    es.indices.refresh(index=settings.es_index_properties)

    # 6. Seed initial Visits (non-overlapping), Favorites, Transactions & Saved Searches
    for i in range(6):
        sp = sample_available_props[i]
        start = (now + timedelta(days=i + 1)).replace(hour=10 + (i % 4), minute=0, second=0, microsecond=0)
        v = Visit(
            id=uuid.UUID(int=rng.getrandbits(128)),
            property_id=sp["id"],
            agent_id=sp["agent_id"],
            client_id=demo_client.id,
            scheduled_start=start,
            scheduled_end=start + timedelta(hours=1),
            status="confirmee" if i < 2 else "planifiee",
            notes="Visite planifiée via le portail AtlasImmo.",
        )
        db.add(v)

    for i in range(3):
        fav = Favorite(
            id=uuid.UUID(int=rng.getrandbits(128)),
            user_id=demo_client.id,
            property_id=sample_available_props[i]["id"],
        )
        db.add(fav)

    # One finalized + one in-progress transaction on dedicated properties
    tx_prop_done = sample_available_props[20]
    tx_done = Transaction(
        id=uuid.UUID(int=rng.getrandbits(128)),
        property_id=tx_prop_done["id"],
        agent_id=tx_prop_done["agent_id"],
        client_id=client_users[1].id,
        transaction_type=tx_prop_done["tx_type"],
        amount_mad=tx_prop_done["price"],
        commission_mad=round(tx_prop_done["price"] * 0.025, 2),
        status="finalisee",
        signed_at=now - timedelta(days=3),
        notes="Acte signé chez le notaire.",
    )
    db.add(tx_done)
    new_status = "vendu" if tx_prop_done["tx_type"] == "vente" else "loue"
    db.execute(text("UPDATE properties SET status = :st WHERE id = :pid"), {"st": new_status, "pid": str(tx_prop_done["id"])})
    es.update(index=settings.es_index_properties, id=str(tx_prop_done["id"]), doc={"status": new_status}, refresh=True)

    saved_searches = [
        SavedSearch(
            id=uuid.UUID(int=rng.getrandbits(128)),
            user_id=demo_client.id,
            name="Appartement à vendre à Anfa / Maârif (< 3M MAD)",
            criteria={"city": "Casablanca", "transaction_type": "vente", "property_type": "appartement", "max_price": 3000000},
            is_active=True,
            email_alerts=True,
        ),
        SavedSearch(
            id=uuid.UUID(int=rng.getrandbits(128)),
            user_id=demo_client.id,
            name="Villa avec piscine à Marrakech",
            criteria={"city": "Marrakech", "property_type": "villa", "has_pool": True},
            is_active=True,
            email_alerts=True,
        ),
        SavedSearch(
            id=uuid.UUID(int=rng.getrandbits(128)),
            user_id=demo_client.id,
            name="Location Agdal / Hay Riad Rabat",
            criteria={"city": "Rabat", "transaction_type": "location", "max_price": 18000},
            is_active=True,
            email_alerts=True,
        ),
    ]
    for s in saved_searches:
        db.add(s)

    db.commit()
    sync_all_saved_searches_to_percolator(db, es)
    db.close()
    elapsed = round(time.perf_counter() - t0, 2)
    print(f"Seed complete: {target_count} properties inserted in PG and indexed in ES in {elapsed}s.")


if __name__ == "__main__":
    import sys

    seed_all(force="--force" in sys.argv)
