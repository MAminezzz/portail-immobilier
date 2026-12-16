from typing import Any

from elasticsearch import Elasticsearch, NotFoundError
from sqlalchemy.orm import Session

from app.config import settings
from app.models import SavedSearch
from app.services.search_service import build_es_query_from_criteria


def index_saved_search_percolator(es: Elasticsearch, saved_search: SavedSearch) -> None:
    if not saved_search.is_active:
        delete_saved_search_percolator(es, str(saved_search.id))
        return
    query_dsl = build_es_query_from_criteria(saved_search.criteria or {}, include_unavailable=False)
    doc = {
        "query": query_dsl,
        "saved_search_id": str(saved_search.id),
        "user_id": str(saved_search.user_id),
        "name": saved_search.name,
        "email_alerts": saved_search.email_alerts,
    }
    es.index(index=settings.es_index_percolator, id=str(saved_search.id), document=doc, refresh=True)


def delete_saved_search_percolator(es: Elasticsearch, saved_search_id: str) -> None:
    try:
        es.delete(index=settings.es_index_percolator, id=str(saved_search_id), refresh=True)
    except NotFoundError:
        pass


def percolate_property_doc(es: Elasticsearch, prop_doc: dict[str, Any]) -> list[dict[str, Any]]:
    if prop_doc.get("status") != "disponible":
        return []
    body = {
        "size": 200,
        "query": {
            "percolate": {
                "field": "query",
                "document": prop_doc,
            }
        },
    }
    resp = es.search(index=settings.es_index_percolator, body=body)
    matches = []
    for hit in resp.get("hits", {}).get("hits", []):
        src = hit["_source"]
        matches.append(
            {
                "saved_search_id": src["saved_search_id"],
                "user_id": src["user_id"],
                "name": src["name"],
                "email_alerts": bool(src.get("email_alerts", True)),
            }
        )
    return matches


def sync_all_saved_searches_to_percolator(db: Session, es: Elasticsearch) -> int:
    searches = db.query(SavedSearch).filter(SavedSearch.is_active.is_(True)).all()
    for s in searches:
        index_saved_search_percolator(es, s)
    return len(searches)
