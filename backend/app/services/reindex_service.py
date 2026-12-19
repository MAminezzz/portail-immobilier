import time
from typing import Any

from elasticsearch import Elasticsearch, helpers
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.config import settings
from app.es_client import ensure_indices
from app.services.percolator_service import sync_all_saved_searches_to_percolator


def bulk_reindex_all_properties(db: Session, es: Elasticsearch, batch_size: int = 1000) -> dict[str, Any]:
    t0 = time.perf_counter()
    ensure_indices(es)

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
        ORDER BY p.created_at ASC
        """
    )

    indexed = 0
    pg_ids: set[str] = set()
    batch: list[dict[str, Any]] = []
    result = db.execute(sql).mappings()
    for row in result:
        pg_ids.add(row["id"])
        doc = {
            "id": row["id"],
            "reference_code": row["reference_code"],
            "title": row["title"],
            "description": row["description"],
            "transaction_type": row["transaction_type"],
            "property_type": row["property_type"],
            "status": row["status"],
            "price_mad": row["price_mad"],
            "surface_m2": row["surface_m2"],
            "price_per_m2": row["price_per_m2"],
            "rooms": row["rooms"],
            "bedrooms": row["bedrooms"],
            "bathrooms": row["bathrooms"],
            "floor": row["floor"],
            "has_elevator": row["has_elevator"],
            "has_parking": row["has_parking"],
            "has_garden": row["has_garden"],
            "has_pool": row["has_pool"],
            "city": row["city"],
            "neighborhood_id": row["neighborhood_id"],
            "neighborhood": row["neighborhood"],
            "address": row["address"],
            "location": {"lat": row["latitude"], "lon": row["longitude"]},
            "images": row["images"] or [],
            "agency_id": row["agency_id"],
            "agency_name": row["agency_name"],
            "agent_id": row["agent_id"],
            "agent_name": row["agent_name"],
            "published_at": row["published_at"].isoformat() if row["published_at"] else None,
            "updated_at": row["updated_at"].isoformat() if row["updated_at"] else None,
        }
        batch.append(
            {
                "_op_type": "index",
                "_index": settings.es_index_properties,
                "_id": row["id"],
                "_source": doc,
            }
        )
        if len(batch) >= batch_size:
            ok, _ = helpers.bulk(es.options(request_timeout=60), batch)
            indexed += ok
            batch.clear()

    if batch:
        ok, _ = helpers.bulk(es.options(request_timeout=60), batch)
        indexed += ok

    # Delete any orphan ES documents no longer present in PostgreSQL
    del_batch: list[dict[str, Any]] = []
    for hit in helpers.scan(
        es,
        index=settings.es_index_properties,
        query={"query": {"match_all": {}}, "_source": False},
        size=2000,
    ):
        eid = str(hit["_id"])
        if eid not in pg_ids:
            del_batch.append({"_op_type": "delete", "_index": settings.es_index_properties, "_id": eid})
            if len(del_batch) >= batch_size:
                helpers.bulk(es.options(request_timeout=60), del_batch, raise_on_error=False)
                del_batch.clear()
    if del_batch:
        helpers.bulk(es.options(request_timeout=60), del_batch, raise_on_error=False)

    es.indices.refresh(index=settings.es_index_properties)
    percolators_synced = sync_all_saved_searches_to_percolator(db, es)
    duration_ms = round((time.perf_counter() - t0) * 1000, 2)
    return {
        "indexed": indexed,
        "percolators_synced": percolators_synced,
        "duration_ms": duration_ms,
    }


def check_pg_es_consistency(db: Session, es: Elasticsearch) -> dict[str, Any]:
    t0 = time.perf_counter()
    pg_rows = db.execute(text("SELECT id::text FROM properties")).scalars().all()
    pg_ids = set(pg_rows)

    es_ids: set[str] = set()
    if es.indices.exists(index=settings.es_index_properties):
        for hit in helpers.scan(
            es,
            index=settings.es_index_properties,
            query={"query": {"match_all": {}}, "_source": False},
            size=2000,
        ):
            es_ids.add(str(hit["_id"]))

    missing_in_es = sorted(pg_ids - es_ids)
    extra_in_es = sorted(es_ids - pg_ids)
    duration_ms = round((time.perf_counter() - t0) * 1000, 2)
    return {
        "in_sync": len(missing_in_es) == 0 and len(extra_in_es) == 0,
        "pg_count": len(pg_ids),
        "es_count": len(es_ids),
        "missing_in_es_count": len(missing_in_es),
        "extra_in_es_count": len(extra_in_es),
        "missing_in_es_sample": missing_in_es[:20],
        "extra_in_es_sample": extra_in_es[:20],
        "duration_ms": duration_ms,
    }
