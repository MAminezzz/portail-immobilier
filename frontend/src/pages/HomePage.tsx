import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, BellRing, Building, CalendarCheck2, Lock, MapPin, Search, ShieldCheck, UserPlus } from "lucide-react";
import { apiFetch, assetUrl } from "../api";
import { AnimatedCounter } from "../components/AnimatedCounter";
import { HeroShowcase } from "../components/HeroShowcase";
import { LuxuryGalleryMarquee } from "../components/LuxuryGalleryMarquee";
import { NeighborhoodCarousel, NeighborhoodMetric } from "../components/NeighborhoodCarousel";
import { PropertyCard } from "../components/PropertyCard";
import { useAuth } from "../context/AuthContext";
import { NeighborhoodSpec, PropertyItem, SearchResponse } from "../types";

const LIFESTYLE_COLLECTIONS = [
  {
    title: "Villas & Piscines Privées",
    subtitle: "Architecture contemporaine & jardins paysagers",
    image: "/images/col-villa-piscine.jpg",
    link: "/recherche?property_type=villa&has_pool=true",
  },
  {
    title: "Appartements Meublés & Design",
    subtitle: "Salons lumineux, finitions nobles & clés en main",
    image: "/images/col-appart-meuble.jpg",
    link: "/recherche?property_type=appartement",
  },
  {
    title: "Riads & Patrimoine Marocain",
    subtitle: "Patios arborés, zellige artisanal & terrasses",
    image: "/images/col-riad-patio.jpg",
    link: "/recherche?property_type=riad",
  },
  {
    title: "Duplex & Penthouses Panoramiques",
    subtitle: "Espaces de réception & vues dégagées",
    image: "/images/col-duplex-design.jpg",
    link: "/recherche?property_type=duplex",
  },
];

