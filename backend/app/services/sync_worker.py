import json
import logging
import threading
import time
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, HTTPServer
from typing import Any

from elasticsearch import helpers
from sqlalchemy import create_engine, text
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import sessionmaker

from app.config import settings
from app.es_client import ensure_indices, get_es_client
from app.models import Alert, OutboxEvent, SavedSearch, SyncDeadLetter, User
from app.services.mailer import send_alert_email
from app.services.percolator_service import percolate_property_doc

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] sync_worker: %(message)s",
)
logger = logging.getLogger("sync_worker")

WORKER_STATE: dict[str, Any] = {
    "status": "starting",
    "started_at": datetime.now(timezone.utc).isoformat(),
    "last_poll_at": None,
    "last_success_at": None,
    "last_error": None,
    "es_connected": False,
    "processed_total": 0,
    "retried_total": 0,
    "dead_lettered_total": 0,
    "alerts_triggered_total": 0,
}


class _HealthHandler(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path == "/health":
            body = json.dumps(WORKER_STATE).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        else:
            self.send_response(404)
            self.end_headers()

    def log_message(self, format, *args):
        return


def start_health_server(port: int = 8001) -> None:
    server = HTTPServer(("0.0.0.0", port), _HealthHandler)
    t = threading.Thread(target=server.serve_forever, daemon=True)
    t.start()


def process_outbox_batch(session_factory, es_client) -> int:
    now = datetime.now(timezone.utc)
    WORKER_STATE["last_poll_at"] = now.isoformat()

    with session_factory() as db:
        events = (
            db.query(OutboxEvent)
            .filter(OutboxEvent.status == "pending", OutboxEvent.next_retry_at <= now)
            .order_by(OutboxEvent.id.asc())
            .limit(settings.worker_batch_size)
            .with_for_update(skip_locked=True)
            .all()
        )
        if not events:
            return 0

        try:
            ensure_indices(es_client)
            actions = []
            for ev in events:
                if ev.aggregate_type == "property":
                    if ev.event_type == "UPSERT":
                        actions.append(
                            {
                                "_op_type": "index",
                                "_index": settings.es_index_properties,
                                "_id": str(ev.aggregate_id),
                                "_source": ev.payload,
                            }
                        )
                    elif ev.event_type == "DELETE":
                        actions.append(
                            {
                                "_op_type": "delete",
                                "_index": settings.es_index_properties,
                                "_id": str(ev.aggregate_id),
                            }
                        )

            failed_ids: dict[str, str] = {}
            if actions:
                _, errors = helpers.bulk(
                    es_client,
                    actions,
                    raise_on_error=False,
                    raise_on_exception=True,
                    refresh="wait_for",
                )
                for err in errors:
                    op_name, op_info = next(iter(err.items()))
                    doc_id = str(op_info.get("_id", ""))
                    status_code = op_info.get("status")
                    # Deleting an already-missing doc (404) is idempotent success
                    if status_code == 404 and op_name == "delete":
                        continue
                    failed_ids[doc_id] = json.dumps(op_info.get("error", err), ensure_ascii=False)

            WORKER_STATE["es_connected"] = True
            WORKER_STATE["last_error"] = None

            pending_emails: list[dict[str, Any]] = []
            for ev in events:
                doc_id = str(ev.aggregate_id)
                if doc_id in failed_ids:
                    _handle_event_failure(db, ev, failed_ids[doc_id], now)
                    continue

                if ev.aggregate_type == "property" and ev.event_type == "UPSERT":
                    pending_emails.extend(_run_percolator_and_alerts(db, es_client, ev.payload))

                ev.status = "processed"
                ev.processed_at = now
                ev.last_error = None
                WORKER_STATE["processed_total"] += 1

            WORKER_STATE["last_success_at"] = now.isoformat()
            db.commit()

            if pending_emails:
                _dispatch_alert_emails(db, pending_emails)
            return len(events)

        except Exception as exc:
            db.rollback()
            err_msg = f"{type(exc).__name__}: {exc}"
            logger.warning("Outbox batch ES failure: %s", err_msg)
            WORKER_STATE["es_connected"] = False
            WORKER_STATE["last_error"] = err_msg
            ev_ids = [ev.id for ev in events]
            fresh_events = db.query(OutboxEvent).filter(OutboxEvent.id.in_(ev_ids)).all()
            for ev in fresh_events:
                _handle_event_failure(db, ev, err_msg, now)
            db.commit()
            return len(fresh_events)


def _handle_event_failure(db, ev: OutboxEvent, error_message: str, now: datetime) -> None:
    ev.retry_count += 1
    ev.last_error = error_message[:2000]
    if ev.retry_count >= settings.worker_max_retries:
        ev.status = "failed"
        dlq = SyncDeadLetter(
            outbox_event_id=ev.id,
            aggregate_type=ev.aggregate_type,
            aggregate_id=ev.aggregate_id,
            event_type=ev.event_type,
            payload=ev.payload,
            error_message=error_message[:2000],
            retry_count=ev.retry_count,
        )
        db.add(dlq)
        WORKER_STATE["dead_lettered_total"] += 1
        logger.error("Event %s (%s) moved to DLQ after %s retries", ev.id, ev.aggregate_id, ev.retry_count)
    else:
        backoff_sec = settings.worker_backoff_base * (2 ** (ev.retry_count - 1))
        ev.next_retry_at = now + timedelta(seconds=backoff_sec)
        WORKER_STATE["retried_total"] += 1


def _run_percolator_and_alerts(db, es_client, prop_doc: dict[str, Any]) -> list[dict[str, Any]]:
    try:
        matches = percolate_property_doc(es_client, prop_doc)
    except Exception as exc:
        logger.warning("Percolate error for property %s: %s", prop_doc.get("id"), exc)
        return []

    pending_emails: list[dict[str, Any]] = []
    for m in matches:
        if db.get(SavedSearch, m["saved_search_id"]) is None:
            continue
        stmt = (
            pg_insert(Alert)
            .values(
                saved_search_id=m["saved_search_id"],
                user_id=m["user_id"],
                property_id=prop_doc["id"],
                channel_in_app=True,
                channel_email=m["email_alerts"],
                is_read=False,
            )
            .on_conflict_do_nothing(constraint="uq_alerts_search_property")
            .returning(Alert.id)
        )
        inserted_id = db.execute(stmt).scalar_one_or_none()
        if inserted_id is None:
            continue

        WORKER_STATE["alerts_triggered_total"] += 1
        if m["email_alerts"]:
            user = db.get(User, m["user_id"])
            if user is not None:
                pending_emails.append(
                    {
                        "alert_id": inserted_id,
                        "to_email": user.email,
                        "user_name": user.full_name,
                        "search_name": m["name"],
                        "prop_doc": prop_doc,
                    }
                )
    return pending_emails


def _dispatch_alert_emails(db, pending_emails: list[dict[str, Any]]) -> None:
    for item in pending_emails:
        alert_id = item["alert_id"]
        prop_doc = item["prop_doc"]
        try:
            send_alert_email(
                to_email=item["to_email"],
                user_name=item["user_name"],
                search_name=item["search_name"],
                property_title=prop_doc["title"],
                property_city=prop_doc["city"],
                property_neighborhood=prop_doc["neighborhood"],
                price_mad=float(prop_doc["price_mad"]),
                transaction_type=prop_doc["transaction_type"],
                property_id=str(prop_doc["id"]),
            )
            db.execute(
                text("UPDATE alerts SET email_sent_at = :ts WHERE id = :aid"),
                {"ts": datetime.now(timezone.utc), "aid": alert_id},
            )
            db.commit()
            logger.info("Sent percolator alert email to %s for property %s", item["to_email"], prop_doc["id"])
        except Exception as mail_exc:
            db.rollback()
            logger.warning("Email send failed for alert %s: %s", alert_id, mail_exc)


def main() -> None:
    start_health_server(8001)
    engine = create_engine(
        settings.database_url,
        pool_pre_ping=True,
        connect_args={"application_name": "atlasimmo_sync_worker"},
    )
    session_factory = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    es_client = get_es_client()
    WORKER_STATE["status"] = "running"
    logger.info("AtlasImmo Outbox Sync Worker started (poll=%.1fs, batch=%d)", settings.worker_poll_interval, settings.worker_batch_size)

    while True:
        try:
            count = process_outbox_batch(session_factory, es_client)
            if count == 0:
                # Check ES ping periodically when idle so supervision shows accurate ES status
                try:
                    WORKER_STATE["es_connected"] = bool(es_client.ping())
                except Exception:
                    WORKER_STATE["es_connected"] = False
                time.sleep(settings.worker_poll_interval)
        except Exception as exc:
            logger.exception("Unexpected worker loop error: %s", exc)
            WORKER_STATE["last_error"] = str(exc)
            time.sleep(settings.worker_poll_interval)


if __name__ == "__main__":
    main()
