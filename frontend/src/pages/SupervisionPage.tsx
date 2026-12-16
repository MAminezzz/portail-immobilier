import React, { useEffect, useState } from "react";
import { Activity, AlertTriangle, CheckCircle2, Play, RefreshCw, ShieldCheck, XCircle } from "lucide-react";
import { apiFetch } from "../api";
import { ObservabilityBadge } from "../components/ObservabilityBadge";
import { useAuth } from "../context/AuthContext";
import { ObservabilityInfo } from "../types";

export const SupervisionPage: React.FC = () => {
  const { user } = useAuth();
  const [status, setStatus] = useState<{
    postgres: { healthy: boolean; properties_count: number };
    elasticsearch: { healthy: boolean; cluster_status: string; properties_count: number; percolators_count: number; error?: string | null };
    worker: { status: string; reachable: boolean; processed_total?: number; retried_total?: number; dead_lettered_total?: number; alerts_triggered_total?: number; last_poll_at?: string; last_error?: string | null };
    outbox: { pending: number; processing: number; processed: number; failed: number; oldest_pending_age_sec: number };
    dead_letters: { unresolved: number; total: number };
    sync_delta: number | null;
    observability: ObservabilityInfo;
  } | null>(null);

  const [dlq, setDlq] = useState<Array<{
    id: number;
    aggregate_id: string;
    event_type: string;
    error_message: string;
    retry_count: number;
    resolved: boolean;
    created_at: string;
  }>>([]);

  const [outboxEvents, setOutboxEvents] = useState<Array<{
    id: number;
    aggregate_id: string;
    event_type: string;
    status: string;
    retry_count: number;
    last_error: string | null;
    created_at: string;
  }>>([]);

  const [consistency, setConsistency] = useState<{
    in_sync: boolean;
    pg_count: number;
    es_count: number;
    missing_in_es_count: number;
    extra_in_es_count: number;
    observability: ObservabilityInfo;
  } | null>(null);

  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refreshAll = () => {
    apiFetch<NonNullable<typeof status>>("/api/supervision/status").then(setStatus).catch(() => {});
    apiFetch<{ items: typeof dlq }>("/api/supervision/dead-letters").then((r) => setDlq(r.items)).catch(() => {});
    apiFetch<{ items: typeof outboxEvents }>("/api/supervision/outbox").then((r) => setOutboxEvents(r.items)).catch(() => {});
  };

  useEffect(() => {
    refreshAll();
    const timer = setInterval(refreshAll, 5000);
    return () => clearInterval(timer);
  }, []);

  const checkConsistency = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await apiFetch<NonNullable<typeof consistency>>("/api/supervision/consistency");
      setConsistency(res);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Erreur de contrôle");
    } finally {
      setBusy(false);
    }
  };

  const triggerReindex = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await apiFetch<{ indexed: number; percolators_synced: number; duration_ms: number }>("/api/supervision/reindex", {
        method: "POST",
      });
      setMsg(`Réindexation complète terminée : ${res.indexed} biens et ${res.percolators_synced} percolators synchronisés en ${res.duration_ms} ms.`);
      refreshAll();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Erreur (rôle Admin requis)");
    } finally {
      setBusy(false);
    }
  };

  const replayDlq = async (id: number) => {
    try {
      await apiFetch(`/api/supervision/dead-letters/${id}/replay`, { method: "POST" });
      setMsg(`Dead-letter #${id} réinjectée dans outbox_events pour retraitement.`);
      refreshAll();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Connexion Agent/Admin requise pour rejouer");
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
            <Activity className="w-7 h-7 text-gold-500" /> Supervision &amp; Résilience PG ↔ ES
          </h1>
          <div className="mt-2">
            <ObservabilityBadge data={status?.observability} label="Supervision live" />
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={refreshAll}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
          >
            <RefreshCw className="w-4 h-4" /> Actualiser
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={checkConsistency}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-navy-900 text-white text-xs font-semibold hover:opacity-90"
          >
            <ShieldCheck className="w-4 h-4 text-gold-400" /> Contrôle de cohérence
          </button>
          {user?.role === "admin" && (
            <button
              type="button"
              disabled={busy}
              onClick={triggerReindex}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gold-500 hover:bg-gold-400 text-navy-950 text-xs font-bold"
            >
              <Play className="w-4 h-4" /> Réindexer tout (_bulk)
            </button>
          )}
        </div>
      </div>

      {msg && (
        <div className="p-4 rounded-xl bg-sky-500/15 border border-sky-500/40 text-sky-800 dark:text-sky-200 text-sm">
          {msg}
        </div>
      )}

      {status && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-5 rounded-2xl bg-white dark:bg-navy-800 border border-slate-200 dark:border-slate-700">
            <div className="flex items-center justify-between text-sm font-bold">
              <span>PostgreSQL + PostGIS</span>
              {status.postgres.healthy ? <CheckCircle2 className="w-5 h-5 text-emerald-500" /> : <XCircle className="w-5 h-5 text-rose-500" />}
            </div>
            <div className="mt-3 text-2xl font-extrabold font-mono">{status.postgres.properties_count.toLocaleString("fr-MA")}</div>
            <div className="text-xs text-slate-500">Biens dans PG (port 5434)</div>
          </div>

          <div className="p-5 rounded-2xl bg-white dark:bg-navy-800 border border-slate-200 dark:border-slate-700">
            <div className="flex items-center justify-between text-sm font-bold">
              <span>Elasticsearch ({status.elasticsearch.cluster_status})</span>
              {status.elasticsearch.healthy ? <CheckCircle2 className="w-5 h-5 text-emerald-500" /> : <XCircle className="w-5 h-5 text-rose-500" />}
            </div>
            <div className="mt-3 text-2xl font-extrabold font-mono">{status.elasticsearch.properties_count.toLocaleString("fr-MA")}</div>
            <div className="text-xs text-slate-500">
              Docs ES · {status.elasticsearch.percolators_count} percolators · Écart : {status.sync_delta ?? "N/A"}
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-white dark:bg-navy-800 border border-slate-200 dark:border-slate-700">
            <div className="flex items-center justify-between text-sm font-bold">
              <span>Worker Outbox</span>
              {status.worker.reachable ? <CheckCircle2 className="w-5 h-5 text-emerald-500" /> : <AlertTriangle className="w-5 h-5 text-amber-500" />}
            </div>
            <div className="mt-3 text-2xl font-extrabold font-mono">{status.outbox.pending} en attente</div>
            <div className="text-xs text-slate-500">
              Traités : {status.outbox.processed} · Lag max : {status.outbox.oldest_pending_age_sec}s
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-white dark:bg-navy-800 border border-slate-200 dark:border-slate-700">
            <div className="flex items-center justify-between text-sm font-bold">
              <span>Dead-Letter Queue (DLQ)</span>
              {status.dead_letters.unresolved === 0 ? <CheckCircle2 className="w-5 h-5 text-emerald-500" /> : <AlertTriangle className="w-5 h-5 text-rose-500" />}
            </div>
            <div className="mt-3 text-2xl font-extrabold font-mono">{status.dead_letters.unresolved} non résolues</div>
            <div className="text-xs text-slate-500">Total historique : {status.dead_letters.total}</div>
          </div>
        </div>
      )}

      {consistency && (
        <div className="p-5 rounded-2xl bg-white dark:bg-navy-800 border border-gold-500/40 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-bold text-slate-900 dark:text-white">
              Résultat du contrôle de cohérence PG ↔ ES :{" "}
              <span className={consistency.in_sync ? "text-emerald-500" : "text-rose-500"}>
                {consistency.in_sync ? "100% COHÉRENT" : "ÉCART DÉTECTÉ"}
              </span>
            </h2>
            <ObservabilityBadge data={consistency.observability} label="Scan IDs" />
          </div>
          <div className="text-xs font-mono text-slate-600 dark:text-slate-300">
            PG={consistency.pg_count} | ES={consistency.es_count} | Manquants dans ES={consistency.missing_in_es_count} | Orphelins dans ES={consistency.extra_in_es_count}
          </div>
        </div>
      )}

      {/* Dead letters table */}
      <div className="p-5 rounded-2xl bg-white dark:bg-navy-800 border border-slate-200 dark:border-slate-700 space-y-3 overflow-x-auto">
        <h2 className="font-bold text-lg text-slate-900 dark:text-white">File des échecs (sync_dead_letters)</h2>
        {dlq.length === 0 ? (
          <p className="text-xs text-slate-500">Aucune erreur permanente dans la file des échecs.</p>
        ) : (
          <table className="w-full text-xs text-left">
            <thead className="border-b border-slate-200 dark:border-slate-700 text-slate-500">
              <tr>
                <th className="py-2">ID</th>
                <th className="py-2">Bien UUID</th>
                <th className="py-2">Type</th>
                <th className="py-2">Retries</th>
                <th className="py-2">Erreur</th>
                <th className="py-2">Statut</th>
                <th className="py-2">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60">
              {dlq.map((d) => (
                <tr key={d.id}>
                  <td className="py-2 font-mono">#{d.id}</td>
                  <td className="py-2 font-mono">{d.aggregate_id.slice(0, 8)}...</td>
                  <td className="py-2">{d.event_type}</td>
                  <td className="py-2 font-mono">{d.retry_count}</td>
                  <td className="py-2 max-w-md truncate text-rose-500">{d.error_message}</td>
                  <td className="py-2">{d.resolved ? "Résolue" : "En échec"}</td>
                  <td className="py-2">
                    {!d.resolved && (
                      <button
                        type="button"
                        onClick={() => replayDlq(d.id)}
                        className="px-2.5 py-1 rounded-lg bg-gold-500 text-navy-950 font-semibold"
                      >
                        Rejouer
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Recent outbox events */}
      <div className="p-5 rounded-2xl bg-white dark:bg-navy-800 border border-slate-200 dark:border-slate-700 space-y-3 overflow-x-auto">
        <h2 className="font-bold text-lg text-slate-900 dark:text-white">Derniers événements Outbox</h2>
        {outboxEvents.length === 0 ? (
          <p className="text-xs text-slate-500">Aucun événement récent dans outbox_events (créez/modifiez un bien pour observer le flux).</p>
        ) : (
          <table className="w-full text-xs text-left">
            <thead className="border-b border-slate-200 dark:border-slate-700 text-slate-500">
              <tr>
                <th className="py-2">ID</th>
                <th className="py-2">UUID</th>
                <th className="py-2">Événement</th>
                <th className="py-2">Statut</th>
                <th className="py-2">Retries</th>
                <th className="py-2">Erreur</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60">
              {outboxEvents.map((ev) => (
                <tr key={ev.id}>
                  <td className="py-2 font-mono">#{ev.id}</td>
                  <td className="py-2 font-mono">{ev.aggregate_id.slice(0, 8)}...</td>
                  <td className="py-2">{ev.event_type}</td>
                  <td className="py-2 font-semibold">{ev.status}</td>
                  <td className="py-2 font-mono">{ev.retry_count}</td>
                  <td className="py-2 max-w-md truncate text-rose-500">{ev.last_error || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
