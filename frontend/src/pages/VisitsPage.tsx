import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  BellRing,
  Building2,
  CalendarCheck,
  CheckCheck,
  CheckCircle2,
  Clock,
  Mail,
  MapPin,
  Phone,
  UserCheck,
  XCircle,
} from "lucide-react";
import { apiFetch, assetUrl, formatMad } from "../api";
import { useAuth } from "../context/AuthContext";

interface VisitItem {
  id: string;
  property_id: string;
  property_title: string;
  property_city: string;
  property_neighborhood: string;
  property_address?: string;
  property_price_mad?: number;
  property_transaction_type?: string;
  property_image?: string;
  agent_name: string;
  agent_phone?: string | null;
  agent_email?: string | null;
  agency_name?: string;
  client_name: string;
  client_email?: string;
  scheduled_start: string;
  scheduled_end: string;
  status: string;
  notes: string | null;
}

const STATUS_META: Record<
  string,
  { label: string; badgeClass: string; borderClass: string; step: number }
> = {
  planifiee: {
    label: "En attente de confirmation",
    badgeClass: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/40",
    borderClass: "border-amber-500/35",
    step: 1,
  },
  confirmee: {
    label: "Confirmée par votre conseiller",
    badgeClass: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40",
    borderClass: "border-emerald-500/50",
    step: 2,
  },
  terminee: {
    label: "Visite effectuée",
    badgeClass: "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/40",
    borderClass: "border-ivory-300 dark:border-gold-500/20",
    step: 3,
  },
  annulee: {
    label: "Annulée",
    badgeClass: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/40",
    borderClass: "border-ivory-300 dark:border-slate-700 opacity-75",
    step: 0,
  },
};

