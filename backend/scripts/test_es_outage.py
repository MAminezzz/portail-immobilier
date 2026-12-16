"""
Tests Outbox retry, Dead-Letter Queue (DLQ), and recovery when Elasticsearch is unreachable.
"""
import uuid
from elasticsearch import Elasticsearch
from sqlalchemy import text
from sqlalchemy.orm import sessionmaker

from app.config import settings
from app.db import SessionLocal, engine
from app.es_client import get_es_client
from app.models import OutboxEvent, SyncDeadLetter
from app.services.sync_worker import process_outbox_batch


def main() -> None:
    session_factory = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    db = SessionLocal()

    sample_row = db.execute(text("SELECT id::text, city, neighborhood, title, price_mad, surface_m2, transaction_type, property_type, status FROM properties LIMIT 1")).mappings().one()
    test_id = uuid.UUID(sample_row["id"])

    # 1. Enqueue synthetic outbox UPSERT event
    ev = OutboxEvent(
        aggregate_type="property",
        aggregate_id=test_id,
        event_type="UPSERT",
        payload={
            "id": str(test_id),
            "title": sample_row["title"],
            "description": "Test résilience panne Elasticsearch",
            "transaction_type": sample_row["transaction_type"],
            "property_type": sample_row["property_type"],
            "status": sample_row["status"],
            "price_mad": float(sample_row["price_mad"]),
            "surface_m2": float(sample_row["surface_m2"]),
            "price_per_m2": round(float(sample_row["price_mad"]) / float(sample_row["surface_m2"]), 2),
            "city": sample_row["city"],
            "neighborhood": sample_row["neighborhood"],
            "location": {"lat": 33.59, "lon": -7.65},
        },
        status="pending",
    )
    db.add(ev)
    db.commit()
    db.refresh(ev)
    ev_id = ev.id
    print(f"Created outbox event #{ev_id} for property {test_id}")

    # 2. Simulate ES outage with unreachable ES client
    broken_es = Elasticsearch("http://127.0.0.1:19999", request_timeout=1)
    old_backoff = settings.worker_backoff_base
    settings.worker_backoff_base = 0.01

    try:
        for attempt in range(1, settings.worker_max_retries + 1):
            db.execute(
                text("UPDATE outbox_events SET next_retry_at = NOW() - INTERVAL '1 second' WHERE id = :id"),
                {"id": ev_id},
            )
            db.commit()
            process_outbox_batch(session_factory, broken_es)
            row = db.execute(
                text("SELECT status, retry_count, last_error FROM outbox_events WHERE id = :id"),
                {"id": ev_id},
            ).mappings().one()
            print(f"Outage attempt {attempt}: status={row['status']}, retry_count={row['retry_count']}")

        dlq = db.query(SyncDeadLetter).filter(SyncDeadLetter.outbox_event_id == ev_id).first()
        assert dlq is not None, "Expected dead-letter entry after max retries!"
        print(f"Verified DLQ entry #{dlq.id} created with error: {dlq.error_message[:90]}...")

        # 3. Replay DLQ against real healthy ES
        replayed = OutboxEvent(
            aggregate_type=dlq.aggregate_type,
            aggregate_id=dlq.aggregate_id,
            event_type=dlq.event_type,
            payload=dlq.payload,
            status="pending",
        )
        db.add(replayed)
        dlq.resolved = True
        db.commit()
        db.refresh(replayed)

        healthy_es = get_es_client()
        process_outbox_batch(session_factory, healthy_es)
        replayed_status = db.execute(
            text("SELECT status FROM outbox_events WHERE id = :id"),
            {"id": replayed.id},
        ).scalar()
        assert replayed_status == "processed", f"Expected processed, got {replayed_status}"
        print(f"Recovered! Replayed event #{replayed.id} processed cleanly after ES recovery.")
    finally:
        settings.worker_backoff_base = old_backoff
        db.close()


if __name__ == "__main__":
    main()
