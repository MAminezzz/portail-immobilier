import time
from typing import Any

from elasticsearch import Elasticsearch

from app.config import settings


def build_text_query(q: str) -> dict[str, Any]:
    tokens = [t.strip() for t in q.split() if t.strip()][:8]
    if not tokens:
        return {"match_all": {}}
    must_clauses = [
        {
            "multi_match": {
                "query": token,
                "fields": [
                    "title^3",
                    "neighborhood.text^2",
                    "city.text^2",
                    "description",
                    "address",
                ],
                "type": "best_fields",
                "fuzziness": "AUTO",
                "prefix_length": 1,
                "tie_breaker": 0.3,
            }
        }
        for token in tokens
    ]
    return {"bool": {"must": must_clauses}}


def build_es_query_from_criteria(criteria: dict[str, Any], include_unavailable: bool = False) -> dict[str, Any]:
    must: list[dict[str, Any]] = []
    filters: list[dict[str, Any]] = []

    q = (criteria.get("q") or "").strip()
    if q:
        must.append(build_text_query(q))

    status = criteria.get("status")
    if status:
        filters.append({"term": {"status": status}})
    elif not include_unavailable:
        filters.append({"term": {"status": "disponible"}})

    if criteria.get("transaction_type"):
        filters.append({"term": {"transaction_type": criteria["transaction_type"]}})

    if criteria.get("property_type"):
        pt = criteria["property_type"]
        if isinstance(pt, list):
            filters.append({"terms": {"property_type": pt}})
        else:
            filters.append({"term": {"property_type": pt}})

    if criteria.get("city"):
        filters.append({"term": {"city": criteria["city"]}})

    if criteria.get("neighborhood"):
        filters.append({"term": {"neighborhood": criteria["neighborhood"]}})

    price_range: dict[str, Any] = {}
    if criteria.get("min_price") is not None:
        price_range["gte"] = float(criteria["min_price"])
    if criteria.get("max_price") is not None:
        price_range["lte"] = float(criteria["max_price"])
    if price_range:
        filters.append({"range": {"price_mad": price_range}})

    surface_range: dict[str, Any] = {}
    if criteria.get("min_surface") is not None:
        surface_range["gte"] = float(criteria["min_surface"])
    if criteria.get("max_surface") is not None:
        surface_range["lte"] = float(criteria["max_surface"])
    if surface_range:
        filters.append({"range": {"surface_m2": surface_range}})

    if criteria.get("min_rooms") is not None:
        filters.append({"range": {"rooms": {"gte": int(criteria["min_rooms"])}}})

    for flag in ("has_elevator", "has_parking", "has_garden", "has_pool"):
        if criteria.get(flag) is True:
            filters.append({"term": {flag: True}})

    if (
        criteria.get("center_lat") is not None
        and criteria.get("center_lon") is not None
        and criteria.get("radius_km") is not None
    ):
        filters.append(
            {
                "geo_distance": {
                    "distance": f"{float(criteria['radius_km'])}km",
                    "location": {
                        "lat": float(criteria["center_lat"]),
                        "lon": float(criteria["center_lon"]),
                    },
                }
            }
        )

    polygon = criteria.get("polygon")
    if polygon and isinstance(polygon, list) and len(polygon) >= 3:
        points = [{"lat": float(p["lat"]), "lon": float(p["lon"])} for p in polygon]
        filters.append({"geo_polygon": {"location": {"points": points}}})

    bbox = criteria.get("bbox")
    if isinstance(bbox, dict) and all(bbox.get(k) is not None for k in ("north", "south", "east", "west")):
        north = max(-90.0, min(90.0, float(bbox["north"])))
        south = max(-90.0, min(90.0, float(bbox["south"])))
        east = max(-180.0, min(180.0, float(bbox["east"])))
        west = max(-180.0, min(180.0, float(bbox["west"])))
        if north > south and east > west:
            filters.append(
                {
                    "geo_bounding_box": {
                        "location": {
                            "top_left": {"lat": north, "lon": west},
                            "bottom_right": {"lat": south, "lon": east},
                        }
                    }
                }
            )

    bool_query: dict[str, Any] = {}
    if must:
        bool_query["must"] = must
    if filters:
        bool_query["filter"] = filters
    if not bool_query:
        return {"match_all": {}}
    return {"bool": bool_query}