export const VisitsPage: React.FC = () => {
  const { user } = useAuth();
  const [visits, setVisits] = useState<VisitItem[]>([]);
  const [visitNotifs, setVisitNotifs] = useState<
    Array<{
      id: string;
      kind: string;
      title: string;
      message: string;
      email_sent_at: string | null;
      is_read: boolean;
    }>
  >([]);
  const [filter, setFilter] = useState<"all" | "confirmee" | "planifiee" | "history">("all");
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const loadVisits = () => {
    apiFetch<{ items: VisitItem[] }>("/api/visits")
      .then((res) => setVisits(res.items))
      .catch(() => {});
    apiFetch<{ notifications?: typeof visitNotifs }>("/api/alerts")
      .then((res) => {
        const list = (res.notifications || []).filter((n) => n.kind.startsWith("visit_") && !n.is_read);
        setVisitNotifs(list);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadVisits();
  }, []);

  const markVisitNotifRead = async (notifId: string) => {
    await apiFetch(`/api/alerts/notifications/${notifId}/read`, { method: "PATCH" }).catch(() => {});
    window.dispatchEvent(new Event("atlas-notifications-updated"));
    loadVisits();
  };

  const changeStatus = async (visitId: string, status: string) => {
    setFeedback(null);
    try {
      await apiFetch(`/api/visits/${visitId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      setFeedback({
        type: "ok",
        text:
          status === "confirmee"
            ? "Visite confirmée. Le client a reçu une notification dans son espace et un e-mail de confirmation."
            : status === "annulee"
              ? "Visite annulée. Le client a été notifié dans son interface et par e-mail."
              : "Visite marquée comme effectuée.",
      });
      window.dispatchEvent(new Event("atlas-notifications-updated"));
      loadVisits();
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Impossible de mettre à jour la visite.",
      });
    }
  };

  const counts = useMemo(
    () => ({
      all: visits.length,
      confirmee: visits.filter((v) => v.status === "confirmee").length,
      planifiee: visits.filter((v) => v.status === "planifiee").length,
      history: visits.filter((v) => v.status === "terminee" || v.status === "annulee").length,
    }),
    [visits]
  );

  const filteredVisits = useMemo(() => {
    if (filter === "all") return visits;
    if (filter === "history") return visits.filter((v) => v.status === "terminee" || v.status === "annulee");
    return visits.filter((v) => v.status === filter);
  }, [visits, filter]);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Header + Live Counters */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="text-xs font-semibold uppercase tracking-[0.2em] text-gold-600 dark:text-gold-400">
            Rendez-vous immobiliers
          </span>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-navy-900 dark:text-white flex items-center gap-2.5">
            <CalendarCheck className="w-6 h-6 text-gold-500" /> Agenda des visites
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Suivez l&apos;avancement de vos visites privées, confirmations conseiller et coordonnées sur place.
          </p>
        </div>
        <Link
          to="/recherche"
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-navy-900 dark:bg-gold-500 text-gold-300 dark:text-navy-950 text-xs font-bold shadow hover:opacity-95 transition"
        >
          Explorer les biens <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { key: "all", label: "Total visites", val: counts.all, accent: "text-navy-900 dark:text-white" },
          { key: "confirmee", label: "Confirmées", val: counts.confirmee, accent: "text-emerald-600 dark:text-emerald-400" },
          { key: "planifiee", label: "En attente", val: counts.planifiee, accent: "text-amber-600 dark:text-amber-400" },
          { key: "history", label: "Historique", val: counts.history, accent: "text-slate-500 dark:text-slate-300" },
        ].map((card) => (
          <button
            key={card.key}
            type="button"
            onClick={() => setFilter(card.key as typeof filter)}
            className={`text-left p-4 rounded-2xl border transition cursor-pointer ${
              filter === card.key
                ? "bg-navy-900 text-white border-gold-500 shadow-md"
                : "bg-ivory-50 dark:bg-navy-800 border-ivory-300 dark:border-gold-500/20 hover:border-gold-500/60"
            }`}
          >
            <div className={`text-2xl font-display font-extrabold ${filter === card.key ? "text-gold-400" : card.accent}`}>
              {card.val}
            </div>
            <div className={`text-xs mt-0.5 ${filter === card.key ? "text-slate-200" : "text-slate-500 dark:text-slate-400"}`}>
              {card.label}
            </div>
          </button>
        ))}
      </div>

      {feedback && (
        <div
          role="status"
          className={`p-3.5 rounded-xl border text-xs font-medium ${
            feedback.type === "ok"
              ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-800 dark:text-emerald-300"
              : "bg-rose-500/15 border-rose-500/40 text-rose-700 dark:text-rose-300"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {visitNotifs.length > 0 && (
        <div className="space-y-2.5">
          {visitNotifs.map((n) => (
            <div
              key={n.id}
              className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                n.kind === "visit_cancelled"
                  ? "bg-rose-500/10 border-rose-500/45 text-rose-900 dark:text-rose-200"
                  : n.kind === "visit_confirmed"
                    ? "bg-emerald-500/10 border-emerald-500/45 text-emerald-900 dark:text-emerald-200"
                    : "bg-gold-500/10 border-gold-500/45 text-navy-900 dark:text-gold-200"
              }`}
            >
              <div className="flex items-start gap-2.5 text-xs">
                <BellRing className="w-4 h-4 mt-0.5 shrink-0" />
                <div>
                  <div className="font-bold">{n.title}</div>
                  <div className="opacity-90 mt-0.5">{n.message}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => markVisitNotifRead(n.id)}
                className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white/80 dark:bg-navy-900/70 border border-black/10 dark:border-white/15 text-[11px] font-bold cursor-pointer hover:opacity-90"
              >
                <CheckCheck className="w-3.5 h-3.5" /> Marquer lu
              </button>
            </div>
          ))}
        </div>
      )}

      {filteredVisits.length === 0 ? (
        <div className="p-8 rounded-2xl bg-ivory-50 dark:bg-navy-800 border border-ivory-300 dark:border-gold-500/20 text-center space-y-3">
          <CalendarCheck className="w-10 h-10 mx-auto text-gold-500/70" />
          <div className="font-display font-bold text-lg text-navy-900 dark:text-white">
            Aucune visite dans cette catégorie
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Sélectionnez un bien qui vous plaît et réservez un créneau horaire avec son conseiller dédié.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredVisits.map((v) => {
            const meta = STATUS_META[v.status] || STATUS_META.planifiee;
            const startDt = new Date(v.scheduled_start);
            const endDt = new Date(v.scheduled_end);
            return (
              <div
                key={v.id}
                className={`p-5 rounded-2xl bg-ivory-50 dark:bg-navy-800 border ${meta.borderClass} shadow-sm transition hover:shadow-md`}
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                  {/* Left: Property Photo + Details */}
                  <div className="flex items-start gap-4 min-w-0">
                    <Link to={`/biens/${v.property_id}`} className="shrink-0 group">
                      <img
                        src={assetUrl(v.property_image || "/images/hero-villa-anfa.jpg")}
                        alt={v.property_title}
                        className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl object-cover border border-ivory-300 dark:border-gold-500/20 group-hover:scale-[1.03] transition"
                      />
                    </Link>
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${meta.badgeClass}`}>
                          {v.status === "confirmee" ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Clock className="w-3.5 h-3.5" />}
                          {meta.label}
                        </span>
                        {v.property_price_mad && v.property_transaction_type && (
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-navy-900 text-gold-300">
                            {formatMad(v.property_price_mad, v.property_transaction_type)}
                          </span>
                        )}
                      </div>

                      <Link
                        to={`/biens/${v.property_id}`}
                        className="font-display font-bold text-lg text-navy-900 dark:text-white hover:text-gold-600 dark:hover:text-gold-400 block truncate"
                      >
                        {v.property_title}
                      </Link>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-gold-500" />
                          {v.property_address || `${v.property_neighborhood}, ${v.property_city}`}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <UserCheck className="w-3.5 h-3.5 text-gold-500" />
                          Conseiller : <strong className="font-semibold">{v.agent_name}</strong>
                        </span>
                        {v.agency_name && (
                          <span className="inline-flex items-center gap-1 text-slate-500">
                            <Building2 className="w-3.5 h-3.5 text-gold-500" />
                            {v.agency_name}
                          </span>
                        )}
                      </div>

                      {(v.agent_phone || v.agent_email || (user?.role !== "client" && v.client_name)) && (
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                          {v.agent_phone && (
                            <span className="inline-flex items-center gap-1">
                              <Phone className="w-3 h-3 text-gold-500" /> {v.agent_phone}
                            </span>
                          )}
                          {v.agent_email && (
                            <span className="inline-flex items-center gap-1">
                              <Mail className="w-3 h-3 text-gold-500" /> {v.agent_email}
                            </span>
                          )}
                          {user?.role !== "client" && (
                            <span>
                              Client : <strong className="text-slate-700 dark:text-slate-200">{v.client_name}</strong>
                              {v.client_email ? ` (${v.client_email})` : ""}
                            </span>
                          )}
                        </div>
                      )}

                      {v.notes && (
                        <p className="text-xs italic text-slate-500 dark:text-slate-400 pt-0.5">
                          « {v.notes} »
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Right: Date Card + Progress + Actions */}
                  <div className="flex flex-col sm:flex-row lg:flex-col items-start sm:items-center lg:items-end justify-between gap-3 shrink-0">
                    <div className="px-4 py-2.5 rounded-xl bg-white dark:bg-navy-900 border border-ivory-300 dark:border-gold-500/20 text-left lg:text-right">
                      <div className="text-[11px] uppercase tracking-wider font-semibold text-gold-600 dark:text-gold-400">
                        {startDt.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
                      </div>
                      <div className="font-mono text-sm font-bold text-navy-900 dark:text-white mt-0.5">
                        {startDt.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })} →{" "}
                        {endDt.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}
                      </div>
                    </div>

                    {v.status !== "annulee" && (
                      <div className="flex items-center gap-1.5 text-[10px] font-semibold">
                        <span className={`px-2 py-0.5 rounded-full ${meta.step >= 1 ? "bg-gold-500/20 text-gold-700 dark:text-gold-300" : "bg-slate-200 text-slate-400"}`}>
                          1. Demandée
                        </span>
                        <span className="text-slate-400">→</span>
                        <span className={`px-2 py-0.5 rounded-full ${meta.step >= 2 ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300" : "bg-slate-200/70 dark:bg-navy-900 text-slate-400"}`}>
                          2. Confirmée
                        </span>
                        <span className="text-slate-400">→</span>
                        <span className={`px-2 py-0.5 rounded-full ${meta.step >= 3 ? "bg-sky-500/20 text-sky-700 dark:text-sky-300" : "bg-slate-200/70 dark:bg-navy-900 text-slate-400"}`}>
                          3. Effectuée
                        </span>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      {user && (user.role === "agent" || user.role === "admin") && v.status === "planifiee" && (
                        <button
                          type="button"
                          onClick={() => changeStatus(v.id, "confirmee")}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer shadow-sm"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Accepter & Confirmer
                        </button>
                      )}
                      {user && (user.role === "agent" || user.role === "admin") && v.status === "confirmee" && (
                        <button
                          type="button"
                          onClick={() => changeStatus(v.id, "terminee")}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-navy-900 text-gold-300 text-xs font-semibold cursor-pointer"
                        >
                          Marquer effectuée
                        </button>
                      )}
                      {(v.status === "planifiee" || v.status === "confirmee") && (
                        <button
                          type="button"
                          onClick={() => changeStatus(v.id, "annulee")}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-600 text-xs font-semibold cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Annuler
                        </button>
                      )}
                      <Link
                        to={`/biens/${v.property_id}`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700 text-xs font-semibold hover:border-gold-500 transition"
                      >
                        Fiche bien <ArrowRight className="w-3 h-3 text-gold-500" />
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
