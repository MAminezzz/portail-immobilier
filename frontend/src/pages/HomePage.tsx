import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Building, Database, MapPin, Search, Shield, Sparkles, Zap } from "lucide-react";
import { apiFetch } from "../api";
import { ObservabilityBadge } from "../components/ObservabilityBadge";
import { PropertyCard } from "../components/PropertyCard";
import { ObservabilityInfo, PropertyItem, SearchResponse } from "../types";

export const HomePage: React.FC = () => {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [city, setCity] = useState("");
  const [txType, setTxType] = useState("");
  const [maxPrice, setMaxPrice] = useState("");

  const [featured, setFeatured] = useState<PropertyItem[]>([]);
  const [searchObs, setSearchObs] = useState<ObservabilityInfo | null>(null);
  const [overview, setOverview] = useState<{ counts: Record<string, number>; observability: ObservabilityInfo } | null>(null);
  const [cityStats, setCityStats] = useState<{
    vente: Array<{ city: string; count: number; avg_price_m2: number }>;
    location: Array<{ city: string; count: number; avg_price_m2: number }>;
  } | null>(null);

  useEffect(() => {
    apiFetch<SearchResponse>("/api/properties/search", {
      method: "POST",
      body: JSON.stringify({ page: 1, page_size: 6, sort_by: "newest" }),
    })
      .then((res) => {
        setFeatured(res.items);
        setSearchObs(res.observability);
      })
      .catch(() => {});

    apiFetch<{ counts: Record<string, number>; observability: ObservabilityInfo }>("/api/analytics/overview")
      .then(setOverview)
      .catch(() => {});

    apiFetch<{
      vente: { cities: Array<{ city: string; count: number; avg_price_m2: number }> };
      location: { cities: Array<{ city: string; count: number; avg_price_m2: number }> };
    }>("/api/analytics/price-per-m2")
      .then((res) => setCityStats({ vente: res.vente.cities, location: res.location.cities }))
      .catch(() => {});
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (city) params.set("city", city);
    if (txType) params.set("transaction_type", txType);
    if (maxPrice) params.set("max_price", maxPrice);
    navigate(`/recherche?${params.toString()}`);
  };

  return (
    <div>
      {/* Hero section */}
      <section className="relative overflow-hidden bg-gradient-to-br from-navy-950 via-navy-900 to-navy-800 text-white">
        <div className="absolute inset-0 opacity-20 bg-[radial-gradient(circle_at_top_right,#D4AF37,transparent_55%)]" />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 py-16 lg:py-24">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-gold-500/15 border border-gold-500/40 text-gold-300 text-xs font-semibold uppercase tracking-wider">
              <Sparkles className="w-3.5 h-3.5" /> Immobilier d&apos;exception au Maroc · Architecture Hybride PG + ES
            </span>
            <h1 className="mt-5 text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-tight">
              Trouvez votre bien idéal parmi{" "}
              <span className="text-gold-400">
                {overview ? overview.counts.properties.toLocaleString("fr-MA") : "30 000"}
              </span>{" "}
              annonces géolocalisées
            </h1>
            <p className="mt-4 text-lg text-slate-300 leading-relaxed">
              Recherche plein texte tolérante aux fautes, sélection par rayon ou polygone sur carte, visites sans double
              réservation et alertes temps réel dans tout le Royaume.
            </p>
          </div>

          {/* Search bar */}
          <form
            onSubmit={handleSearch}
            className="mt-10 p-4 rounded-2xl bg-white/95 dark:bg-navy-800/95 backdrop-blur border border-gold-500/30 shadow-2xl grid grid-cols-1 md:grid-cols-5 gap-3 text-slate-900 dark:text-white"
          >
            <div className="md:col-span-2 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
              <input
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Ex: villa piscine Anfa, riad médina..."
                className="w-full pl-10 pr-3 py-2.5 rounded-xl bg-slate-100 dark:bg-navy-900 border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-gold-500"
              />
            </div>

            <select
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-navy-900 border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-gold-500"
            >
              <option value="">Toutes les villes</option>
              {["Casablanca", "Rabat", "Marrakech", "Tanger", "Agadir", "Fès", "Meknès", "Tétouan"].map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>

            <select
              value={txType}
              onChange={(e) => setTxType(e.target.value)}
              className="px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-navy-900 border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-gold-500"
            >
              <option value="">Vente &amp; Location</option>
              <option value="vente">Acheter (Vente)</option>
              <option value="location">Louer (Location)</option>
            </select>

            <div className="flex gap-2">
              <input
                type="number"
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                placeholder="Budget max MAD"
                className="w-full px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-navy-900 border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-gold-500"
              />
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-gold-500 hover:bg-gold-400 text-navy-950 font-bold text-sm transition shrink-0 shadow"
              >
                Chercher
              </button>
            </div>
          </form>

          {/* Live PG metrics strip */}
          <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
              <div className="px-4 py-2.5 rounded-xl bg-white/5 border border-white/10">
                <div className="text-gold-400 font-bold text-xl">
                  {overview ? overview.counts.properties.toLocaleString("fr-MA") : "30 000"}
                </div>
                <div className="text-slate-300 text-xs">Biens indexés</div>
              </div>
              <div className="px-4 py-2.5 rounded-xl bg-white/5 border border-white/10">
                <div className="text-gold-400 font-bold text-xl">
                  {overview ? overview.counts.neighborhoods : 31}
                </div>
                <div className="text-slate-300 text-xs">Quartiers PostGIS</div>
              </div>
              <div className="px-4 py-2.5 rounded-xl bg-white/5 border border-white/10">
                <div className="text-gold-400 font-bold text-xl">
                  {overview ? overview.counts.agencies : 6}
                </div>
                <div className="text-slate-300 text-xs">Agences partenaires</div>
              </div>
              <div className="px-4 py-2.5 rounded-xl bg-white/5 border border-white/10">
                <div className="text-gold-400 font-bold text-xl">
                  {overview ? overview.counts.agents : 8}
                </div>
                <div className="text-slate-300 text-xs">Agents certifiés</div>
              </div>
            </div>
            <ObservabilityBadge data={overview?.observability} label="Compteurs" />
          </div>
        </div>
      </section>

      {/* Why PG + ES banner */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 -mt-6 relative z-10">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-5 rounded-2xl bg-white dark:bg-navy-800 border border-slate-200 dark:border-slate-700 shadow-sm">
            <div className="w-10 h-10 rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center mb-3">
              <Database className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-slate-900 dark:text-white">PostgreSQL + PostGIS (ACID)</h3>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Source de vérité : agences, agents, propriétaires, biens, transactions finalisées uniques et visites sans
              double réservation (contrainte GiST).
            </p>
          </div>
          <div className="p-5 rounded-2xl bg-white dark:bg-navy-800 border border-slate-200 dark:border-slate-700 shadow-sm">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center mb-3">
              <Zap className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-slate-900 dark:text-white">Elasticsearch + Percolator</h3>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Recherche française tolérante aux fautes, facettes multi-critères instantanées, rayon/polygone carte et
              alertes automatiques sur recherches sauvegardées.
            </p>
          </div>
          <div className="p-5 rounded-2xl bg-white dark:bg-navy-800 border border-slate-200 dark:border-slate-700 shadow-sm flex flex-col justify-between">
            <div>
              <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-3">
                <Shield className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-slate-900 dark:text-white">Outbox Fiable &amp; Dead-Letter Queue</h3>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Synchronisation asynchrone idempotente avec backoff exponentiel, file des échecs rejouable et contrôle de
                cohérence PG ↔ ES.
              </p>
            </div>
            <Link to="/architecture" className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-gold-600 dark:text-gold-400 hover:underline">
              Explorer l&apos;architecture <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </section>

      {/* Moroccan Cities Price/m2 preview */}
      {cityStats && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 mt-14">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
            <div>
              <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
                Marché immobilier par ville (Prix moyen au m²)
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Calculé en direct par Elasticsearch en séparant Vente et Location.
              </p>
            </div>
            <Link to="/dashboard" className="inline-flex items-center gap-1.5 text-sm font-semibold text-gold-600 dark:text-gold-400 hover:underline">
              Voir le tableau de bord complet <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {cityStats.vente.slice(0, 8).map((vc) => {
              const lc = cityStats.location.find((l) => l.city === vc.city);
              return (
                <Link
                  key={vc.city}
                  to={`/recherche?city=${encodeURIComponent(vc.city)}`}
                  className="p-4 rounded-2xl bg-white dark:bg-navy-800 border border-slate-200 dark:border-slate-700 hover:border-gold-500 transition shadow-sm"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <MapPin className="w-4 h-4 text-gold-500" /> {vc.city}
                    </span>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 dark:bg-navy-900 text-slate-600 dark:text-slate-300">
                      {vc.count.toLocaleString("fr-MA")} ventes
                    </span>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                    <div className="p-2 rounded-lg bg-slate-50 dark:bg-navy-900">
                      <div className="text-slate-500">Vente / m²</div>
                      <div className="font-bold text-navy-900 dark:text-gold-400 mt-0.5">
                        {Math.round(vc.avg_price_m2).toLocaleString("fr-MA")} MAD
                      </div>
                    </div>
                    <div className="p-2 rounded-lg bg-slate-50 dark:bg-navy-900">
                      <div className="text-slate-500">Location / m²</div>
                      <div className="font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                        {lc ? `${Math.round(lc.avg_price_m2)} MAD` : "—"}
                      </div>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* Featured listings */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 mt-14">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <div>
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Building className="w-6 h-6 text-gold-500" /> Dernières annonces publiées
            </h2>
            <div className="mt-2">
              <ObservabilityBadge data={searchObs} label="Annonces récentes" />
            </div>
          </div>
          <Link
            to="/recherche"
            className="px-4 py-2 rounded-xl bg-navy-900 dark:bg-gold-500 text-white dark:text-navy-950 font-semibold text-sm hover:opacity-90 transition"
          >
            Explorer les 30 000 biens →
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {featured.map((p) => (
            <PropertyCard key={p.id} property={p} />
          ))}
        </div>
      </section>
    </div>
  );
};
