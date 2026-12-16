import React, { useEffect, useRef, useState } from "react";
import { useParams, Link } from "react-router-dom";
import L from "leaflet";
import {
  ArrowLeft,
  Bath,
  BedDouble,
  Building2,
  Calendar,
  Car,
  CheckCircle2,
  Heart,
  MapPin,
  Maximize2,
  Phone,
  Sparkles,
  Trees,
  UserCheck,
} from "lucide-react";
import { apiFetch, formatMad } from "../api";
import { ObservabilityBadge } from "../components/ObservabilityBadge";
import { useAuth } from "../context/AuthContext";
import { ObservabilityInfo, PropertyItem } from "../types";

export const PropertyDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);

  const [prop, setProp] = useState<(PropertyItem & { observability?: ObservabilityInfo }) | null>(null);
  const [loading, setLoading] = useState(true);
  const [isFavorite, setIsFavorite] = useState(false);

  const [visitDate, setVisitDate] = useState(() => {
    const d = new Date(Date.now() + 86400000);
    return d.toISOString().slice(0, 10);
  });
  const [visitHour, setVisitHour] = useState("10:00");
  const [visitNotes, setVisitNotes] = useState("");
  const [visitFeedback, setVisitFeedback] = useState<{ type: "ok" | "err"; text: string; obs?: ObservabilityInfo } | null>(
    null
  );

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    apiFetch<PropertyItem & { observability?: ObservabilityInfo }>(`/api/properties/${id}`)
      .then(setProp)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    if (!user || !id) return;
    apiFetch<{ property_ids: string[] }>("/api/favorites")
      .then((res) => setIsFavorite(res.property_ids.includes(id)))
      .catch(() => {});
  }, [user, id]);

  useEffect(() => {
    if (!prop || !mapElRef.current || mapRef.current) return;
    const lat = prop.latitude ?? prop.location.lat;
    const lon = prop.longitude ?? prop.location.lon;
    const map = L.map(mapElRef.current, { center: [lat, lon], zoom: 14 });
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap",
    }).addTo(map);
    L.circleMarker([lat, lon], {
      radius: 10,
      color: "#0B132B",
      weight: 3,
      fillColor: "#D4AF37",
      fillOpacity: 1,
    })
      .addTo(map)
      .bindPopup(`<b>${prop.title}</b><br/>${prop.address}`)
      .openPopup();
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [prop]);

  const toggleFavorite = async () => {
    if (!user || !id) return;
    if (isFavorite) {
      await apiFetch(`/api/favorites/${id}`, { method: "DELETE" });
      setIsFavorite(false);
    } else {
      await apiFetch(`/api/favorites/${id}`, { method: "POST" });
      setIsFavorite(true);
    }
  };

  const handleBookVisit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    setVisitFeedback(null);
    const start = new Date(`${visitDate}T${visitHour}:00`);
    const end = new Date(start.getTime() + 60 * 60 * 1000);
    try {
      const res = await apiFetch<{ id: string; observability: ObservabilityInfo }>("/api/visits", {
        method: "POST",
        body: JSON.stringify({
          property_id: id,
          scheduled_start: start.toISOString(),
          scheduled_end: end.toISOString(),
          notes: visitNotes,
        }),
      });
      setVisitFeedback({
        type: "ok",
        text: `Visite enregistrée avec succès (ID: ${res.id.slice(0, 8)}...). Aucun chevauchement détecté.`,
        obs: res.observability,
      });
    } catch (err) {
      setVisitFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Erreur de réservation",
      });
    }
  };

  if (loading) {
    return <div className="max-w-6xl mx-auto p-8 text-center text-slate-500">Chargement de la fiche bien...</div>;
  }
  if (!prop) {
    return <div className="max-w-6xl mx-auto p-8 text-center text-rose-500">Bien introuvable.</div>;
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/recherche" className="inline-flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-300 hover:text-gold-500">
          <ArrowLeft className="w-4 h-4" /> Retour à la recherche
        </Link>
        <ObservabilityBadge data={prop.observability} label="Fiche détaillée" />
      </div>

      {/* Gallery + Header */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 h-80 sm:h-[420px] rounded-2xl overflow-hidden shadow">
          <img src={prop.images?.[0]} alt={prop.title} className="w-full h-full object-cover" />
        </div>
        <div className="grid grid-rows-2 gap-4 h-80 sm:h-[420px]">
          <img
            src={prop.images?.[1] || prop.images?.[0]}
            alt={prop.title}
            className="w-full h-full object-cover rounded-2xl shadow"
          />
          <img
            src={prop.images?.[2] || prop.images?.[0]}
            alt={prop.title}
            className="w-full h-full object-cover rounded-2xl shadow"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
        <div className="lg:col-span-2 space-y-6">
          <div className="p-6 rounded-2xl bg-white dark:bg-navy-800 border border-slate-200 dark:border-slate-700 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="px-2.5 py-1 rounded-full bg-navy-900 text-gold-400 font-semibold uppercase">
                    {prop.transaction_type}
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-navy-900 capitalize font-medium">
                    {prop.property_type}
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold capitalize">
                    {prop.status}
                  </span>
                  <span className="font-mono text-slate-400">{prop.reference_code}</span>
                </div>
                <h1 className="mt-3 font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">{prop.title}</h1>
                <p className="mt-1.5 flex items-center gap-1.5 text-sm text-slate-500 dark:text-slate-400">
                  <MapPin className="w-4 h-4 text-gold-500" /> {prop.address}
                </p>
              </div>

              <div className="text-right">
                <div className="text-2xl sm:text-3xl font-extrabold text-navy-900 dark:text-gold-400">
                  {formatMad(prop.price_mad, prop.transaction_type)}
                </div>
                <div className="text-xs font-mono text-slate-500 mt-1">
                  {Math.round(prop.price_per_m2).toLocaleString("fr-MA")} MAD/m²
                </div>
                {user && (
                  <button
                    type="button"
                    onClick={toggleFavorite}
                    className={`mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition ${
                      isFavorite
                        ? "bg-rose-500/15 border-rose-500/40 text-rose-600"
                        : "border-slate-300 dark:border-slate-600 hover:border-rose-400"
                    }`}
                  >
                    <Heart className={`w-4 h-4 ${isFavorite ? "fill-rose-500 text-rose-500" : ""}`} />
                    {isFavorite ? "Dans mes favoris" : "Ajouter aux favoris"}
                  </button>
                )}
              </div>
            </div>

            <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-navy-900 flex items-center gap-2">
                <Maximize2 className="w-4 h-4 text-gold-500" />
                <div>
                  <div className="text-xs text-slate-500">Surface</div>
                  <div className="font-bold">{prop.surface_m2} m²</div>
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-navy-900 flex items-center gap-2">
                <BedDouble className="w-4 h-4 text-gold-500" />
                <div>
                  <div className="text-xs text-slate-500">Chambres / Pièces</div>
                  <div className="font-bold">{prop.bedrooms} ch. / {prop.rooms} p.</div>
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-navy-900 flex items-center gap-2">
                <Bath className="w-4 h-4 text-gold-500" />
                <div>
                  <div className="text-xs text-slate-500">Salles de bain</div>
                  <div className="font-bold">{prop.bathrooms}</div>
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-navy-900 flex items-center gap-2">
                <Building2 className="w-4 h-4 text-gold-500" />
                <div>
                  <div className="text-xs text-slate-500">Étage</div>
                  <div className="font-bold">{prop.floor !== null && prop.floor !== undefined ? `${prop.floor}e` : "N/A"}</div>
                </div>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-2 text-xs">
              {prop.has_pool && (
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-sky-500/15 text-sky-700 dark:text-sky-300">
                  <Sparkles className="w-3.5 h-3.5" /> Piscine
                </span>
              )}
              {prop.has_garden && (
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                  <Trees className="w-3.5 h-3.5" /> Jardin
                </span>
              )}
              {prop.has_parking && (
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300">
                  <Car className="w-3.5 h-3.5" /> Parking
                </span>
              )}
              {prop.has_elevator && (
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-slate-500/15 text-slate-700 dark:text-slate-300">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Ascenseur
                </span>
              )}
            </div>

            <div className="mt-6">
              <h2 className="font-bold text-slate-900 dark:text-white mb-2">Description</h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{prop.description}</p>
            </div>
          </div>

          {/* Mini-map */}
          <div className="p-4 rounded-2xl bg-white dark:bg-navy-800 border border-slate-200 dark:border-slate-700 shadow-sm">
            <h2 className="font-bold text-slate-900 dark:text-white mb-3">Localisation PostGIS exacte</h2>
            <div ref={mapElRef} className="w-full h-72 rounded-xl overflow-hidden" />
          </div>
        </div>

        {/* Sidebar: Agent + Visit booking */}
        <div className="space-y-6">
          <div className="p-5 rounded-2xl bg-white dark:bg-navy-800 border border-slate-200 dark:border-slate-700 shadow-sm space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-full bg-navy-900 text-gold-400 flex items-center justify-center font-bold">
                <UserCheck className="w-5 h-5" />
              </div>
              <div>
                <div className="font-bold text-slate-900 dark:text-white">{prop.agent?.full_name || "Agent AtlasImmo"}</div>
                <div className="text-xs text-slate-500">{prop.agency?.name}</div>
              </div>
            </div>
            <div className="text-xs space-y-1 text-slate-600 dark:text-slate-300">
              <div className="flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-gold-500" /> {prop.agent?.phone || prop.agency?.phone}
              </div>
              <div>Licence : <span className="font-mono">{prop.agent?.license_number}</span></div>
              {prop.owner && <div>Propriétaire : {prop.owner.full_name} ({prop.owner.owner_type})</div>}
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-white dark:bg-navy-800 border border-gold-500/30 shadow-sm space-y-4">
            <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Calendar className="w-5 h-5 text-gold-500" /> Organiser une visite (1h)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              La contrainte d&apos;exclusion GiST PostgreSQL garantit qu&apos;aucun créneau en double ne peut être réservé
              pour ce bien ou cet agent.
            </p>
            {user ? (
              <form onSubmit={handleBookVisit} className="space-y-3 text-sm">
                <div>
                  <label className="block text-xs font-medium mb-1">Date souhaitée</label>
                  <input
                    type="date"
                    required
                    value={visitDate}
                    onChange={(e) => setVisitDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-navy-900 border border-slate-200 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Créneau horaire</label>
                  <select
                    value={visitHour}
                    onChange={(e) => setVisitHour(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-navy-900 border border-slate-200 dark:border-slate-700"
                  >
                    {["09:00", "10:00", "11:00", "14:00", "15:00", "16:00", "17:00"].map((h) => (
                      <option key={h} value={h}>{h} – {Number(h.slice(0, 2)) + 1}:00</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Notes (optionnel)</label>
                  <textarea
                    rows={2}
                    value={visitNotes}
                    onChange={(e) => setVisitNotes(e.target.value)}
                    placeholder="Questions ou précisions..."
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-navy-900 border border-slate-200 dark:border-slate-700"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-gold-500 hover:bg-gold-400 text-navy-950 font-bold transition shadow"
                >
                  Réserver ce créneau
                </button>

                {visitFeedback && (
                  <div className="space-y-2">
                    <div
                      className={`p-3 rounded-xl text-xs ${
                        visitFeedback.type === "ok"
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40"
                          : "bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/40"
                      }`}
                    >
                      {visitFeedback.text}
                    </div>
                    {visitFeedback.obs && <ObservabilityBadge data={visitFeedback.obs} label="Visite" />}
                  </div>
                )}
              </form>
            ) : (
              <Link
                to="/connexion"
                className="block text-center py-2.5 rounded-xl bg-navy-900 dark:bg-gold-500 text-white dark:text-navy-950 font-semibold text-sm"
              >
                Connectez-vous pour réserver une visite
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
