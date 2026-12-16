import React, { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { BellPlus, Filter, List, Map as MapIcon, RotateCcw, Search } from "lucide-react";
import { apiFetch } from "../api";
import { ObservabilityBadge } from "../components/ObservabilityBadge";
import { PropertyCard } from "../components/PropertyCard";
import { SearchMap } from "../components/SearchMap";
import { useAuth } from "../context/AuthContext";
import { GeoPoint, NeighborhoodSpec, SearchFilters, SearchResponse } from "../types";

export const SearchPage: React.FC = () => {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();

  const [filters, setFilters] = useState<SearchFilters>({
    q: searchParams.get("q") || "",
    city: searchParams.get("city") || "",
    neighborhood: searchParams.get("neighborhood") || "",
    transaction_type: searchParams.get("transaction_type") || "",
    max_price: searchParams.get("max_price") ? Number(searchParams.get("max_price")) : undefined,
    sort_by: "relevance",
    page: 1,
    page_size: 18,
  });

  const [data, setData] = useState<SearchResponse | null>(null);
  const [neighborhoods, setNeighborhoods] = useState<NeighborhoodSpec[]>([]);
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"split" | "list" | "map">("split");

  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [alertName, setAlertName] = useState("");
  const [emailAlerts, setEmailAlerts] = useState(true);
  const [alertMsg, setAlertMsg] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ items: NeighborhoodSpec[] }>("/api/reference/neighborhoods")
      .then((res) => setNeighborhoods(res.items))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!user) return;
    apiFetch<{ property_ids: string[] }>("/api/favorites")
      .then((res) => setFavoriteIds(new Set(res.property_ids)))
      .catch(() => {});
  }, [user]);

  const executeSearch = useCallback(async (f: SearchFilters) => {
    setLoading(true);
    setError(null);
    try {
      const payload: Record<string, unknown> = { ...f };
      Object.keys(payload).forEach((k) => {
        if (payload[k] === "" || payload[k] === undefined || payload[k] === false) {
          delete payload[k];
        }
      });
      const res = await apiFetch<SearchResponse>("/api/properties/search", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur de recherche");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    executeSearch(filters);
  }, [filters, executeSearch]);

  const updateFilter = (patch: Partial<SearchFilters>) => {
    setFilters((prev) => ({ ...prev, ...patch, page: 1 }));
  };

  const toggleFavorite = async (id: string) => {
    if (!user) {
      alert("Connectez-vous pour enregistrer vos favoris.");
      return;
    }
    if (favoriteIds.has(id)) {
      await apiFetch(`/api/favorites/${id}`, { method: "DELETE" });
      setFavoriteIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    } else {
      await apiFetch(`/api/favorites/${id}`, { method: "POST" });
      setFavoriteIds((prev) => new Set(prev).add(id));
    }
  };

  const handleSaveSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const criteria: Record<string, unknown> = { ...filters };
    delete criteria.page;
    delete criteria.page_size;
    delete criteria.sort_by;
    Object.keys(criteria).forEach((k) => {
      if (criteria[k] === "" || criteria[k] === undefined || criteria[k] === false) delete criteria[k];
    });
    await apiFetch("/api/saved-searches", {
      method: "POST",
      body: JSON.stringify({ name: alertName || "Ma recherche AtlasImmo", criteria, email_alerts: emailAlerts }),
    });
    setAlertMsg("Recherche sauvegardée et indexée dans Elasticsearch Percolator !");
    setTimeout(() => {
      setSaveModalOpen(false);
      setAlertMsg(null);
      setAlertName("");
    }, 1400);
  };

  const cityNeighborhoods = filters.city
    ? neighborhoods.filter((n) => n.city === filters.city)
    : neighborhoods;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      {/* Top search & controls */}
      <div className="p-4 rounded-2xl bg-white dark:bg-navy-800 border border-slate-200 dark:border-slate-700 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex-1 min-w-[240px] relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
            <input
              type="text"
              value={filters.q || ""}
              onChange={(e) => updateFilter({ q: e.target.value })}
              placeholder="Recherche plein texte (tolérante aux fautes : ex. « vila piscne anfa »)..."
              className="w-full pl-10 pr-3 py-2.5 rounded-xl bg-slate-50 dark:bg-navy-900 border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-gold-500"
            />
          </div>

          <select
            value={filters.sort_by || "relevance"}
            onChange={(e) => setFilters((p) => ({ ...p, sort_by: e.target.value }))}
            className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-navy-900 border border-slate-200 dark:border-slate-700 text-sm"
          >
            <option value="relevance">Trier : Pertinence (BM25)</option>
            <option value="newest">Plus récents</option>
            <option value="price_asc">Prix croissant</option>
            <option value="price_desc">Prix décroissant</option>
            <option value="surface_desc">Surface décroissante</option>
            {filters.center_lat !== undefined && <option value="distance">Distance (plus proche)</option>}
          </select>

          <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 p-1 bg-slate-50 dark:bg-navy-900">
            <button
              type="button"
              onClick={() => setViewMode("split")}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium ${viewMode === "split" ? "bg-navy-900 text-gold-400" : ""}`}
            >
              Liste + Carte
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium ${viewMode === "list" ? "bg-navy-900 text-gold-400" : ""}`}
            >
              <List className="w-3.5 h-3.5" /> Liste
            </button>
            <button
              type="button"
              onClick={() => setViewMode("map")}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium ${viewMode === "map" ? "bg-navy-900 text-gold-400" : ""}`}
            >
              <MapIcon className="w-3.5 h-3.5" /> Carte
            </button>
          </div>

          {user && (
            <button
              type="button"
              onClick={() => setSaveModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gold-500 hover:bg-gold-400 text-navy-950 font-semibold text-xs shadow transition"
            >
              <BellPlus className="w-4 h-4" /> Créer une alerte
            </button>
          )}
        </div>

        {/* Multi-criteria filters row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 text-xs">
          <select
            value={filters.city || ""}
            onChange={(e) => updateFilter({ city: e.target.value, neighborhood: "" })}
            className="px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-navy-900 border border-slate-200 dark:border-slate-700"
          >
            <option value="">Ville (toutes)</option>
            {["Casablanca", "Rabat", "Marrakech", "Tanger", "Agadir", "Fès", "Meknès", "Tétouan"].map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>

          <select
            value={filters.neighborhood || ""}
            onChange={(e) => updateFilter({ neighborhood: e.target.value })}
            className="px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-navy-900 border border-slate-200 dark:border-slate-700"
          >
            <option value="">Quartier (tous)</option>
            {cityNeighborhoods.map((n) => (
              <option key={n.id} value={n.name}>{n.name} ({n.city})</option>
            ))}
          </select>

          <select
            value={filters.transaction_type || ""}
            onChange={(e) => updateFilter({ transaction_type: e.target.value })}
            className="px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-navy-900 border border-slate-200 dark:border-slate-700"
          >
            <option value="">Transaction</option>
            <option value="vente">Vente</option>
            <option value="location">Location</option>
          </select>

          <select
            value={filters.property_type || ""}
            onChange={(e) => updateFilter({ property_type: e.target.value })}
            className="px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-navy-900 border border-slate-200 dark:border-slate-700"
          >
            <option value="">Type de bien</option>
            {["appartement", "villa", "riad", "duplex", "studio", "bureau", "terrain"].map((t) => (
              <option key={t} value={t} className="capitalize">{t}</option>
            ))}
          </select>

          <input
            type="number"
            placeholder="Prix min MAD"
            value={filters.min_price || ""}
            onChange={(e) => updateFilter({ min_price: e.target.value ? Number(e.target.value) : undefined })}
            className="px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-navy-900 border border-slate-200 dark:border-slate-700"
          />
          <input
            type="number"
            placeholder="Prix max MAD"
            value={filters.max_price || ""}
            onChange={(e) => updateFilter({ max_price: e.target.value ? Number(e.target.value) : undefined })}
            className="px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-navy-900 border border-slate-200 dark:border-slate-700"
          />
          <input
            type="number"
            placeholder="Surface min m²"
            value={filters.min_surface || ""}
            onChange={(e) => updateFilter({ min_surface: e.target.value ? Number(e.target.value) : undefined })}
            className="px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-navy-900 border border-slate-200 dark:border-slate-700"
          />
          <input
            type="number"
            placeholder="Pièces min"
            value={filters.min_rooms || ""}
            onChange={(e) => updateFilter({ min_rooms: e.target.value ? Number(e.target.value) : undefined })}
            className="px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-navy-900 border border-slate-200 dark:border-slate-700"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            {[
              ["has_pool", "Piscine"],
              ["has_garden", "Jardin"],
              ["has_parking", "Parking"],
              ["has_elevator", "Ascenseur"],
            ].map(([key, label]) => (
              <label key={key} className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(filters[key as keyof SearchFilters])}
                  onChange={(e) => updateFilter({ [key]: e.target.checked })}
                  className="accent-gold-500 rounded"
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setFilters({ sort_by: "relevance", page: 1, page_size: 18 })}
            className="inline-flex items-center gap-1 text-slate-500 hover:text-gold-600"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Réinitialiser
          </button>
        </div>
      </div>

      {/* Results summary + ES Observability badge */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            {data ? `${data.total.toLocaleString("fr-MA")} biens trouvés` : "Recherche..."}
          </h1>
          <div className="mt-1.5">
            <ObservabilityBadge data={data?.observability} label="Recherche & Facettes" />
          </div>
        </div>
        {data?.facets.avg_price_per_m2 && (
          <div className="flex flex-wrap gap-2 text-xs">
            {data.facets.avg_price_per_m2.vente && (
              <span className="px-3 py-1.5 rounded-xl bg-navy-900 text-gold-400 font-semibold">
                Moy. Vente : {Math.round(data.facets.avg_price_per_m2.vente).toLocaleString("fr-MA")} MAD/m²
              </span>
            )}
            {data.facets.avg_price_per_m2.location && (
              <span className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-semibold">
                Moy. Location : {Math.round(data.facets.avg_price_per_m2.location).toLocaleString("fr-MA")} MAD/m²/mois
              </span>
            )}
          </div>
        )}
      </div>

      {error && (
        <div className="mt-4 p-4 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-700 dark:text-rose-300 text-sm">
          {error}
        </div>
      )}

      {/* Facets + Results + Map layout */}
      <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Dynamic ES Facets sidebar */}
        <aside className="lg:col-span-3 p-4 rounded-2xl bg-white dark:bg-navy-800 border border-slate-200 dark:border-slate-700 space-y-5 text-xs">
          <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-white">
            <Filter className="w-4 h-4 text-gold-500" /> Facettes Elasticsearch
          </div>

          {data && (
            <>
              <div>
                <div className="font-semibold text-slate-600 dark:text-slate-300 mb-2">Villes</div>
                <div className="space-y-1">
                  {data.facets.cities.map((b) => (
                    <button
                      key={b.key}
                      type="button"
                      onClick={() => updateFilter({ city: filters.city === b.key ? "" : b.key, neighborhood: "" })}
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg transition ${
                        filters.city === b.key
                          ? "bg-gold-500/20 text-gold-700 dark:text-gold-300 font-semibold"
                          : "hover:bg-slate-100 dark:hover:bg-navy-900"
                      }`}
                    >
                      <span>{b.key}</span>
                      <span className="font-mono text-slate-500">{b.count.toLocaleString("fr-MA")}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="font-semibold text-slate-600 dark:text-slate-300 mb-2">Types de bien</div>
                <div className="space-y-1">
                  {data.facets.property_types.map((b) => (
                    <button
                      key={b.key}
                      type="button"
                      onClick={() => updateFilter({ property_type: filters.property_type === b.key ? "" : b.key })}
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg capitalize transition ${
                        filters.property_type === b.key
                          ? "bg-gold-500/20 text-gold-700 dark:text-gold-300 font-semibold"
                          : "hover:bg-slate-100 dark:hover:bg-navy-900"
                      }`}
                    >
                      <span>{b.key}</span>
                      <span className="font-mono text-slate-500">{b.count.toLocaleString("fr-MA")}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="font-semibold text-slate-600 dark:text-slate-300 mb-2">Top Quartiers</div>
                <div className="space-y-1 max-h-56 overflow-y-auto pr-1">
                  {data.facets.neighborhoods.slice(0, 12).map((b) => (
                    <button
                      key={b.key}
                      type="button"
                      onClick={() => updateFilter({ neighborhood: filters.neighborhood === b.key ? "" : b.key })}
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg transition ${
                        filters.neighborhood === b.key
                          ? "bg-gold-500/20 text-gold-700 dark:text-gold-300 font-semibold"
                          : "hover:bg-slate-100 dark:hover:bg-navy-900"
                      }`}
                    >
                      <span>{b.key}</span>
                      <span className="font-mono text-slate-500">{b.count.toLocaleString("fr-MA")}</span>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </aside>

        {/* Results + Map */}
        <div className="lg:col-span-9 space-y-6">
          {(viewMode === "map" || viewMode === "split") && (
            <SearchMap
              properties={data?.items || []}
              neighborhoods={neighborhoods}
              selectedNeighborhood={filters.neighborhood}
              activePolygon={filters.polygon}
              radiusCenter={
                filters.center_lat !== undefined && filters.center_lon !== undefined
                  ? { lat: filters.center_lat, lon: filters.center_lon }
                  : null
              }
              radiusKm={filters.radius_km || 5}
              onApplyPolygon={(pts: GeoPoint[]) =>
                updateFilter({ polygon: pts, center_lat: undefined, center_lon: undefined, radius_km: undefined })
              }
              onApplyRadius={(lat: number, lon: number, rKm: number) =>
                updateFilter({ center_lat: lat, center_lon: lon, radius_km: rKm, polygon: undefined, sort_by: "distance" })
              }
              onClearGeo={() =>
                updateFilter({ polygon: undefined, center_lat: undefined, center_lon: undefined, radius_km: undefined })
              }
            />
          )}

          {viewMode !== "map" && (
            <>
              {loading ? (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <div key={i} className="h-80 rounded-2xl bg-slate-200 dark:bg-navy-800 animate-pulse" />
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                  {data?.items.map((p) => (
                    <PropertyCard
                      key={p.id}
                      property={p}
                      isFavorite={favoriteIds.has(p.id)}
                      onToggleFavorite={toggleFavorite}
                    />
                  ))}
                </div>
              )}

              {data && data.total > data.page_size && (
                <div className="flex items-center justify-center gap-3 pt-4">
                  <button
                    type="button"
                    disabled={(filters.page || 1) <= 1}
                    onClick={() => setFilters((p) => ({ ...p, page: (p.page || 1) - 1 }))}
                    className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm disabled:opacity-40"
                  >
                    Précédent
                  </button>
                  <span className="text-sm font-mono">
                    Page {filters.page || 1} / {Math.ceil(data.total / data.page_size)}
                  </span>
                  <button
                    type="button"
                    disabled={(filters.page || 1) * data.page_size >= data.total}
                    onClick={() => setFilters((p) => ({ ...p, page: (p.page || 1) + 1 }))}
                    className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm disabled:opacity-40"
                  >
                    Suivant
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Save search / alert modal */}
      {saveModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveSearch}
            className="w-full max-w-md p-6 rounded-2xl bg-white dark:bg-navy-800 border border-slate-200 dark:border-slate-700 shadow-2xl space-y-4"
          >
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              Sauvegarder la recherche &amp; Activer l&apos;alerte
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Cette recherche sera stockée dans PostgreSQL et indexée dans le Percolator Elasticsearch pour déclencher
              une alerte in-app + e-mail (Mailpit) dès qu&apos;un nouveau bien correspond.
            </p>
            <input
              type="text"
              required
              value={alertName}
              onChange={(e) => setAlertName(e.target.value)}
              placeholder="Nom de l'alerte (ex: Villa piscine Marrakech)"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-navy-900 border border-slate-200 dark:border-slate-700 text-sm"
            />
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={emailAlerts}
                onChange={(e) => setEmailAlerts(e.target.checked)}
                className="accent-gold-500"
              />
              <span>Recevoir aussi un e-mail d&apos;alerte (Mailpit)</span>
            </label>
            {alertMsg && (
              <div className="p-2.5 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs">
                {alertMsg}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSaveModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-gold-500 hover:bg-gold-400 text-navy-950 font-semibold text-sm"
              >
                Enregistrer l&apos;alerte
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