export const HomePage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const shouldReduceMotion = useReducedMotion();

  const [q, setQ] = useState("");
  const [city, setCity] = useState("");
  const [neighborhood, setNeighborhood] = useState("");
  const [txType, setTxType] = useState("");
  const [maxPrice, setMaxPrice] = useState("");

  const [neighborhoodSpecs, setNeighborhoodSpecs] = useState<NeighborhoodSpec[]>([]);
  const [featured, setFeatured] = useState<PropertyItem[]>([]);
  const [overview, setOverview] = useState<{ counts: Record<string, number> } | null>(null);
  const [marketStats, setMarketStats] = useState<{
    venteCities: Array<{ city: string; count: number; avg_price_m2: number }>;
    locationCities: Array<{ city: string; count: number; avg_price_m2: number }>;
    venteNeighborhoods: NeighborhoodMetric[];
    locationNeighborhoods: NeighborhoodMetric[];
  } | null>(null);

  useEffect(() => {
    apiFetch<SearchResponse>("/api/properties/search", {
      method: "POST",
      body: JSON.stringify({ page: 1, page_size: 6, sort_by: "newest" }),
    })
      .then((res) => setFeatured(res.items))
      .catch(() => {});

    apiFetch<{ counts: Record<string, number> }>("/api/analytics/overview")
      .then(setOverview)
      .catch(() => {});

    apiFetch<{ items: NeighborhoodSpec[] }>("/api/reference/neighborhoods")
      .then((res) => setNeighborhoodSpecs(res.items))
      .catch(() => {});

    apiFetch<{
      vente: {
        cities: Array<{ city: string; count: number; avg_price_m2: number }>;
        neighborhoods: NeighborhoodMetric[];
      };
      location: {
        cities: Array<{ city: string; count: number; avg_price_m2: number }>;
        neighborhoods: NeighborhoodMetric[];
      };
    }>("/api/analytics/price-per-m2")
      .then((res) =>
        setMarketStats({
          venteCities: res.vente.cities,
          locationCities: res.location.cities,
          venteNeighborhoods: res.vente.neighborhoods,
          locationNeighborhoods: res.location.neighborhoods,
        })
      )
      .catch(() => {});
  }, []);

  const filteredNeighborhoods = useMemo(() => {
    if (!city) return neighborhoodSpecs;
    return neighborhoodSpecs.filter((n) => n.city === city);
  }, [city, neighborhoodSpecs]);

  const cityList = useMemo(() => {
    const fromSpecs = Array.from(new Set(neighborhoodSpecs.map((n) => n.city)));
    return fromSpecs.length > 0
      ? fromSpecs
      : ["Casablanca", "Rabat", "Marrakech", "Tanger", "Agadir", "Fès", "Meknès", "Tétouan"];
  }, [neighborhoodSpecs]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (city) params.set("city", city);
    if (neighborhood) params.set("neighborhood", neighborhood);
    if (txType) params.set("transaction_type", txType);
    if (maxPrice) params.set("max_price", maxPrice);
    navigate(`/recherche?${params.toString()}`);
  };

  const totalProperties = overview?.counts.properties ?? 30000;
  const totalCities = marketStats?.venteCities.length || cityList.length || 8;
  const totalNeighborhoods = overview?.counts.neighborhoods ?? 31;
  const totalAgencies = overview?.counts.agencies ?? 6;

  return (
    <div className="pb-6">
      {/* Real Architectural & Furnished Interior Interactive Hero */}
      <HeroShowcase
        badgeText="Immobilier d'Exception au Maroc · Vente & Location de Prestige"
        titlePrefix="Trouvez votre bien idéal parmi"
        highlightedCount={totalProperties.toLocaleString("fr-MA")}
        titleSuffix="propriétés d'exception"
        subtitle="Villas contemporaines, riads authentiques et appartements design sélectionnés dans les plus beaux quartiers du Royaume. Recherche sur carte, prise de rendez-vous en ligne et alertes personnalisées."
      >
        {/* Frosted glass luxury bar: full search when logged in, member invitation when logged out */}
        {user ? (
          <form
            onSubmit={handleSearch}
            className="mt-8 p-4 sm:p-5 rounded-2xl glass-panel shadow-[0_24px_60px_-15px_rgba(0,0,0,0.65)] grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-3 text-white"
          >
            <div className="lg:col-span-3 relative">
              <Search className="w-4 h-4 text-gold-400 absolute left-3.5 top-3.5" />
              <input
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Villa Anfa, riad médina..."
                aria-label="Recherche par mots-clés"
                className="w-full pl-10 pr-3 py-2.5 rounded-xl bg-navy-950/80 border border-white/15 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-gold-400 focus:border-transparent"
              />
            </div>

            <select
              value={txType}
              onChange={(e) => setTxType(e.target.value)}
              aria-label="Acheter ou Louer"
              className="lg:col-span-2 px-3 py-2.5 rounded-xl bg-navy-950/80 border border-white/15 text-sm text-white focus:outline-none focus:ring-2 focus:ring-gold-400"
            >
              <option value="">Acheter / Louer</option>
              <option value="vente">Acheter (Vente)</option>
              <option value="location">Louer (Location)</option>
            </select>

            <select
              value={city}
              onChange={(e) => {
                setCity(e.target.value);
                setNeighborhood("");
              }}
              aria-label="Ville"
              className="lg:col-span-2 px-3 py-2.5 rounded-xl bg-navy-950/80 border border-white/15 text-sm text-white focus:outline-none focus:ring-2 focus:ring-gold-400"
            >
              <option value="">Toutes les villes</option>
              {cityList.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              value={neighborhood}
              onChange={(e) => setNeighborhood(e.target.value)}
              aria-label="Quartier"
              className="lg:col-span-2 px-3 py-2.5 rounded-xl bg-navy-950/80 border border-white/15 text-sm text-white focus:outline-none focus:ring-2 focus:ring-gold-400"
            >
              <option value="">Tous les quartiers</option>
              {filteredNeighborhoods.map((n) => (
                <option key={n.id} value={n.name}>
                  {city ? n.name : `${n.name} (${n.city})`}
                </option>
              ))}
            </select>

            <div className="lg:col-span-3 flex gap-2">
              <input
                type="number"
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                placeholder="Budget max"
                aria-label="Budget maximum en MAD"
                className="w-full min-w-[115px] px-3 py-2.5 rounded-xl bg-navy-950/80 border border-white/15 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-gold-400"
              />
              <button
                type="submit"
                className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-gold-400 to-gold-500 hover:from-gold-300 hover:to-gold-400 text-navy-950 font-bold text-sm transition shrink-0 shadow-[0_6px_20px_rgba(212,175,55,0.4)] cursor-pointer"
              >
                Chercher
              </button>
            </div>
          </form>
        ) : (
          <div className="mt-8 p-5 rounded-2xl glass-panel shadow-[0_24px_60px_-15px_rgba(0,0,0,0.65)] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-gold-500/20 border border-gold-400/40 text-gold-300 flex items-center justify-center shrink-0">
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <div className="font-display font-bold text-base sm:text-lg text-white">
                  Accédez à la recherche personnalisée &amp; aux fiches détaillées
                </div>
                <p className="text-xs text-slate-300 mt-0.5">
                  Parcourez librement les propriétés ci-dessous, puis connectez-vous pour rechercher sur carte et consulter les détails.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <a
                href="#selection-prestige"
                className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs sm:text-sm font-semibold transition"
              >
                Voir les biens ↓
              </a>
              <Link
                to="/connexion?mode=register"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#F3D98B] via-[#E5C158] to-[#D4AF37] hover:from-[#FDE68A] hover:to-[#E5C158] text-navy-950 text-xs sm:text-sm font-bold shadow-[0_6px_22px_rgba(212,175,55,0.4)] transition"
              >
                <UserPlus className="w-4 h-4" /> S&apos;inscrire / Connexion
              </Link>
            </div>
          </div>
        )}

        {/* Animated Live Counters */}
        <div className="mt-7 grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 max-w-2xl">
          <div className="px-4 py-3 rounded-xl glass-panel">
            <div className="text-gold-300 font-display font-bold text-2xl">
              <AnimatedCounter value={totalProperties} />
            </div>
            <div className="text-slate-300 text-xs mt-0.5">Biens disponibles</div>
          </div>
          <div className="px-4 py-3 rounded-xl glass-panel">
            <div className="text-gold-300 font-display font-bold text-2xl">
              <AnimatedCounter value={totalCities} duration={0.9} />
            </div>
            <div className="text-slate-300 text-xs mt-0.5">Villes couvertes</div>
          </div>
          <div className="px-4 py-3 rounded-xl glass-panel">
            <div className="text-gold-300 font-display font-bold text-2xl">
              <AnimatedCounter value={totalNeighborhoods} duration={1.1} />
            </div>
            <div className="text-slate-300 text-xs mt-0.5">Quartiers d&apos;exception</div>
          </div>
          <div className="px-4 py-3 rounded-xl glass-panel">
            <div className="text-gold-300 font-display font-bold text-2xl">
              <AnimatedCounter value={totalAgencies} duration={0.8} />
            </div>
            <div className="text-slate-300 text-xs mt-0.5">Agences partenaires</div>
          </div>
        </div>
      </HeroShowcase>

      {/* Pure Commercial Value Pillars */}
      <motion.section
        initial={shouldReduceMotion ? false : { opacity: 0.92, y: 18 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.02 }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        className="max-w-7xl mx-auto px-4 sm:px-6 -mt-8 relative z-20"
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-5 rounded-2xl bg-ivory-50 dark:bg-navy-800 border border-ivory-300/90 dark:border-gold-500/20 shadow-[0_14px_34px_-14px_rgba(13,27,54,0.16)] hover:border-gold-500/60 transition">
            <div className="w-10 h-10 rounded-xl bg-gold-500/15 text-gold-600 dark:text-gold-300 flex items-center justify-center mb-3">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <h3 className="font-display font-bold text-lg text-navy-900 dark:text-white">
              Biens Vérifiés &amp; Certifiés
            </h3>
            <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Chaque annonce est validée par nos agences partenaires avec localisation exacte, surfaces contrôlées et
              prix transparents en Dirhams.
            </p>
          </div>
          <div className="p-5 rounded-2xl bg-ivory-50 dark:bg-navy-800 border border-ivory-300/90 dark:border-gold-500/20 shadow-[0_14px_34px_-14px_rgba(13,27,54,0.16)] hover:border-gold-500/60 transition">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 flex items-center justify-center mb-3">
              <CalendarCheck2 className="w-5 h-5" />
            </div>
            <h3 className="font-display font-bold text-lg text-navy-900 dark:text-white">
              Visites Privées Sur-Mesure
            </h3>
            <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Choisissez votre créneau horaire directement depuis la fiche du bien et recevez une confirmation dédiée
              de votre conseiller immobilier.
            </p>
          </div>
          <div className="p-5 rounded-2xl bg-ivory-50 dark:bg-navy-800 border border-ivory-300/90 dark:border-gold-500/20 shadow-[0_14px_34px_-14px_rgba(13,27,54,0.16)] hover:border-gold-500/60 transition flex flex-col justify-between">
            <div>
              <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300 flex items-center justify-center mb-3">
                <BellRing className="w-5 h-5" />
              </div>
              <h3 className="font-display font-bold text-lg text-navy-900 dark:text-white">
                Alertes Immobilières Temps Réel
              </h3>
              <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Enregistrez votre recherche par quartier, budget ou zone dessinée sur carte et soyez prévenu en
                avant-première par e-mail.
              </p>
            </div>
            <Link
              to="/recherche"
              className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-gold-600 dark:text-gold-400 hover:underline"
            >
              Démarrer une recherche <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </motion.section>

      {/* Auto-gliding Dual-Track Architectural & Interior Photo Marquee */}
      <LuxuryGalleryMarquee />

      {/* Interactive Furnished Interiors & Architectural Collections */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 mt-16">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
          <div>
            <span className="text-xs font-semibold uppercase tracking-[0.2em] text-gold-600 dark:text-gold-400">
              Art de vivre &amp; Intérieurs
            </span>
            <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
              Collections par style de bien
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Découvrez nos espaces meublés, riads d&apos;époque et résidences contemporaines.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {LIFESTYLE_COLLECTIONS.map((col) => (
            <Link
              key={col.title}
              to={col.link}
              className="group relative h-72 rounded-2xl overflow-hidden shadow-lg border border-slate-200/80 dark:border-slate-700/80"
            >
              <img
                src={assetUrl(col.image)}
                alt={col.title}
                className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700 ease-out"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-navy-950 via-navy-950/45 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-5 text-white">
                <h3 className="font-display text-xl font-bold group-hover:text-gold-300 transition">
                  {col.title}
                </h3>
                <p className="mt-1 text-xs text-slate-200 leading-relaxed">{col.subtitle}</p>
                <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-gold-300">
                  Découvrir <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Popular Neighborhoods Carousel */}
      {marketStats && (
        <NeighborhoodCarousel
          venteNeighborhoods={marketStats.venteNeighborhoods}
          locationNeighborhoods={marketStats.locationNeighborhoods}
        />
      )}

      {/* Moroccan Cities Price/m2 preview */}
      {marketStats && (
        <motion.section
          initial={shouldReduceMotion ? false : { opacity: 0.92, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.04 }}
          transition={{ duration: 0.35 }}
          className="max-w-7xl mx-auto px-4 sm:px-6 mt-16"
        >
          <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
            <div>
              <span className="text-xs font-semibold uppercase tracking-[0.2em] text-gold-600 dark:text-gold-400">
                Tendances nationales
              </span>
              <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
                Marché immobilier par ville (Prix moyen au m²)
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                Baromètre actualisé en Dirhams marocains séparant Vente et Location.
              </p>
            </div>
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-gold-600 dark:text-gold-400 hover:underline"
            >
              Voir l&apos;observatoire complet <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {marketStats.venteCities.slice(0, 8).map((vc) => {
              const lc = marketStats.locationCities.find((l) => l.city === vc.city);
              return (
                <Link
                  key={vc.city}
                  to={`/recherche?city=${encodeURIComponent(vc.city)}`}
                  className="group p-4 rounded-2xl bg-ivory-50 dark:bg-navy-800 border border-ivory-300/90 dark:border-gold-500/20 hover:border-gold-500 transition shadow-sm hover:shadow-[0_14px_30px_-14px_rgba(201,154,46,0.35)]"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-display font-bold text-lg text-navy-900 dark:text-white flex items-center gap-1.5 group-hover:text-gold-600 dark:group-hover:text-gold-400 transition">
                      <MapPin className="w-4 h-4 text-gold-500" /> {vc.city}
                    </span>
                    <span className="text-xs px-2.5 py-0.5 rounded-full bg-ivory-200 dark:bg-navy-900 text-navy-800 dark:text-slate-300 font-medium">
                      {vc.count.toLocaleString("fr-MA")} ventes
                    </span>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                    <div className="p-2.5 rounded-xl bg-white dark:bg-navy-900 border border-ivory-200 dark:border-transparent">
                      <div className="text-slate-500 dark:text-slate-400">Vente / m²</div>
                      <div className="font-mono font-bold text-navy-900 dark:text-gold-400 mt-0.5">
                        {Math.round(vc.avg_price_m2).toLocaleString("fr-MA")} MAD
                      </div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-white dark:bg-navy-900 border border-ivory-200 dark:border-transparent">
                      <div className="text-slate-500 dark:text-slate-400">Location / m²</div>
                      <div className="font-mono font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">
                        {lc ? `${Math.round(lc.avg_price_m2)} MAD` : "—"}
                      </div>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </motion.section>
      )}

      {/* Featured listings with interactive photos + 3D tilt */}
      <motion.section
        id="selection-prestige"
        initial={shouldReduceMotion ? false : { opacity: 0.92, y: 18 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.04 }}
        transition={{ duration: 0.35 }}
        className="max-w-7xl mx-auto px-4 sm:px-6 mt-16"
      >
        <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
          <div>
            <span className="text-xs font-semibold uppercase tracking-[0.2em] text-gold-600 dark:text-gold-400">
              Sélection Prestige
            </span>
            <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Building className="w-6 h-6 text-gold-500" /> Dernières annonces publiées
            </h2>
          </div>
          <Link
            to="/recherche"
            className="px-5 py-2.5 rounded-xl bg-navy-900 dark:bg-gold-500 text-white dark:text-navy-950 font-semibold text-sm hover:opacity-90 transition shadow-md"
          >
            Explorer les {totalProperties.toLocaleString("fr-MA")} biens →
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {featured.map((p) => (
            <PropertyCard key={p.id} property={p} />
          ))}
        </div>
      </motion.section>
    </div>
  );
};