def search_properties(
    es: Elasticsearch,
    criteria: dict[str, Any],
    page: int = 1,
    page_size: int = 20,
    sort_by: str = "relevance",
    include_unavailable: bool = False,
) -> dict[str, Any]:
    query = build_es_query_from_criteria(criteria, include_unavailable=include_unavailable)

    sort_clause: list[Any]
    if sort_by == "price_asc":
        sort_clause = [{"price_mad": "asc"}, {"published_at": "desc"}]
    elif sort_by == "price_desc":
        sort_clause = [{"price_mad": "desc"}, {"published_at": "desc"}]
    elif sort_by == "surface_desc":
        sort_clause = [{"surface_m2": "desc"}, {"published_at": "desc"}]
    elif sort_by == "newest":
        sort_clause = [{"published_at": "desc"}]
    elif (
        sort_by == "distance"
        and criteria.get("center_lat") is not None
        and criteria.get("center_lon") is not None
    ):
        sort_clause = [
            {
                "_geo_distance": {
                    "location": {
                        "lat": float(criteria["center_lat"]),
                        "lon": float(criteria["center_lon"]),
                    },
                    "order": "asc",
                    "unit": "km",
                }
            }
        ]
    else:
        sort_clause = ["_score", {"published_at": "desc"}]

    aggs = {
        "cities": {"terms": {"field": "city", "size": 20}},
        "neighborhoods": {
            "terms": {"field": "neighborhood", "size": 35},
            "aggs": {
                "city_hit": {"top_hits": {"size": 1, "_source": ["city", "neighborhood"]}},
                "centroid": {"geo_centroid": {"field": "location"}},
                "avg_price": {"avg": {"field": "price_mad"}},
            },
        },
        "transaction_types": {"terms": {"field": "transaction_type", "size": 5}},
        "property_types": {"terms": {"field": "property_type", "size": 15}},
        "rooms": {"terms": {"field": "rooms", "size": 10, "order": {"_key": "asc"}}},
        "price_ranges": {
            "range": {
                "field": "price_mad",
                "ranges": [
                    {"key": "< 15 000 MAD", "to": 15000},
                    {"key": "15 000 - 500 000 MAD", "from": 15000, "to": 500000},
                    {"key": "500 000 - 1,5M MAD", "from": 500000, "to": 1500000},
                    {"key": "1,5M - 3M MAD", "from": 1500000, "to": 3000000},
                    {"key": "> 3M MAD", "from": 3000000},
                ],
            }
        },
        "avg_price_per_m2_by_tx": {
            "terms": {"field": "transaction_type", "size": 5},
            "aggs": {"avg_m2": {"avg": {"field": "price_per_m2"}}},
        },
    }

    offset = max(page - 1, 0) * page_size
    body = {
        "from": offset,
        "size": page_size,
        "track_total_hits": True,
        "query": query,
        "sort": sort_clause,
        "aggs": aggs,
    }

    t0 = time.perf_counter()
    resp = es.search(index=settings.es_index_properties, body=body)
    client_ms = round((time.perf_counter() - t0) * 1000, 2)

    hits_obj = resp["hits"]
    total = hits_obj["total"]["value"] if isinstance(hits_obj["total"], dict) else hits_obj["total"]
    items = []
    for hit in hits_obj["hits"]:
        src = hit["_source"]
        src["_score"] = hit.get("_score")
        if sort_by == "distance" and hit.get("sort"):
            src["distance_km"] = round(float(hit["sort"][0]), 2)
        items.append(src)

    raw_aggs = resp.get("aggregations", {})

    # Build map_clusters across all matching neighborhoods (totals sum to 100% of total results)
    map_clusters = []
    for b in raw_aggs.get("neighborhoods", {}).get("buckets", []):
        centroid_loc = b.get("centroid", {}).get("location") or {}
        top_src = (b.get("city_hit", {}).get("hits", {}).get("hits") or [{}])[0].get("_source", {})
        if centroid_loc.get("lat") is not None and centroid_loc.get("lon") is not None:
            map_clusters.append(
                {
                    "neighborhood": b["key"],
                    "city": top_src.get("city", ""),
                    "count": b["doc_count"],
                    "lat": round(float(centroid_loc["lat"]), 5),
                    "lon": round(float(centroid_loc["lon"]), 5),
                    "avg_price_mad": round(float(b.get("avg_price", {}).get("value") or 0)),
                }
            )

    # Fetch exact map pins: ALL points when 0 < total <= 1200, or up to 300 sample pins when > 1200
    map_points = []
    if total > 0:
        if total <= len(items):
            map_points = [
                {
                    "id": it["id"],
                    "title": it["title"],
                    "city": it["city"],
                    "neighborhood": it["neighborhood"],
                    "address": it.get("address", ""),
                    "images": it.get("images", []),
                    "transaction_type": it["transaction_type"],
                    "property_type": it["property_type"],
                    "price_mad": it["price_mad"],
                    "surface_m2": it["surface_m2"],
                    "rooms": it["rooms"],
                    "location": it["location"],
                }
                for it in items
            ]
        else:
            pin_limit = 1200 if total <= 1200 else 600
            map_resp = es.search(
                index=settings.es_index_properties,
                body={
                    "size": pin_limit,
                    "query": query,
                    "sort": sort_clause,
                    "_source": [
                        "id",
                        "title",
                        "city",
                        "neighborhood",
                        "address",
                        "images",
                        "transaction_type",
                        "property_type",
                        "price_mad",
                        "surface_m2",
                        "rooms",
                        "location",
                    ],
                },
            )
            map_points = [h["_source"] for h in map_resp["hits"]["hits"]]

    facets = {
        "cities": [{"key": b["key"], "count": b["doc_count"]} for b in raw_aggs.get("cities", {}).get("buckets", [])],
        "neighborhoods": [
            {"key": b["key"], "count": b["doc_count"]} for b in raw_aggs.get("neighborhoods", {}).get("buckets", [])
        ],
        "transaction_types": [
            {"key": b["key"], "count": b["doc_count"]} for b in raw_aggs.get("transaction_types", {}).get("buckets", [])
        ],
        "property_types": [
            {"key": b["key"], "count": b["doc_count"]} for b in raw_aggs.get("property_types", {}).get("buckets", [])
        ],
        "rooms": [{"key": str(b["key"]), "count": b["doc_count"]} for b in raw_aggs.get("rooms", {}).get("buckets", [])],
        "price_ranges": [
            {"key": b["key"], "count": b["doc_count"]} for b in raw_aggs.get("price_ranges", {}).get("buckets", [])
        ],
        "avg_price_per_m2": {
            b["key"]: round(b["avg_m2"]["value"], 2)
            for b in raw_aggs.get("avg_price_per_m2_by_tx", {}).get("buckets", [])
            if b["avg_m2"]["value"] is not None
        },
    }

    return {
        "total": total,
        "page": page,
        "page_size": page_size,
        "items": items,
        "map_points": map_points,
        "map_clusters": map_clusters,
        "facets": facets,
        "observability": {
            "engine": "Elasticsearch",
            "index": settings.es_index_properties,
            "es_took_ms": resp.get("took"),
            "duration_ms": client_ms,
            "query_dsl": body,
        },
    }


