import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarCheck, CheckCircle, XCircle } from "lucide-react";
import { apiFetch } from "../api";
import { useAuth } from "../context/AuthContext";

export const VisitsPage: React.FC = () => {
  const { user } = useAuth();
  const [visits, setVisits] = useState<
    Array<{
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
    }>
  >([]);

  const loadVisits = () => {
    apiFetch<{ items: typeof visits }>("/api/visits")
      .then((res) => {
        setVisits(res.items);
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
        <span className="text-xs font-semibold uppercase tracking-[0.2em] text-gold-600 dark:text-gold-400">
          Rendez-vous immobiliers
        </span>
        <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-navy-900 dark:text-white flex items-center gap-2.5">
          <CalendarCheck className="w-6 h-6 text-gold-500" /> Agenda des visites
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Suivez et confirmez vos rendez-vous de visite immobilière en temps réel.
        </p>
      </div>

      {visits.length === 0 ? (
        <div className="p-6 rounded-2xl bg-ivory-50 dark:bg-navy-800 border border-ivory-300 dark:border-gold-500/20 text-sm text-slate-600 dark:text-slate-300">
          Aucune visite planifiée pour le moment.
        </div>
      ) : (
        <div className="space-y-3">
          {visits.map((v) => (
            <div
              key={v.id}
              className="p-4 rounded-2xl bg-ivory-50 dark:bg-navy-800 border border-ivory-300 dark:border-gold-500/20 flex flex-wrap items-center justify-between gap-4 shadow-sm"
            >
              <div>
                <Link
                  to={`/biens/${v.property_id}`}
                  className="font-display font-bold text-base text-navy-900 dark:text-white hover:text-gold-600 dark:hover:text-gold-400"
                >
                  {v.property_title}
                </Link>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {v.property_neighborhood}, {v.property_city} · Agent : {v.agent_name} · Client : {v.client_name}
                </div>
                <div className="text-xs font-mono text-gold-600 dark:text-gold-400 mt-1">
                  {new Date(v.scheduled_start).toLocaleString("fr-FR")} →{" "}
                  {new Date(v.scheduled_end).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="px-3 py-1 rounded-full text-xs font-semibold capitalize bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700">
                  {v.status}
                </span>
                {user && (user.role === "agent" || user.role === "admin") && v.status === "planifiee" && (
                  <button
                    type="button"
                    onClick={() => changeStatus(v.id, "confirmee")}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
                  >
                    <CheckCircle className="w-3.5 h-3.5" /> Confirmer
                  </button>
                )}
                {user && (user.role === "agent" || user.role === "admin") && v.status === "confirmee" && (
                  <button
                    type="button"
                    onClick={() => changeStatus(v.id, "terminee")}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-navy-900 text-gold-300 text-xs font-semibold cursor-pointer"
                  >
                    Terminer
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
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
