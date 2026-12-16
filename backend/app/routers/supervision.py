import time
from datetime import datetime, timezone
from typing import Annotated

import httpx
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.auth import require_roles
from app.config import settings
from app.db import get_db
from app.es_client import get_es_client
from app.models import OutboxEvent, SyncDeadLetter, User
from app.services.reindex_service import bulk_reindex_all_properties, check_pg_es_consistency

router = APIRouter(prefix="/api/supervision", tags=["Supervision"])


@router.get("/status")
def supervision_status(db: Session = Depends(get_db)):
    t0 = time.perf_counter()
    pg_ok = True
    pg_properties = 0
    outbox_stats = {"pending": 0, "processing": 0, "processed": 0, "failed": 0}
    oldest_pending_age_sec = 0.0
    dlq_unresolved = 0
    dlq_total = 0

    try:
        pg_properties = db.execute(text("SELECT COUNT(*) FROM properties")).scalar() or 0
        rows = db.execute(text("SELECT status, COUNT(*) AS cnt FROM outbox_events GROUP BY status")).mappings().all()
        for r in rows:
            outbox_stats[r["status"]] = r["cnt"]

        oldest_pending = db.execute(
            text("SELECT MIN(created_at) FROM outbox_events WHERE status = 'pending'")
        ).scalar()
        if oldest_pending is not None:
            oldest_pending_age_sec = round((datetime.now(timezone.utc) - oldest_pending).total_seconds(), 2)

        dlq_total = db.execute(text("SELECT COUNT(*) FROM sync_dead_letters")).scalar() or 0
        dlq_unresolved = db.execute(
            text("SELECT COUNT(*) FROM sync_dead_letters WHERE resolved = false")
        ).scalar() or 0
    except Exception:
        pg_ok = False

    es_ok = False
    es_cluster_status = "unreachable"
    es_properties = 0
    es_percolators = 0
    es_error = None
    try:
        es = get_es_client()
        health = es.cluster.health()
        es_ok = True
        es_cluster_status = health.get("status", "unknown")
        if es.indices.exists(index=settings.es_index_properties):
            es_properties = es.count(index=settings.es_index_properties).get("count", 0)
        if es.indices.exists(index=settings.es_index_percolator):
            es_percolators = es.count(index=settings.es_index_percolator).get("count", 0)
    except Exception as exc:
        es_error = str(exc)

    worker_health = {"status": "unknown", "reachable": False}
    for host in ("http://worker:8001/health", "http://localhost:8001/health"):
        try:
            r = httpx.get(host, timeout=1.5)
            if r.status_code == 200:
                worker_health = {**r.json(), "reachable": True}
                break
        except Exception:
            continue

    duration_ms = round((time.perf_counter() - t0) * 1000, 2)
    return {
        "postgres": {
            "healthy": pg_ok,
            "properties_count": pg_properties,
        },
        "elasticsearch": {
            "healthy": es_ok,
            "cluster_status": es_cluster_status,
            "properties_count": es_properties,
            "percolators_count": es_percolators,
            "error": es_error,
        },
        "worker": worker_health,
        "outbox": {
            **outbox_stats,
            "oldest_pending_age_sec": oldest_pending_age_sec,
        },
        "dead_letters": {
            "unresolved": dlq_unresolved,
            "total": dlq_total,
        },
        "sync_delta": pg_properties - es_properties if es_ok else None,
        "observability": {
            "engine": "PostgreSQL + Elasticsearch + Worker",
            "duration_ms": duration_ms,
            "query": "PG COUNT(*) / outbox_events / sync_dead_letters + ES _cluster/health + Worker /health",
        },
    }


@router.get("/outbox")
def list_recent_outbox(db: Session = Depends(get_db)):
    rows = db.query(OutboxEvent).order_by(OutboxEvent.id.desc()).limit(40).all()
    return {
        "items": [
            {
                "id": ev.id,
                "aggregate_type": ev.aggregate_type,
                "aggregate_id": str(ev.aggregate_id),
                "event_type": ev.event_type,
                "status": ev.status,
                "retry_count": ev.retry_count,
                "last_error": ev.last_error,
                "created_at": ev.created_at.isoformat() if ev.created_at else None,
                "processed_at": ev.processed_at.isoformat() if ev.processed_at else None,
            }
            for ev in rows
        ]
    }


@router.get("/dead-letters")
def list_dead_letters(db: Session = Depends(get_db)):
    rows = db.query(SyncDeadLetter).order_by(SyncDeadLetter.id.desc()).limit(100).all()
    return {
        "items": [
            {
                "id": d.id,
                "outbox_event_id": d.outbox_event_id,
                "aggregate_type": d.aggregate_type,
                "aggregate_id": str(d.aggregate_id),
                "event_type": d.event_type,
                "error_message": d.error_message,
                "retry_count": d.retry_count,
                "resolved": d.resolved,
                "resolved_at": d.resolved_at.isoformat() if d.resolved_at else None,
                "created_at": d.created_at.isoformat() if d.created_at else None,
            }
            for d in rows
        ]
    }


@router.post("/dead-letters/{dlq_id}/replay")
def replay_dead_letter(
    dlq_id: int,
    _: Annotated[User, Depends(require_roles("agent", "admin"))],
    db: Annotated[Session, Depends(get_db)],
):
    dlq = db.get(SyncDeadLetter, dlq_id)
    if not dlq:
        raise HTTPException(status_code=404, detail="Dead letter introuvable")
    if dlq.resolved:
        return {"replayed": False, "detail": "Déjà rejouée"}

    new_ev = OutboxEvent(
        aggregate_type=dlq.aggregate_type,
        aggregate_id=dlq.aggregate_id,
        event_type=dlq.event_type,
        payload=dlq.payload,
        status="pending",
    )
    db.add(new_ev)
    dlq.resolved = True
    dlq.resolved_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(new_ev)
    return {"replayed": True, "new_outbox_event_id": new_ev.id, "dlq_id": dlq.id}


@router.post("/reindex")
def trigger_reindex(
    _: Annotated[User, Depends(require_roles("admin"))],
    db: Annotated[Session, Depends(get_db)],
):
    es = get_es_client()
    try:
        result = bulk_reindex_all_properties(db, es)
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"Erreur réindexation Elasticsearch : {exc}")
    return {
        **result,
        "observability": {
            "engine": "PostgreSQL -> Elasticsearch (_bulk)",
            "duration_ms": result["duration_ms"],
            "query": "SELECT * FROM properties JOIN ... -> POST /properties/_bulk (idempotent _id=property.id)",
        },
    }


@router.get("/consistency")
def verify_consistency(db: Session = Depends(get_db)):
    es = get_es_client()
    try:
        result = check_pg_es_consistency(db, es)
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"Elasticsearch indisponible : {exc}")
    return {
        **result,
        "observability": {
            "engine": "PostgreSQL <-> Elasticsearch",
            "duration_ms": result["duration_ms"],
            "query": "Compare PG properties.id vs ES properties _id (scan)",
        },
    }
