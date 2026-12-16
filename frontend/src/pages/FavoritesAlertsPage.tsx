import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bell, CheckCheck, ExternalLink, Heart, Mail, Trash2 } from "lucide-react";
import { apiFetch, formatMad } from "../api";
import { ObservabilityBadge } from "../components/ObservabilityBadge";
import { PropertyCard } from "../components/PropertyCard";
import { ObservabilityInfo, PropertyItem } from "../types";

export const FavoritesAlertsPage: React.FC = () => {
  const [favorites, setFavorites] = useState<Array<{ property: PropertyItem }>>([]);
  const [searches, setSearches] = useState<Array<{ id: string; name: string; criteria: Record<string, unknown>; is_active: boolean; email_alerts: boolean }>>([]);
  const [alerts, setAlerts] = useState<Array<{
    id: string;
    saved_search_name: string;
    property_id: string;
    property_title: string;
    property_city: string;
    property_neighborhood: string;
    price_mad: number;
    transaction_type: string;
    is_read: boolean;
    email_sent_at: string | null;
    created_at: string;
  }>>([]);
  const [alertsObs, setAlertsObs] = useState<ObservabilityInfo | null>(null);

  const loadAll = () => {
    apiFetch<{ items: Array<{ property: PropertyItem }> }>("/api/favorites").then((r) => setFavorites(r.items)).catch(() => {});
    apiFetch<{ items: typeof searches }>("/api/saved-searches").then((r) => setSearches(r.items)).catch(() => {});
    apiFetch<{ items: typeof alerts; observability: ObservabilityInfo }>("/api/alerts")
      .then((r) => {
        setAlerts(r.items);
        setAlertsObs(r.observability);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadAll();
  }, []);

  const removeFav = async (propId: string) => {
    await apiFetch(`/api/favorites/${propId}`, { method: "DELETE" });
    loadAll();
  };

  const toggleSearch = async (id: string) => {
    await apiFetch(`/api/saved-searches/${id}/toggle`, { method: "PATCH" });
    loadAll();
  };

  const deleteSearch = async (id: string) => {
    await apiFetch(`/api/saved-searches/${id}`, { method: "DELETE" });
    loadAll();
  };

  const markAllRead = async () => {
    await apiFetch("/api/alerts/read-all", { method: "POST" });
    loadAll();
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-10">
      {/* Alerts section */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
              <Bell className="w-6 h-6 text-gold-500" /> Alertes Percolator (Temps réel, sans doublon)
            </h1>
            <div className="mt-1.5">
              <ObservabilityBadge data={alertsObs} label="Alertes" />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <a
              href="http://localhost:8025"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-navy-900 text-gold-400 text-xs font-semibold"
            >
              <Mail className="w-4 h-4" /> Ouvrir Mailpit (E-mails) <ExternalLink className="w-3.5 h-3.5" />
            </a>
            {alerts.some((a) => !a.is_read) && (
              <button
                type="button"
                onClick={markAllRead}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                <CheckCheck className="w-4 h-4" /> Tout marquer lu
              </button>
            )}
          </div>
        </div>

        {alerts.length === 0 ? (
          <div className="p-6 rounded-2xl bg-white dark:bg-navy-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-500">
            Aucune alerte déclenchée pour l&apos;instant. Lorsqu&apos;un agent publie un nouveau bien correspondant à
            une recherche sauvegardée ci-dessous, le Percolator Elasticsearch crée une alerte ici et envoie un e-mail dans Mailpit.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {alerts.map((a) => (
              <Link
                key={a.id}
                to={`/biens/${a.property_id}`}
                className={`p-4 rounded-2xl border transition block ${
                  a.is_read
                    ? "bg-white dark:bg-navy-800 border-slate-200 dark:border-slate-700"
                    : "bg-gold-500/10 border-gold-500/50"
                }`}
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-gold-600 dark:text-gold-400">{a.saved_search_name}</span>
                  {a.email_sent_at && (
                    <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                      <Mail className="w-3.5 h-3.5" /> E-mail envoyé
                    </span>
                  )}
                </div>
                <div className="mt-1 font-bold text-slate-900 dark:text-white">{a.property_title}</div>
                <div className="text-xs text-slate-500 mt-1">
                  {a.property_neighborhood}, {a.property_city} · {formatMad(a.price_mad, a.transaction_type)}
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Saved searches */}
      <section className="space-y-4">
        <h2 className="text-xl font-bold text-slate-900 dark:text-white">
          Mes recherches sauvegardées (Indexées dans ES Percolator)
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {searches.map((s) => (
            <div key={s.id} className="p-4 rounded-2xl bg-white dark:bg-navy-800 border border-slate-200 dark:border-slate-700 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="font-bold text-sm text-slate-900 dark:text-white">{s.name}</div>
                <button type="button" onClick={() => deleteSearch(s.id)} className="text-slate-400 hover:text-rose-500">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
              <pre className="text-[11px] font-mono bg-slate-50 dark:bg-navy-900 p-2 rounded-lg overflow-x-auto">
                {JSON.stringify(s.criteria)}
              </pre>
              <div className="flex items-center justify-between text-xs pt-1">
                <button
                  type="button"
                  onClick={() => toggleSearch(s.id)}
                  className={`px-2.5 py-1 rounded-full font-semibold ${
                    s.is_active ? "bg-emerald-500/15 text-emerald-600" : "bg-slate-200 text-slate-600"
                  }`}
                >
                  {s.is_active ? "Active" : "En pause"}
                </button>
                <span className="text-slate-500">{s.email_alerts ? "E-mail + In-app" : "In-app seul"}</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Favorites */}
      <section className="space-y-4">
        <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Heart className="w-5 h-5 text-rose-500" /> Mes favoris ({favorites.length})
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {favorites.map((f) => (
            <PropertyCard
              key={f.property.id}
              property={f.property}
              isFavorite
              onToggleFavorite={removeFav}
            />
          ))}
        </div>
      </section>
    </div>
  );
};
