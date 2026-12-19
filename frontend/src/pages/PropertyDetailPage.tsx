import React, { useEffect, useRef, useState } from "react";
import { useParams, Link } from "react-router-dom";
import L from "leaflet";
import {
  AlertCircle,
  ArrowLeft,
  Bath,
  BedDouble,
  Building2,
  Calendar,
  Car,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Heart,
  MapPin,
  Maximize2,
  Phone,
  Sparkles,
  Trees,
  UserCheck,
} from "lucide-react";
import { apiFetch, assetUrl, formatMad } from "../api";
import { PropertyCard } from "../components/PropertyCard";
import { useAuth } from "../context/AuthContext";
import { NeighborhoodSpec, PropertyItem, SearchResponse } from "../types";

export const PropertyDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);

  const [prop, setProp] = useState<PropertyItem | null>(null);
  const [neighborhoodSpec, setNeighborhoodSpec] = useState<NeighborhoodSpec | null>(null);
  const [similar, setSimilar] = useState<PropertyItem[]>([]);
  const [activePhoto, setActivePhoto] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isFavorite, setIsFavorite] = useState(false);

  const [visitDate, setVisitDate] = useState(() => {
    const d = new Date(Date.now() + 86400000);
    return d.toISOString().slice(0, 10);
  });
  const [visitHour, setVisitHour] = useState("10:00");
  const [visitNotes, setVisitNotes] = useState("");
  const [visitFeedback, setVisitFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [bookedSlots, setBookedSlots] = useState<
    Array<{ scheduled_start: string; scheduled_end: string; status: string; is_mine: boolean }>
  >([]);
  const [myPropertyVisits, setMyPropertyVisits] = useState<
    Array<{
      id: string;
      scheduled_start: string;
      scheduled_end: string;
      status: string;
      notes: string | null;
      agent_name: string;
      agent_phone: string | null;
    }>
  >([]);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    setLoadError(null);
    setActivePhoto(0);
    setSimilar([]);

    apiFetch<PropertyItem>(`/api/properties/${id}`)
      .then((item) => {
        setProp(item);
        apiFetch<{ items: NeighborhoodSpec[] }>(`/api/reference/neighborhoods?city=${encodeURIComponent(item.city)}`)
          .then((nbRes) => {
            const match = nbRes.items.find((n) => n.name === item.neighborhood);
            setNeighborhoodSpec(match || null);
          })
          .catch(() => setNeighborhoodSpec(null));
        return apiFetch<SearchResponse>("/api/properties/search", {
          method: "POST",
          body: JSON.stringify({
            city: item.city,
            transaction_type: item.transaction_type,
            property_type: item.property_type,
            page: 1,
            page_size: 6,
            sort_by: "newest",
          }),
        });
      })
      .then((simRes) => {
        setSimilar(simRes.items.filter((x) => x.id !== id).slice(0, 3));
      })
      .catch((err) => {
        setLoadError(err instanceof Error ? err.message : "Impossible de charger ce bien.");
      })
      .finally(() => setLoading(false));
  }, [id]);

  const loadPropertyVisits = () => {
    if (!user || !id) return;
    apiFetch<{
      booked_slots: typeof bookedSlots;
      my_visits: typeof myPropertyVisits;
    }>(`/api/visits/property/${id}`)
      .then((res) => {
        setBookedSlots(res.booked_slots || []);
        setMyPropertyVisits(res.my_visits || []);
      })
      .catch(() => {});
  };

  useEffect(() => {
    if (!user || !id) return;
    apiFetch<{ property_ids: string[] }>("/api/favorites")
      .then((res) => setIsFavorite(res.property_ids.includes(id)))
      .catch(() => {});
    loadPropertyVisits();
  }, [user, id]);

  useEffect(() => {
    if (!prop || loading || !mapElRef.current) return;
    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
    }
    const lat = prop.latitude ?? prop.location.lat;
    const lon = prop.longitude ?? prop.location.lon;
    const map = L.map(mapElRef.current, { center: [lat, lon], zoom: 14 });
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap",
    }).addTo(map);
    if (neighborhoodSpec && neighborhoodSpec.polygon.length >= 3) {
      L.polygon(
        neighborhoodSpec.polygon.map((pt) => [pt.lat, pt.lon] as [number, number]),
        { color: "#0284C7", weight: 2, fillColor: "#38BDF8", fillOpacity: 0.12, dashArray: "5 4" }
      )
        .addTo(map)
        .bindTooltip(`Quartier ${neighborhoodSpec.name} (${neighborhoodSpec.city})`);
    }
    L.circleMarker([lat, lon], {
      radius: 10,
      color: "#0D1B36",
      weight: 3,
      fillColor: "#DFB84D",
      fillOpacity: 1,
    })
      .addTo(map)
      .bindPopup(
        `<b>${prop.title}</b><br/>${prop.neighborhood}, ${prop.city}<br/>${prop.address}<br/><span style="font-family:monospace;font-size:11px">GPS : ${lat.toFixed(5)}, ${lon.toFixed(5)}</span>`
      )
      .openPopup();
    mapRef.current = map;
    const t = setTimeout(() => map.invalidateSize(), 150);

    return () => {
      clearTimeout(t);
      map.remove();
      mapRef.current = null;
    };
  }, [prop, neighborhoodSpec, loading]);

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
    if (!user || !id) return;
    setVisitFeedback(null);
    const start = new Date(`${visitDate}T${visitHour}:00`);
    const end = new Date(start.getTime() + 60 * 60 * 1000);
    try {
      const res = await apiFetch<{ id: string }>("/api/visits", {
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
        text: `Demande enregistrée (Réf. ${res.id.slice(0, 8)}). Une confirmation vous a été envoyée par e-mail et dans vos notifications.`,
      });
      window.dispatchEvent(new Event("atlas-notifications-updated"));
      loadPropertyVisits();
    } catch (err) {
      setVisitFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Erreur de réservation",
      });
    }
  };

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6" aria-busy="true">
        <div className="h-6 w-40 rounded-lg bg-ivory-200 dark:bg-navy-800 animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 h-96 rounded-2xl bg-ivory-200 dark:bg-navy-800 animate-pulse" />
          <div className="h-96 rounded-2xl bg-ivory-200 dark:bg-navy-800 animate-pulse" />
        </div>
      </div>
    );
  }

  if (loadError || !prop) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-rose-500/15 text-rose-600 flex items-center justify-center">
          <AlertCircle className="w-7 h-7" />
        </div>
        <h1 className="font-display text-2xl font-bold text-navy-900 dark:text-white">
          {loadError || "Bien introuvable"}
        </h1>
        <Link
          to="/recherche"
          className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-navy-900 text-gold-300 text-sm font-semibold"
        >
          <ArrowLeft className="w-4 h-4" /> Retour à la recherche
        </Link>
      </div>
    );
  }

  const gallery =
    prop.images && prop.images.length > 0
      ? prop.images
      : ["/images/hero-villa-anfa.jpg", "/images/gal-salon-luxe.jpg", "/images/gal-suite-parentale.jpg"];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/recherche"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-gold-600 transition"
        >
          <ArrowLeft className="w-4 h-4" /> Retour à la recherche
        </Link>
      </div>

      {/* Interactive Gallery */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 relative h-80 sm:h-[440px] rounded-2xl overflow-hidden shadow-lg border border-ivory-300 dark:border-gold-500/20 group">
          <img
            src={assetUrl(gallery[activePhoto])}
            alt={`${prop.title} — vue ${activePhoto + 1}`}
            onError={(e) => {
              const img = e.currentTarget;
              const fb = assetUrl("/images/hero-villa-anfa.jpg");
              if (!img.src.endsWith("/images/hero-villa-anfa.jpg")) img.src = fb;
            }}
            className="w-full h-full object-cover transition-transform duration-500"
          />
          {gallery.length > 1 && (
            <>
              <button
                type="button"
                onClick={() => setActivePhoto((p) => (p - 1 + gallery.length) % gallery.length)}
                aria-label="Photo précédente"
                className="absolute left-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-navy-950/70 hover:bg-gold-400 text-white hover:text-navy-950 transition shadow cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => setActivePhoto((p) => (p + 1) % gallery.length)}
                aria-label="Photo suivante"
                className="absolute right-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-navy-950/70 hover:bg-gold-400 text-white hover:text-navy-950 transition shadow cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
              <div className="absolute bottom-3 right-3 px-2.5 py-1 rounded-full bg-navy-950/75 text-gold-300 text-xs font-mono">
                {activePhoto + 1} / {gallery.length}
              </div>
            </>
          )}
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-1 lg:grid-rows-2 gap-4 h-40 lg:h-[440px]">
          {gallery.slice(0, 2).map((src, idx) => (
            <button
              key={`${src}-${idx}`}
              type="button"
              onClick={() => setActivePhoto(idx)}
              aria-label={`Afficher photo ${idx + 1}`}
              className={`relative rounded-2xl overflow-hidden shadow border-2 transition cursor-pointer ${
                activePhoto === idx ? "border-gold-500" : "border-transparent opacity-85 hover:opacity-100"
              }`}
            >
              <img
                src={assetUrl(src)}
                alt={`${prop.title} miniature ${idx + 1}`}
                onError={(e) => {
                  const img = e.currentTarget;
                  const fb = assetUrl("/images/gal-salon-luxe.jpg");
                  if (!img.src.endsWith("/images/gal-salon-luxe.jpg")) img.src = fb;
                }}
                className="w-full h-full object-cover"
              />
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
        <div className="lg:col-span-2 space-y-6">
          <div className="p-6 rounded-2xl bg-ivory-50 dark:bg-navy-800 border border-ivory-300/90 dark:border-gold-500/20 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="px-2.5 py-1 rounded-full bg-navy-900 text-gold-400 font-semibold uppercase">
                    {prop.transaction_type}
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-ivory-200 dark:bg-navy-900 capitalize font-medium">
                    {prop.property_type}
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold capitalize">
                    {prop.status}
                  </span>
                  <span className="font-mono text-slate-400">{prop.reference_code}</span>
                </div>
                <h1 className="mt-3 font-display text-2xl sm:text-3xl font-bold text-navy-900 dark:text-white">
                  {prop.title}
                </h1>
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
                    className={`mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                      isFavorite
                        ? "bg-rose-500/15 border-rose-500/40 text-rose-600"
                        : "border-ivory-300 dark:border-slate-600 hover:border-rose-400"
                    }`}
                  >
                    <Heart className={`w-4 h-4 ${isFavorite ? "fill-rose-500 text-rose-500" : ""}`} />
                    {isFavorite ? "Dans mes favoris" : "Ajouter aux favoris"}
                  </button>
                )}
              </div>
            </div>

            <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
              <div className="p-3 rounded-xl bg-white dark:bg-navy-900 border border-ivory-200 dark:border-transparent flex items-center gap-2">
                <Maximize2 className="w-4 h-4 text-gold-500" />
                <div>
                  <div className="text-xs text-slate-500">Surface</div>
                  <div className="font-bold">{prop.surface_m2} m²</div>
                </div>
              </div>
              <div className="p-3 rounded-xl bg-white dark:bg-navy-900 border border-ivory-200 dark:border-transparent flex items-center gap-2">
                <BedDouble className="w-4 h-4 text-gold-500" />
                <div>
                  <div className="text-xs text-slate-500">Chambres / Pièces</div>
                  <div className="font-bold">
                    {prop.bedrooms} ch. / {prop.rooms} p.
                  </div>
                </div>
              </div>
              <div className="p-3 rounded-xl bg-white dark:bg-navy-900 border border-ivory-200 dark:border-transparent flex items-center gap-2">
                <Bath className="w-4 h-4 text-gold-500" />
                <div>
                  <div className="text-xs text-slate-500">Salles de bain</div>
                  <div className="font-bold">{prop.bathrooms}</div>
                </div>
              </div>
              <div className="p-3 rounded-xl bg-white dark:bg-navy-900 border border-ivory-200 dark:border-transparent flex items-center gap-2">
                <Building2 className="w-4 h-4 text-gold-500" />
                <div>
                  <div className="text-xs text-slate-500">Étage</div>
                  <div className="font-bold">
                    {prop.floor !== null && prop.floor !== undefined ? `${prop.floor}e` : "N/A"}
                  </div>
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
              <h2 className="font-bold text-navy-900 dark:text-white mb-2">Description</h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{prop.description}</p>
            </div>
          </div>

          {/* Mini-map & exact localization */}
          <div className="p-5 rounded-2xl bg-ivory-50 dark:bg-navy-800 border border-ivory-300/90 dark:border-gold-500/20 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-bold text-navy-900 dark:text-white flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-gold-500" /> Localisation exacte &amp; Quartier
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {prop.address} · <strong>{prop.neighborhood}</strong>, {prop.city}
                </p>
              </div>
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${prop.latitude ?? prop.location.lat},${prop.longitude ?? prop.location.lon}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-navy-900 hover:bg-navy-800 text-gold-300 text-xs font-semibold transition"
              >
                Ouvrir dans Google Maps <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
            <div ref={mapElRef} className="w-full h-72 rounded-xl overflow-hidden" />
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 pt-1">
              <span>Secteur délimité PostGIS : <strong>{prop.neighborhood}</strong> ({prop.city})</span>
              <span className="font-mono">
                GPS : {(prop.latitude ?? prop.location.lat).toFixed(5)}, {(prop.longitude ?? prop.location.lon).toFixed(5)}
              </span>
            </div>
          </div>
        </div>

        {/* Sidebar: Agent + Visit booking */}
        <div className="space-y-6">
          <div className="p-5 rounded-2xl bg-ivory-50 dark:bg-navy-800 border border-ivory-300/90 dark:border-gold-500/20 shadow-sm space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-full bg-navy-900 text-gold-400 flex items-center justify-center font-bold">
                <UserCheck className="w-5 h-5" />
              </div>
              <div>
                <div className="font-bold text-navy-900 dark:text-white">{prop.agent?.full_name || "Agent AtlasImmo"}</div>
                <div className="text-xs text-slate-500">{prop.agency?.name}</div>
              </div>
            </div>
            <div className="text-xs space-y-1 text-slate-600 dark:text-slate-300">
              <div className="flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-gold-500" /> {prop.agent?.phone || prop.agency?.phone}
              </div>
              <div>
                Licence : <span className="font-mono">{prop.agent?.license_number}</span>
              </div>
              {prop.owner && (
                <div>
                  Propriétaire : {prop.owner.full_name} ({prop.owner.owner_type})
                </div>
              )}
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-ivory-50 dark:bg-navy-800 border border-gold-500/40 shadow-[0_14px_34px_-14px_rgba(201,154,46,0.25)] space-y-4">
            <h3 className="font-bold text-navy-900 dark:text-white flex items-center gap-2">
              <Calendar className="w-5 h-5 text-gold-500" /> Organiser une visite (1h)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Disponibilité vérifiée en temps réel avec confirmation directe de votre conseiller immobilier.
            </p>

            {/* Show client's active or confirmed visits on this property */}
            {user && myPropertyVisits.length > 0 && (
              <div className="space-y-2">
                {myPropertyVisits.map((mv) => {
                  const isConfirmed = mv.status === "confirmee";
                  return (
                    <div
                      key={mv.id}
                      className={`p-3.5 rounded-xl border text-xs space-y-1.5 ${
                        isConfirmed
                          ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-900 dark:text-emerald-200"
                          : "bg-amber-500/15 border-amber-500/40 text-amber-900 dark:text-amber-200"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 font-bold">
                        <span className="inline-flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          {isConfirmed ? "Visite confirmée par votre conseiller" : "Demande en attente de confirmation"}
                        </span>
                      </div>
                      <div className="font-mono text-[11px]">
                        {new Date(mv.scheduled_start).toLocaleDateString("fr-FR", {
                          weekday: "long",
                          day: "numeric",
                          month: "long",
                        })}{" "}
                        ·{" "}
                        {new Date(mv.scheduled_start).toLocaleTimeString("fr-FR", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}{" "}
                        –{" "}
                        {new Date(mv.scheduled_end).toLocaleTimeString("fr-FR", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </div>
                      <div className="flex items-center justify-between pt-0.5">
                        <span className="opacity-85">Conseiller : {mv.agent_name}</span>
                        <Link to="/visites" className="font-bold underline hover:opacity-80">
                          Voir mon agenda →
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Show other confirmed/reserved slots on this property so users see accepted visits clearly */}
            {user && bookedSlots.filter((s) => !s.is_mine).length > 0 && (
              <div className="p-3 rounded-xl bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300 space-y-1">
                <div className="font-semibold text-navy-900 dark:text-gold-300">
                  Créneaux déjà réservés sur ce bien :
                </div>
                {bookedSlots
                  .filter((s) => !s.is_mine)
                  .slice(0, 4)
                  .map((s, idx) => (
                    <div key={idx} className="flex items-center justify-between font-mono">
                      <span>
                        {new Date(s.scheduled_start).toLocaleDateString("fr-FR")} ·{" "}
                        {new Date(s.scheduled_start).toLocaleTimeString("fr-FR", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-navy-800 text-[10px]">
                        {s.status === "confirmee" ? "Confirmé" : "Réservé"}
                      </span>
                    </div>
                  ))}
              </div>
            )}

            {user ? (
              <form onSubmit={handleBookVisit} className="space-y-3 text-sm">
                <div>
                  <label htmlFor="visit-date" className="block text-xs font-medium mb-1">
                    Date souhaitée
                  </label>
                  <input
                    id="visit-date"
                    type="date"
                    required
                    value={visitDate}
                    onChange={(e) => setVisitDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label htmlFor="visit-hour" className="block text-xs font-medium mb-1">
                    Créneau horaire
                  </label>
                  <select
                    id="visit-hour"
                    value={visitHour}
                    onChange={(e) => setVisitHour(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700"
                  >
                    {["09:00", "10:00", "11:00", "14:00", "15:00", "16:00", "17:00"].map((h) => {
                      const slotStart = new Date(`${visitDate}T${h}:00`);
                      const slotEnd = new Date(slotStart.getTime() + 60 * 60 * 1000);
                      const matchedSlot = bookedSlots.find((s) => {
                        const sStart = new Date(s.scheduled_start);
                        const sEnd = new Date(s.scheduled_end);
                        return sStart < slotEnd && sEnd > slotStart;
                      });
                      const labelSuffix = matchedSlot
                        ? matchedSlot.is_mine
                          ? matchedSlot.status === "confirmee"
                            ? " · Votre visite confirmée"
                            : " · Votre demande en attente"
                          : matchedSlot.status === "confirmee"
                            ? " · Indisponible (Confirmé)"
                            : " · Indisponible (Réservé)"
                        : "";
                      return (
                        <option key={h} value={h} disabled={Boolean(matchedSlot)}>
                          {h} – {Number(h.slice(0, 2)) + 1}:00{labelSuffix}
                        </option>
                      );
                    })}
                  </select>
                </div>
                <div>
                  <label htmlFor="visit-notes" className="block text-xs font-medium mb-1">
                    Notes (optionnel)
                  </label>
                  <textarea
                    id="visit-notes"
                    rows={2}
                    value={visitNotes}
                    onChange={(e) => setVisitNotes(e.target.value)}
                    placeholder="Questions ou précisions..."
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-navy-900 border border-ivory-300 dark:border-slate-700"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-gold-500 hover:bg-gold-400 text-navy-950 font-bold transition shadow cursor-pointer"
                >
                  Réserver ce créneau
                </button>

                {visitFeedback && (
                  <div
                    role="status"
                    className={`p-3 rounded-xl text-xs ${
                      visitFeedback.type === "ok"
                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40"
                        : "bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/40"
                    }`}
                  >
                    {visitFeedback.text}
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

      {/* Similar Properties Section */}
      {similar.length > 0 && (
        <section className="pt-8 border-t border-ivory-300 dark:border-gold-500/20 space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <span className="text-xs font-semibold uppercase tracking-[0.2em] text-gold-600 dark:text-gold-400">
                À découvrir également
              </span>
              <h2 className="mt-1 font-display text-2xl font-bold text-navy-900 dark:text-white">
                Biens similaires à {prop.city}
              </h2>
            </div>
            <Link
              to={`/recherche?city=${encodeURIComponent(prop.city)}&transaction_type=${prop.transaction_type}`}
              className="text-sm font-semibold text-gold-600 dark:text-gold-400 hover:underline"
            >
              Voir tout à {prop.city} →
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {similar.map((item) => (
              <PropertyCard key={item.id} property={item} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
