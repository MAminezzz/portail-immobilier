import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarCheck, CheckCircle, XCircle } from "lucide-react";
import { apiFetch } from "../api";
import { ObservabilityBadge } from "../components/ObservabilityBadge";
import { useAuth } from "../context/AuthContext";
import { ObservabilityInfo } from "../types";

export const VisitsPage: React.FC = () => {
  const { user } = useAuth();
  const [visits, setVisits] = useState<Array<{
    id: string;
    property_id: string;
    property_title: string;
    property_city: string;
    property_neighborhood: string;
    agent_name: string;
    client_name: string;
    scheduled_start: string;
    scheduled_end: string;
    status: string;
    notes: string | null;
  }>>([]);
  const [obs, setObs] = useState<ObservabilityInfo | null>(null);

  const loadVisits = () => {
    apiFetch<{ items: typeof visits; observability: ObservabilityInfo }>("/api/visits")
      .then((res) => {
        setVisits(res.items);
        setObs(res.observability);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadVisits();
  }, []);

  const changeStatus = async (visitId: string, status: string) => {
    await apiFetch(`/api/visits/${visitId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
    loadVisits();
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
          <CalendarCheck className="w-6 h-6 text-gold-500" /> Agenda des visites
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Intégrité garantie par les contraintes d&apos;exclusion PostgreSQL GiST (aucun créneau en double).
        </p>
        <div className="mt-2">
          <ObservabilityBadge data={obs} label="Visites" />
        </div>
      </div>

      <div className="space-y-3">
        {visits.map((v) => (
          <div
            key={v.id}
            className="p-4 rounded-2xl bg-white dark:bg-navy-800 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-4"
          >
            <div>
              <Link to={`/biens/${v.property_id}`} className="font-bold text-slate-900 dark:text-white hover:text-gold-500">
                {v.property_title}
              </Link>
              <div className="text-xs text-slate-500 mt-0.5">
                {v.property_neighborhood}, {v.property_city} · Agent : {v.agent_name} · Client : {v.client_name}
              </div>
              <div className="text-xs font-mono text-gold-600 dark:text-gold-400 mt-1">
                {new Date(v.scheduled_start).toLocaleString("fr-FR")} →{" "}
                {new Date(v.scheduled_end).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="px-3 py-1 rounded-full text-xs font-semibold capitalize bg-slate-100 dark:bg-navy-900">
                {v.status}
              </span>
              {user && (user.role === "agent" || user.role === "admin") && v.status === "planifiee" && (
                <button
                  type="button"
                  onClick={() => changeStatus(v.id, "confirmee")}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                >
                  <CheckCircle className="w-3.5 h-3.5" /> Confirmer
                </button>
              )}
              {user && (user.role === "agent" || user.role === "admin") && v.status === "confirmee" && (
                <button
                  type="button"
                  onClick={() => changeStatus(v.id, "terminee")}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-navy-900 text-gold-400 text-xs font-semibold"
                >
                  Terminer
                </button>
              )}
              {(v.status === "planifiee" || v.status === "confirmee") && (
                <button
                  type="button"
                  onClick={() => changeStatus(v.id, "annulee")}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-500/15 text-rose-600 text-xs font-semibold"
                >
                  <XCircle className="w-3.5 h-3.5" /> Annuler
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
