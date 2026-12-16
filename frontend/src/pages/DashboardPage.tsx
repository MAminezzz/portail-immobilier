import React, { useEffect, useState } from "react";
import { BarChart3 } from "lucide-react";
import { apiFetch } from "../api";
import { ObservabilityBadge } from "../components/ObservabilityBadge";
import { ObservabilityInfo } from "../types";

interface AnalyticsSection {
  total: number;
  avg_price_m2: number;
  avg_price_mad: number;
  cities: Array<{ city: string; count: number; avg_price_m2: number; median_price_m2: number }>;
  neighborhoods: Array<{
    city: string;
    neighborhood: string;
    count: number;
    avg_price_m2: number;
    min_price_m2: number;
    max_price_m2: number;
    avg_surface: number;
  }>;
}

export const DashboardPage: React.FC = () => {
  const [city, setCity] = useState("");
  const [data, setData] = useState<{
    vente: AnalyticsSection;
    location: AnalyticsSection;
    observability: ObservabilityInfo;
  } | null>(null);

  useEffect(() => {
    const q = city ? `?city=${encodeURIComponent(city)}` : "";
    apiFetch<NonNullable<typeof data>>(`/api/analytics/price-per-m2${q}`).then(setData).catch(() => {});
  }, [city]);

  const maxVenteCity = Math.max(...(data?.vente.cities.map((c) => c.avg_price_m2) || [1]));
  const maxLocCity = Math.max(...(data?.location.cities.map((c) => c.avg_price_m2) || [1]));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
            <BarChart3 className="w-7 h-7 text-gold-500" /> Tableau de bord — Prix au m² par quartier (MAD)
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Agrégations Elasticsearch temps réel séparant strictement <strong>Vente</strong> et <strong>Location</strong>.
          </p>
          <div className="mt-2">
            <ObservabilityBadge data={data?.observability} label="Agrégations ES" />
          </div>
        </div>

        <select
          value={city}
          onChange={(e) => setCity(e.target.value)}
          className="px-4 py-2.5 rounded-xl bg-white dark:bg-navy-800 border border-slate-200 dark:border-slate-700 text-sm font-medium"
        >
          <option value="">Toutes les villes du Maroc</option>
          {["Casablanca", "Rabat", "Marrakech", "Tanger", "Agadir", "Fès", "Meknès", "Tétouan"].map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
      </div>

      {data && (
        <>
          {/* KPI split Vente vs Location */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-6 rounded-2xl bg-navy-900 text-white border border-gold-500/30 shadow-lg">
              <div className="text-xs uppercase tracking-widest text-gold-400 font-bold">Marché Vente</div>
              <div className="mt-2 text-3xl font-extrabold">
                {Math.round(data.vente.avg_price_m2).toLocaleString("fr-MA")} MAD/m²
              </div>
              <div className="mt-1 text-xs text-slate-300">
                {data.vente.total.toLocaleString("fr-MA")} biens disponibles · Prix moyen :{" "}
                {Math.round(data.vente.avg_price_mad).toLocaleString("fr-MA")} MAD
              </div>

              <div className="mt-5 space-y-2.5">
                {data.vente.cities.map((c) => (
                  <div key={c.city} className="text-xs">
                    <div className="flex justify-between mb-1">
                      <span>{c.city} ({c.count})</span>
                      <span className="font-mono font-bold text-gold-400">
                        {Math.round(c.avg_price_m2).toLocaleString("fr-MA")} MAD/m²
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full bg-gold-500 rounded-full"
                        style={{ width: `${Math.round((c.avg_price_m2 / maxVenteCity) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-6 rounded-2xl bg-white dark:bg-navy-800 border border-slate-200 dark:border-slate-700 shadow-lg">
              <div className="text-xs uppercase tracking-widest text-emerald-600 dark:text-emerald-400 font-bold">
                Marché Location (Mensuel)
              </div>
              <div className="mt-2 text-3xl font-extrabold text-slate-900 dark:text-white">
                {Math.round(data.location.avg_price_m2).toLocaleString("fr-MA")} MAD/m²/mois
              </div>
              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {data.location.total.toLocaleString("fr-MA")} biens disponibles · Loyer moyen :{" "}
                {Math.round(data.location.avg_price_mad).toLocaleString("fr-MA")} MAD/mois
              </div>

              <div className="mt-5 space-y-2.5">
                {data.location.cities.map((c) => (
                  <div key={c.city} className="text-xs">
                    <div className="flex justify-between mb-1">
                      <span>{c.city} ({c.count})</span>
                      <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                        {Math.round(c.avg_price_m2).toLocaleString("fr-MA")} MAD/m²
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-200 dark:bg-navy-900 overflow-hidden">
                      <div
                        className="h-full bg-emerald-500 rounded-full"
                        style={{ width: `${Math.round((c.avg_price_m2 / maxLocCity) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Neighborhood tables separated */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="p-5 rounded-2xl bg-white dark:bg-navy-800 border border-slate-200 dark:border-slate-700 overflow-x-auto">
              <h2 className="font-bold text-slate-900 dark:text-white mb-4">Détail par quartier — Vente (MAD/m²)</h2>
              <table className="w-full text-xs text-left">
                <thead className="border-b border-slate-200 dark:border-slate-700 text-slate-500">
                  <tr>
                    <th className="py-2">Quartier</th>
                    <th className="py-2">Ville</th>
                    <th className="py-2 text-right">Biens</th>
                    <th className="py-2 text-right">Moyenne/m²</th>
                    <th className="py-2 text-right">Surf. moy.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60">
                  {data.vente.neighborhoods.map((n) => (
                    <tr key={`${n.city}-${n.neighborhood}`}>
                      <td className="py-2 font-semibold">{n.neighborhood}</td>
                      <td className="py-2 text-slate-500">{n.city}</td>
                      <td className="py-2 text-right font-mono">{n.count}</td>
                      <td className="py-2 text-right font-mono font-bold text-gold-600 dark:text-gold-400">
                        {Math.round(n.avg_price_m2).toLocaleString("fr-MA")}
                      </td>
                      <td className="py-2 text-right font-mono">{n.avg_surface} m²</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="p-5 rounded-2xl bg-white dark:bg-navy-800 border border-slate-200 dark:border-slate-700 overflow-x-auto">
              <h2 className="font-bold text-slate-900 dark:text-white mb-4">Détail par quartier — Location (MAD/m²/mois)</h2>
              <table className="w-full text-xs text-left">
                <thead className="border-b border-slate-200 dark:border-slate-700 text-slate-500">
                  <tr>
                    <th className="py-2">Quartier</th>
                    <th className="py-2">Ville</th>
                    <th className="py-2 text-right">Biens</th>
                    <th className="py-2 text-right">Moyenne/m²</th>
                    <th className="py-2 text-right">Surf. moy.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60">
                  {data.location.neighborhoods.map((n) => (
                    <tr key={`${n.city}-${n.neighborhood}`}>
                      <td className="py-2 font-semibold">{n.neighborhood}</td>
                      <td className="py-2 text-slate-500">{n.city}</td>
                      <td className="py-2 text-right font-mono">{n.count}</td>
                      <td className="py-2 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">
                        {Math.round(n.avg_price_m2).toLocaleString("fr-MA")}
                      </td>
                      <td className="py-2 text-right font-mono">{n.avg_surface} m²</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
