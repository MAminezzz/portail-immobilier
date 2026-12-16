import json

from app.db import SessionLocal
from app.es_client import get_es_client
from app.services.reindex_service import check_pg_es_consistency


def main() -> None:
    db = SessionLocal()
    es = get_es_client()
    try:
        res = check_pg_es_consistency(db, es)
        print(json.dumps(res, indent=2, ensure_ascii=False))
        if not res["in_sync"]:
            raise SystemExit(1)
    finally:
        db.close()


if __name__ == "__main__":
    main()
