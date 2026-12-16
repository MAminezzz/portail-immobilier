from app.db import SessionLocal
from app.es_client import get_es_client
from app.services.reindex_service import bulk_reindex_all_properties


def main() -> None:
    db = SessionLocal()
    es = get_es_client()
    try:
        res = bulk_reindex_all_properties(db, es)
        print(f"Reindex complete: {res}")
    finally:
        db.close()


if __name__ == "__main__":
    main()