def fetch_viewport_map_pins(
    es: Elasticsearch,
    criteria: dict[str, Any],
    limit: int = 2500,
) -> dict[str, Any]:
    t0 = time.perf_counter()
    query = build_es_query_from_criteria(criteria)
    resp = es.search(
        index=settings.es_index_properties,
        body={
            "size": min(max(limit, 1), 3000),
            "track_total_hits": True,
            "query": query,
            "sort": [{"published_at": "desc"}],
            "_source": [
                "id",
                "title",
                "city",
                "neighborhood",
                "address",
                "images",
                "transaction_type",
                "property_type",
                "price_mad",
                "surface_m2",
                "rooms",
                "location",
            ],
        },
    )
    total_obj = resp.get("hits", {}).get("total", {})
    total = total_obj.get("value", 0) if isinstance(total_obj, dict) else int(total_obj or 0)
    items = [h["_source"] for h in resp.get("hits", {}).get("hits", [])]
    return {
        "total": total,
        "count": len(items),
        "items": items,
        "duration_ms": round((time.perf_counter() - t0) * 1000, 2),
    }


def get_price_per_m2_analytics(
    es: Elasticsearch,
    city: str | None = None,
    transaction_type: str | None = None,
) -> dict[str, Any]:
    filters: list[dict[str, Any]] = [{"term": {"status": "disponible"}}]
    if city:
        filters.append({"term": {"city": city}})
    if transaction_type:
        filters.append({"term": {"transaction_type": transaction_type}})

    body = {
        "size": 0,
        "query": {"bool": {"filter": filters}},
        "aggs": {
            "by_transaction_type": {
                "terms": {"field": "transaction_type", "size": 5},
                "aggs": {
                    "avg_price_m2": {"avg": {"field": "price_per_m2"}},
                    "stats_price": {"stats": {"field": "price_mad"}},
                    "by_city": {
                        "terms": {"field": "city", "size": 25},
                        "aggs": {
                            "avg_price_m2": {"avg": {"field": "price_per_m2"}},
                            "median_price_m2": {
                                "percentiles": {"field": "price_per_m2", "percents": [50]}
                            },
                            "by_neighborhood": {
                                "terms": {"field": "neighborhood", "size": 40},
                                "aggs": {
                                    "avg_price_m2": {"avg": {"field": "price_per_m2"}},
                                    "min_price_m2": {"min": {"field": "price_per_m2"}},
                                    "max_price_m2": {"max": {"field": "price_per_m2"}},
                                    "avg_surface": {"avg": {"field": "surface_m2"}},
                                },
                            },
                        },
                    },
                },
            }
        },
    }

    t0 = time.perf_counter()
    resp = es.search(index=settings.es_index_properties, body=body)
    client_ms = round((time.perf_counter() - t0) * 1000, 2)

    sections: dict[str, Any] = {}
    for tx_bucket in resp.get("aggregations", {}).get("by_transaction_type", {}).get("buckets", []):
        tx_key = tx_bucket["key"]
        cities_data = []
        neighborhoods_flat = []
        for city_bucket in tx_bucket.get("by_city", {}).get("buckets", []):
            city_name = city_bucket["key"]
            med = city_bucket.get("median_price_m2", {}).get("values", {}).get("50.0")
            cities_data.append(
                {
                    "city": city_name,
                    "count": city_bucket["doc_count"],
                    "avg_price_m2": round(city_bucket["avg_price_m2"]["value"] or 0, 2),
                    "median_price_m2": round(med or 0, 2),
                }
            )
            for nb_bucket in city_bucket.get("by_neighborhood", {}).get("buckets", []):
                neighborhoods_flat.append(
                    {
                        "city": city_name,
                        "neighborhood": nb_bucket["key"],
                        "count": nb_bucket["doc_count"],
                        "avg_price_m2": round(nb_bucket["avg_price_m2"]["value"] or 0, 2),
                        "min_price_m2": round(nb_bucket["min_price_m2"]["value"] or 0, 2),
                        "max_price_m2": round(nb_bucket["max_price_m2"]["value"] or 0, 2),
                        "avg_surface": round(nb_bucket["avg_surface"]["value"] or 0, 1),
                    }
                )
        neighborhoods_flat.sort(key=lambda x: x["avg_price_m2"], reverse=True)
        sections[tx_key] = {
            "total": tx_bucket["doc_count"],
            "avg_price_m2": round(tx_bucket["avg_price_m2"]["value"] or 0, 2),
            "avg_price_mad": round(tx_bucket["stats_price"]["avg"] or 0, 2),
            "cities": cities_data,
            "neighborhoods": neighborhoods_flat,
        }

    return {
        "vente": sections.get("vente", {"total": 0, "avg_price_m2": 0, "avg_price_mad": 0, "cities": [], "neighborhoods": []}),
        "location": sections.get("location", {"total": 0, "avg_price_m2": 0, "avg_price_mad": 0, "cities": [], "neighborhoods": []}),
        "observability": {
            "engine": "Elasticsearch",
            "index": settings.es_index_properties,
            "es_took_ms": resp.get("took"),
            "duration_ms": client_ms,
            "query_dsl": body,
        },
    }


def fetch_viewport_map_pins(
    es: Elasticsearch,
    criteria: dict[str, Any],
    limit: int = 2500,
) -> dict[str, Any]:
    t0 = time.perf_counter()
    query = build_es_query_from_criteria(criteria)
    resp = es.search(
        index=settings.es_index_properties,
        body={
            "size": min(max(limit, 1), 3000),
            "track_total_hits": True,
            "query": query,
            "sort": [{"published_at": "desc"}],
            "_source": [
                "id",
                "title",
                "city",
                "neighborhood",
                "address",
                "images",
                "transaction_type",
                "property_type",
                "price_mad",
                "surface_m2",
                "rooms",
                "location",
            ],
        },
    )
    total_obj = resp.get("hits", {}).get("total", {})
    total = total_obj.get("value", 0) if isinstance(total_obj, dict) else int(total_obj or 0)
    items = [h["_source"] for h in resp.get("hits", {}).get("hits", [])]
    return {
        "total": total,
        "count": len(items),
        "items": items,
        "duration_ms": round((time.perf_counter() - t0) * 1000, 2),
    }
