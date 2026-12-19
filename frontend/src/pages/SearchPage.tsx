import React, { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  AlertCircle,
  BellPlus,
  Filter,
  List,
  LocateFixed,
  Map as MapIcon,
  RefreshCw,
  RotateCcw,
  Search,
  SearchX,
} from "lucide-react";
import { apiFetch } from "../api";
import { PropertyCard } from "../components/PropertyCard";
import { SearchMap } from "../components/SearchMap";
import { useAuth } from "../context/AuthContext";
import { GeoPoint, NeighborhoodSpec, PropertyItem, SearchFilters, SearchResponse } from "../types";

const PRICE_RANGE_LABELS: Record<string, string> = {
  "*-500000": "Moins de 500 000 MAD",
  "500000-1500000": "500k – 1,5M MAD",
  "1500000-3500000": "1,5M – 3,5M MAD",
  "3500000-*": "Plus de 3,5M MAD",
};

const CITY_COORDS: Record<string, { lat: number; lon: number }> = {
  Casablanca: { lat: 33.5883, lon: -7.6114 },
  Rabat: { lat: 33.9985, lon: -6.8495 },
  Marrakech: { lat: 31.6355, lon: -8.0125 },
  Tanger: { lat: 35.776, lon: -5.8065 },
  Agadir: { lat: 30.4025, lon: -9.5915 },
  "Fès": { lat: 34.0355, lon: -4.9995 },
  "Meknès": { lat: 33.8935, lon: -5.547 },
  "Tétouan": { lat: 35.573, lon: -5.368 },
};

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export const SearchPage: React.FC = () => {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const buildFiltersFromParams = useCallback(
    (): SearchFilters => ({
      q: searchParams.get("q") || "",
      city: searchParams.get("city") || "",
      neighborhood: searchParams.get("neighborhood") || "",
      transaction_type: searchParams.get("transaction_type") || "",
      property_type: searchParams.get("property_type") || "",
      has_pool: searchParams.get("has_pool") === "true" ? true : undefined,
      has_garden: searchParams.get("has_garden") === "true" ? true : undefined,
      has_parking: searchParams.get("has_parking") === "true" ? true : undefined,
      has_elevator: searchParams.get("has_elevator") === "true" ? true : undefined,
      min_price: searchParams.get("min_price") ? Number(searchParams.get("min_price")) : undefined,
      max_price: searchParams.get("max_price") ? Number(searchParams.get("max_price")) : undefined,
      min_surface: searchParams.get("min_surface") ? Number(searchParams.get("min_surface")) : undefined,
      min_rooms: searchParams.get("min_rooms") ? Number(searchParams.get("min_rooms")) : undefined,
      sort_by: searchParams.get("sort_by") || "relevance",
      page: 1,
      page_size: 18,
    }),
    [searchParams]
  );

  const [filters, setFilters] = useState<SearchFilters>(buildFiltersFromParams);

  useEffect(() => {
    setFilters(buildFiltersFromParams());
  }, [buildFiltersFromParams]);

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
  const [geoFeedback, setGeoFeedback] = useState<string | null>(null);
  const [locatingAround, setLocatingAround] = useState(false);
  const [focusedProperty, setFocusedProperty] = useState<PropertyItem | null>(null);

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
    setFocusedProperty(null);
    setFilters((prev) => ({ ...prev, ...patch, page: 1 }));
  };

  const handleLocateOnMap = (p: PropertyItem) => {
    setFocusedProperty(p);
    if (viewMode === "list") {
      setViewMode("split");
    }
  };

  const resetFilters = () => {
    setFocusedProperty(null);
    setGeoFeedback(null);
    setSearchParams({});
    setFilters({ sort_by: "relevance", page: 1, page_size: 18 });
  };

  const applyCityRadiusCenter = (cityName: string, rKm?: number) => {
    const nb = neighborhoods.find((n) => n.city === cityName);
    const coords = nb
      ? { lat: nb.center_lat, lon: nb.center_lon }
      : CITY_COORDS[cityName];
    if (!coords) return;
    const radiusVal = rKm || filters.radius_km || 5;
    setGeoFeedback(`Rayon de ${radiusVal} km centré sur ${cityName}. Cliquez sur la carte pour déplacer vers votre quartier exact.`);
    updateFilter({
      city: "",
      neighborhood: "",
      center_lat: coords.lat,
      center_lon: coords.lon,
      radius_km: radiusVal,
      polygon: undefined,
      sort_by: "distance",
    });
  };

  const triggerAroundMeHeader = () => {
    const r = filters.radius_km || 5;
    setGeoFeedback(null);

    const fallbackToSelected = (reason: string) => {
      const nb = filters.neighborhood
        ? neighborhoods.find((n) => n.name === filters.neighborhood)
        : filters.city
          ? neighborhoods.find((n) => n.city === filters.city)
          : undefined;
      const cityCoord = filters.city ? CITY_COORDS[filters.city] : undefined;
      if (nb) {
        setGeoFeedback(`${reason} Rayon de ${r} km centré sur ${nb.name}, ${nb.city}. Choisissez une autre ville ci-dessous si besoin.`);
        updateFilter({
          city: "",
          neighborhood: "",
          center_lat: nb.center_lat,
          center_lon: nb.center_lon,
          radius_km: r,
          polygon: undefined,
          sort_by: "distance",
        });
      } else if (cityCoord) {
        applyCityRadiusCenter(filters.city!, r);
      } else {
        setGeoFeedback(`${reason} Sélectionnez votre ville ci-dessous ou cliquez directement sur la carte.`);
      }
    };

    if (!("geolocation" in navigator)) {
      fallbackToSelected("Géolocalisation indisponible sur cet appareil.");
      return;
    }

    setLocatingAround(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocatingAround(false);
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lon = Number(pos.coords.longitude.toFixed(6));

        let nearest = neighborhoods[0];
        let minKm = Infinity;
        for (const n of neighborhoods) {
          const d = haversineKm(lat, lon, n.center_lat, n.center_lon);
          if (d < minKm) {
            minKm = d;
            nearest = n;
          }
        }

        if (nearest && minKm <= 80) {
          const isApprox = (pos.coords.accuracy || 0) > 1500;
          setGeoFeedback(
            `Position détectée près de ${nearest.name}, ${nearest.city} (${isApprox ? "localisation réseau PC — souvent reliée à Casablanca/Rabat" : "GPS"}). Pas votre ville ? Choisissez ci-dessous :`
          );
          updateFilter({
            city: "",
            neighborhood: "",
            center_lat: lat,
            center_lon: lon,
            radius_km: r,
            polygon: undefined,
            sort_by: "distance",
          });
        } else {
          fallbackToSelected("Position détectée hors des 8 villes couvertes.");
        }
      },
      () => {
        setLocatingAround(false);
        fallbackToSelected("Autorisation GPS refusée.");
      },
      { enableHighAccuracy: true, timeout: 9000, maximumAge: 0 }
    );
  };

  const toggleFavorite = async (id: string) => {
    if (!user) return;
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
    setAlertMsg("Alerte enregistrée ! Vous serez averti dès qu'un nouveau bien correspond.");
    setTimeout(() => {
      setSaveModalOpen(false);
      setAlertMsg(null);
      setAlertName("");
    }, 1400);
  };

  const cityNeighborhoods = filters.city
    ? neighborhoods.filter((n) => n.city === filters.city)
    : neighborhoods;

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1;
  const currentPage = filters.page || 1;

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-8">
      {/* Top search & controls */}
      <div className="p-5 rounded-2xl bg-ivory-50 dark:bg-navy-800 border border-ivory-300/90 dark:border-gold-500/20 shadow-[0_14px_34px_-14px_rgba(13,27,54,0.15)] space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex-1 min-w-[240px] relative">
            <Search className="w-4 h-4 text-gold-500 absolute left-3.5 top-3.5" />
            <input
              type="text"
              value={filters.q || ""}
              onChange={(e) => updateFilter({ q: e.target.value })}
              aria-label="Recherche par mots-clés"
              placeholder="Recherche plein texte (ex. « villa piscine Anfa », « riad médina »)..."
              className="w-full pl-10 pr-3 py-2.5 rounded-xl bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-gold-500"
            />
          </div>

          <button
            type="button"
            onClick={triggerAroundMeHeader}
            disabled={locatingAround}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs shadow transition cursor-pointer disabled:opacity-60"
          >
            <LocateFixed className="w-4 h-4" /> {locatingAround ? "Localisation..." : "Autour d'ici"}
          </button>

          <select
            value={filters.sort_by || "relevance"}
            onChange={(e) => setFilters((p) => ({ ...p, sort_by: e.target.value }))}
            aria-label="Trier les résultats"
            className="px-3 py-2.5 rounded-xl bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700 text-sm"
          >
            <option value="relevance">Trier : Pertinence</option>
            <option value="newest">Plus récents</option>
            <option value="price_asc">Prix croissant</option>
            <option value="price_desc">Prix décroissant</option>
            <option value="surface_desc">Surface décroissante</option>
            {filters.center_lat !== undefined && <option value="distance">Distance (plus proche)</option>}
          </select>

          <div
            role="group"
            aria-label="Mode d'affichage des résultats"
            className="inline-flex rounded-xl border border-ivory-300 dark:border-slate-700 p-1 bg-white dark:bg-navy-900"
          >
            <button
              type="button"
              onClick={() => setViewMode("split")}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition ${
                viewMode === "split" ? "bg-navy-900 text-gold-400" : "hover:bg-ivory-100 dark:hover:bg-navy-800"
              }`}
            >
              Liste + Carte
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition ${
                viewMode === "list" ? "bg-navy-900 text-gold-400" : "hover:bg-ivory-100 dark:hover:bg-navy-800"
              }`}
            >
              <List className="w-3.5 h-3.5" /> Liste
            </button>
            <button
              type="button"
              onClick={() => setViewMode("map")}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition ${
                viewMode === "map" ? "bg-navy-900 text-gold-400" : "hover:bg-ivory-100 dark:hover:bg-navy-800"
              }`}
            >
              <MapIcon className="w-3.5 h-3.5" /> Carte
            </button>
          </div>

          {user && (
            <button
              type="button"
              onClick={() => setSaveModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-gold-300 to-gold-500 hover:from-gold-200 hover:to-gold-400 text-navy-950 font-semibold text-xs shadow transition cursor-pointer"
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
            aria-label="Filtrer par ville"
            className="px-2.5 py-2 rounded-lg bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700"
          >
            <option value="">Ville (toutes)</option>
            {["Casablanca", "Rabat", "Marrakech", "Tanger", "Agadir", "Fès", "Meknès", "Tétouan"].map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={filters.neighborhood || ""}
            onChange={(e) => updateFilter({ neighborhood: e.target.value })}
            aria-label="Filtrer par quartier"
            className="px-2.5 py-2 rounded-lg bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700"
          >
            <option value="">Quartier (tous)</option>
            {cityNeighborhoods.map((n) => (
              <option key={n.id} value={n.name}>
                {n.name} ({n.city})
              </option>
            ))}
          </select>

          <select
            value={filters.transaction_type || ""}
            onChange={(e) => updateFilter({ transaction_type: e.target.value })}
            aria-label="Filtrer par transaction"
            className="px-2.5 py-2 rounded-lg bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700"
          >
            <option value="">Transaction</option>
            <option value="vente">Vente</option>
            <option value="location">Location</option>
          </select>

          <select
            value={filters.property_type || ""}
            onChange={(e) => updateFilter({ property_type: e.target.value })}
            aria-label="Filtrer par type de bien"
            className="px-2.5 py-2 rounded-lg bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700"
          >
            <option value="">Type de bien</option>
            {["appartement", "villa", "riad", "duplex", "studio", "bureau", "terrain"].map((t) => (
              <option key={t} value={t} className="capitalize">
                {t}
              </option>
            ))}
          </select>

          <input
            type="number"
            placeholder="Prix min MAD"
            aria-label="Prix minimum en MAD"
            value={filters.min_price || ""}
            onChange={(e) => updateFilter({ min_price: e.target.value ? Number(e.target.value) : undefined })}
            className="px-2.5 py-2 rounded-lg bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700"
          />
          <input
            type="number"
            placeholder="Prix max MAD"
            aria-label="Prix maximum en MAD"
            value={filters.max_price || ""}
            onChange={(e) => updateFilter({ max_price: e.target.value ? Number(e.target.value) : undefined })}
            className="px-2.5 py-2 rounded-lg bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700"
          />
          <input
            type="number"
            placeholder="Surface min m²"
            aria-label="Surface minimum en mètres carrés"
            value={filters.min_surface || ""}
            onChange={(e) => updateFilter({ min_surface: e.target.value ? Number(e.target.value) : undefined })}
            className="px-2.5 py-2 rounded-lg bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700"
          />
          <input
            type="number"
            placeholder="Pièces min"
            aria-label="Nombre de pièces minimum"
            value={filters.min_rooms || ""}
            onChange={(e) => updateFilter({ min_rooms: e.target.value ? Number(e.target.value) : undefined })}
            className="px-2.5 py-2 rounded-lg bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700"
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
            {filters.center_lat !== undefined && (
              <label className="inline-flex items-center gap-2 ml-2 px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold">
                <span>Rayon actif : {filters.radius_km || 5} km</span>
                <input
                  type="range"
                  min={1}
                  max={25}
                  value={filters.radius_km || 5}
                  aria-label="Ajuster le rayon autour de la position"
                  onChange={(e) => updateFilter({ radius_km: Number(e.target.value) })}
                  className="w-20 accent-emerald-600 cursor-pointer"
                />
              </label>
            )}
          </div>
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-1 text-slate-500 hover:text-gold-600 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Réinitialiser
          </button>
        </div>

        {geoFeedback && (
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/35 text-xs text-navy-900 dark:text-emerald-200 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <LocateFixed className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span className="font-medium">{geoFeedback}</span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {Object.keys(CITY_COORDS).map((cityName) => (
                <button
                  key={cityName}
                  type="button"
                  onClick={() => applyCityRadiusCenter(cityName)}
                  className="px-2 py-0.5 rounded-md bg-navy-900 hover:bg-navy-800 text-gold-300 font-semibold text-[11px] transition cursor-pointer"
                >
                  {cityName}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Results summary */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3" aria-live="polite">
        <div>
          <h1 className="font-display text-2xl font-bold text-navy-900 dark:text-white">
            {loading && !data
              ? "Recherche en cours..."
              : data
                ? `${data.total.toLocaleString("fr-MA")} biens trouvés`
                : "Résultats"}
          </h1>
        </div>
        {data?.facets.avg_price_per_m2 && (
          <div className="flex flex-wrap gap-2 text-xs">
            {data.facets.avg_price_per_m2.vente && (
              <span className="px-3 py-1.5 rounded-xl bg-navy-900 text-gold-300 font-semibold">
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
        <div
          role="alert"
          className="mt-4 p-4 rounded-2xl bg-rose-500/15 border border-rose-500/40 text-rose-700 dark:text-rose-300 text-sm flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => executeSearch(filters)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Réessayer
          </button>
        </div>
      )}

      {/* Facets + Results + Map side-by-side layout */}
      <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Dynamic Facets sidebar */}
        <aside className="lg:col-span-3 xl:col-span-2 p-4 rounded-2xl bg-ivory-50 dark:bg-navy-800 border border-ivory-300/90 dark:border-gold-500/20 shadow-sm space-y-5 text-xs">
          <div className="flex items-center gap-2 font-bold text-sm text-navy-900 dark:text-white">
            <Filter className="w-4 h-4 text-gold-500" /> Affiner par critères
          </div>

          {data && (
            <>
              {data.facets.transaction_types?.length > 0 && (
                <div>
                  <div className="font-semibold text-slate-600 dark:text-slate-300 mb-2">Transaction</div>
                  <div className="space-y-1">
                    {data.facets.transaction_types.map((b) => (
                      <button
                        key={b.key}
                        type="button"
                        onClick={() =>
                          updateFilter({ transaction_type: filters.transaction_type === b.key ? "" : b.key })
                        }
                        className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg capitalize transition cursor-pointer ${
                          filters.transaction_type === b.key
                            ? "bg-gold-500/20 text-gold-600 dark:text-gold-300 font-semibold"
                            : "hover:bg-ivory-200/70 dark:hover:bg-navy-900"
                        }`}
                      >
                        <span>{b.key}</span>
                        <span className="font-mono text-slate-500">{b.count.toLocaleString("fr-MA")}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <div className="font-semibold text-slate-600 dark:text-slate-300 mb-2">Villes</div>
                <div className="space-y-1">
                  {data.facets.cities.map((b) => (
                    <button
                      key={b.key}
                      type="button"
                      onClick={() => updateFilter({ city: filters.city === b.key ? "" : b.key, neighborhood: "" })}
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg transition cursor-pointer ${
                        filters.city === b.key
                          ? "bg-gold-500/20 text-gold-600 dark:text-gold-300 font-semibold"
                          : "hover:bg-ivory-200/70 dark:hover:bg-navy-900"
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
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg capitalize transition cursor-pointer ${
                        filters.property_type === b.key
                          ? "bg-gold-500/20 text-gold-600 dark:text-gold-300 font-semibold"
                          : "hover:bg-ivory-200/70 dark:hover:bg-navy-900"
                      }`}
                    >
                      <span>{b.key}</span>
                      <span className="font-mono text-slate-500">{b.count.toLocaleString("fr-MA")}</span>
                    </button>
                  ))}
                </div>
              </div>

              {data.facets.price_ranges?.length > 0 && (
                <div>
                  <div className="font-semibold text-slate-600 dark:text-slate-300 mb-2">Tranches de prix</div>
                  <div className="space-y-1">
                    {data.facets.price_ranges.map((b) => (
                      <div key={b.key} className="w-full flex items-center justify-between px-2.5 py-1 text-slate-600 dark:text-slate-300">
                        <span className="truncate pr-1">{PRICE_RANGE_LABELS[b.key] || b.key}</span>
                        <span className="font-mono text-slate-500">{b.count.toLocaleString("fr-MA")}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <div className="font-semibold text-slate-600 dark:text-slate-300 mb-2">Top Quartiers</div>
                <div className="space-y-1 max-h-56 overflow-y-auto pr-1">
                  {data.facets.neighborhoods.slice(0, 12).map((b) => (
                    <button
                      key={b.key}
                      type="button"
                      onClick={() => updateFilter({ neighborhood: filters.neighborhood === b.key ? "" : b.key })}
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg transition cursor-pointer ${
                        filters.neighborhood === b.key
                          ? "bg-gold-500/20 text-gold-600 dark:text-gold-300 font-semibold"
                          : "hover:bg-ivory-200/70 dark:hover:bg-navy-900"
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

        {/* Results List (côte à côte with Map in split mode) */}
        {viewMode !== "map" && (
          <div className={viewMode === "split" ? "lg:col-span-5 xl:col-span-5 space-y-5" : "lg:col-span-9 xl:col-span-10 space-y-5"}>
            {loading ? (
              <div
                aria-busy="true"
                className={
                  viewMode === "split"
                    ? "grid grid-cols-1 md:grid-cols-2 gap-4"
                    : "grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5"
                }
              >
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="h-80 rounded-2xl bg-ivory-200 dark:bg-navy-800 animate-pulse" />
                ))}
              </div>
            ) : data && data.items.length === 0 ? (
              <div className="p-10 rounded-2xl bg-ivory-50 dark:bg-navy-800 border border-ivory-300 dark:border-gold-500/20 text-center space-y-3">
                <div className="w-12 h-12 mx-auto rounded-2xl bg-gold-500/15 text-gold-600 dark:text-gold-400 flex items-center justify-center">
                  <SearchX className="w-6 h-6" />
                </div>
                <h2 className="font-display text-xl font-bold text-navy-900 dark:text-white">
                  Aucun bien ne correspond à ces critères
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  Essayez d&apos;élargir votre budget, de modifier le rayon ou de réinitialiser les filtres sélectionnés.
                </p>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-navy-900 dark:bg-gold-500 text-white dark:text-navy-950 text-xs font-semibold cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Réinitialiser tous les filtres
                </button>
              </div>
            ) : (
              <div
                className={
                  viewMode === "split"
                    ? "grid grid-cols-1 md:grid-cols-2 gap-4"
                    : "grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5"
                }
              >
                {data?.items.map((p) => (
                  <PropertyCard
                    key={p.id}
                    property={p}
                    isFavorite={favoriteIds.has(p.id)}
                    onToggleFavorite={toggleFavorite}
                    onLocateOnMap={handleLocateOnMap}
                    isLocated={focusedProperty?.id === p.id}
                  />
                ))}
              </div>
            )}

            {data && data.total > data.page_size && (
              <nav aria-label="Pagination des résultats" className="flex flex-wrap items-center justify-center gap-2 pt-4">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setFilters((p) => ({ ...p, page: (p.page || 1) - 1 }))}
                  className="px-3.5 py-2 rounded-xl bg-ivory-50 dark:bg-navy-800 border border-ivory-300 dark:border-slate-700 text-xs font-semibold disabled:opacity-40 cursor-pointer"
                >
                  Précédent
                </button>
                <span className="px-3 py-1.5 text-xs font-mono text-slate-600 dark:text-slate-300">
                  Page {currentPage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={currentPage * data.page_size >= data.total}
                  onClick={() => setFilters((p) => ({ ...p, page: (p.page || 1) + 1 }))}
                  className="px-3.5 py-2 rounded-xl bg-ivory-50 dark:bg-navy-800 border border-ivory-300 dark:border-slate-700 text-xs font-semibold disabled:opacity-40 cursor-pointer"
                >
                  Suivant
                </button>
              </nav>
            )}
          </div>
        )}

        {/* Map (Sticky side-by-side on desktop when split, full width when map) */}
        {(viewMode === "map" || viewMode === "split") && (
          <div
            className={
              viewMode === "split"
                ? "lg:col-span-4 xl:col-span-5 lg:sticky lg:top-24"
                : "lg:col-span-9 xl:col-span-10"
            }
          >
            <SearchMap
              properties={data?.items || []}
              mapPoints={data?.map_points}
              mapClusters={data?.map_clusters}
              totalResults={data?.total}
              filters={filters}
              neighborhoods={neighborhoods}
              selectedCity={filters.city}
              selectedNeighborhood={filters.neighborhood}
              activePolygon={filters.polygon}
              focusedProperty={focusedProperty}
              radiusCenter={
                filters.center_lat !== undefined && filters.center_lon !== undefined
                  ? { lat: filters.center_lat, lon: filters.center_lon }
                  : null
              }
              radiusKm={filters.radius_km || 5}
              heightClass={viewMode === "split" ? "h-[420px] lg:h-[680px]" : "h-[520px] lg:h-[680px]"}
              onSelectCluster={(cCity, cNb) =>
                updateFilter({ city: cCity || filters.city, neighborhood: cNb })
              }
              onSelectCity={(cCity) => updateFilter({ city: cCity, neighborhood: "" })}
              onApplyPolygon={(pts: GeoPoint[]) =>
                updateFilter({ polygon: pts, center_lat: undefined, center_lon: undefined, radius_km: undefined })
              }
              onApplyRadius={(lat: number, lon: number, rKm: number) =>
                updateFilter({
                  city: "",
                  neighborhood: "",
                  center_lat: lat,
                  center_lon: lon,
                  radius_km: rKm,
                  polygon: undefined,
                  sort_by: "distance",
                })
              }
              onClearGeo={() => {
                setGeoFeedback(null);
                updateFilter({ polygon: undefined, center_lat: undefined, center_lon: undefined, radius_km: undefined });
              }}
            />
          </div>
        )}
      </div>

      {/* Save search / alert modal */}
      {saveModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="save-alert-title"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleSaveSearch}
            className="w-full max-w-md p-6 rounded-2xl bg-ivory-50 dark:bg-navy-800 border border-ivory-300 dark:border-gold-500/30 shadow-2xl space-y-4"
          >
            <h3 id="save-alert-title" className="font-display text-xl font-bold text-navy-900 dark:text-white">
              Sauvegarder la recherche &amp; Activer l&apos;alerte
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Vous recevrez une notification et un e-mail dès qu&apos;une nouvelle annonce correspond à vos critères.
            </p>
            <input
              type="text"
              required
              value={alertName}
              onChange={(e) => setAlertName(e.target.value)}
              placeholder="Nom de l'alerte (ex: Villa piscine Marrakech)"
              className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700 text-sm"
            />
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={emailAlerts}
                onChange={(e) => setEmailAlerts(e.target.checked)}
                className="accent-gold-500"
              />
              <span>Recevoir aussi une alerte par e-mail</span>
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
                className="px-4 py-2 rounded-xl border border-ivory-300 dark:border-slate-700 text-sm cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-gold-500 hover:bg-gold-400 text-navy-950 font-semibold text-sm cursor-pointer"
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
