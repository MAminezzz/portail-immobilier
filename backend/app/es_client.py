from elasticsearch import Elasticsearch

from app.config import settings

PROPERTY_SETTINGS = {
    "number_of_shards": 1,
    "number_of_replicas": 0,
    "analysis": {
        "filter": {
            "french_elision": {
                "type": "elision",
                "articles_case": True,
                "articles": [
                    "l", "m", "t", "qu", "n", "s", "j", "d", "c",
                    "jusqu", "quoiqu", "lorsqu", "puisqu",
                ],
            },
            "french_stop": {"type": "stop", "stopwords": "_french_"},
            "french_stemmer": {"type": "stemmer", "language": "light_french"},
            "french_synonyms": {
                "type": "synonym_graph",
                "synonyms": [
                    "appartement, appart",
                    "villa, maison",
                    "piscine, bassin",
                    "parking, garage, stationnement",
                    "ascenseur, lift",
                    "neuf, moderne, recent",
                    "standing, prestige, luxe",
                ],
            },
        },
        "analyzer": {
            "french_immo": {
                "tokenizer": "standard",
                "filter": [
                    "french_elision",
                    "lowercase",
                    "asciifolding",
                    "french_stop",
                    "french_stemmer",
                ],
            },
            "french_immo_search": {
                "tokenizer": "standard",
                "filter": [
                    "french_elision",
                    "lowercase",
                    "asciifolding",
                    "french_synonyms",
                    "french_stop",
                    "french_stemmer",
                ],
            },
        },
    },
}

PROPERTY_FIELD_PROPERTIES = {
    "id": {"type": "keyword"},
    "reference_code": {"type": "keyword"},
    "title": {
        "type": "text",
        "analyzer": "french_immo",
        "search_analyzer": "french_immo_search",
        "fields": {"raw": {"type": "keyword"}},
    },
    "description": {
        "type": "text",
        "analyzer": "french_immo",
        "search_analyzer": "french_immo_search",
    },
    "transaction_type": {"type": "keyword"},
    "property_type": {"type": "keyword"},
    "status": {"type": "keyword"},
    "price_mad": {"type": "double"},
    "surface_m2": {"type": "double"},
    "price_per_m2": {"type": "double"},
    "rooms": {"type": "integer"},
    "bedrooms": {"type": "integer"},
    "bathrooms": {"type": "integer"},
    "floor": {"type": "integer"},
    "has_elevator": {"type": "boolean"},
    "has_parking": {"type": "boolean"},
    "has_garden": {"type": "boolean"},
    "has_pool": {"type": "boolean"},
    "city": {
        "type": "keyword",
        "fields": {"text": {"type": "text", "analyzer": "french_immo"}},
    },
    "neighborhood_id": {"type": "keyword"},
    "neighborhood": {
        "type": "keyword",
        "fields": {"text": {"type": "text", "analyzer": "french_immo"}},
    },
    "address": {"type": "text", "analyzer": "french_immo"},
    "location": {"type": "geo_point"},
    "images": {"type": "keyword"},
    "agency_id": {"type": "keyword"},
    "agency_name": {"type": "keyword"},
    "agent_id": {"type": "keyword"},
    "agent_name": {"type": "keyword"},
    "published_at": {"type": "date"},
    "updated_at": {"type": "date"},
}


def get_es_client() -> Elasticsearch:
    return Elasticsearch(
        settings.elasticsearch_url,
        request_timeout=25,
        retry_on_timeout=False,
    )


def ensure_indices(es: Elasticsearch | None = None) -> None:
    client = es or get_es_client()
    if not client.indices.exists(index=settings.es_index_properties):
        client.indices.create(
            index=settings.es_index_properties,
            settings=PROPERTY_SETTINGS,
            mappings={"properties": PROPERTY_FIELD_PROPERTIES},
        )
    if not client.indices.exists(index=settings.es_index_percolator):
        percolator_props = {
            **PROPERTY_FIELD_PROPERTIES,
            "query": {"type": "percolator"},
            "saved_search_id": {"type": "keyword"},
            "user_id": {"type": "keyword"},
            "name": {"type": "keyword"},
            "email_alerts": {"type": "boolean"},
        }
        client.indices.create(
            index=settings.es_index_percolator,
            settings=PROPERTY_SETTINGS,
            mappings={"properties": percolator_props},
        )
