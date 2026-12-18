import React, { useRef } from "react";
import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowUpRight, ChevronLeft, ChevronRight, MapPin } from "lucide-react";
import { assetUrl } from "../api";

export interface NeighborhoodMetric {
  city: string;
  neighborhood: string;
  count: number;
  avg_price_m2: number;
}

interface NeighborhoodCarouselProps {
  venteNeighborhoods: NeighborhoodMetric[];
  locationNeighborhoods: NeighborhoodMetric[];
}

const CITY_PHOTOS: Record<string, string> = {
  Casablanca: "/images/hero-villa-anfa.jpg",
  Rabat: "/images/col-villa-piscine.jpg",
  Marrakech: "/images/hero-riad-marrakech.jpg",
  Tanger: "/images/hero-salon-rabat.jpg",
  Agadir: "/images/hero-villa-tanger.jpg",
  "Fès": "/images/col-riad-patio.jpg",
  "Meknès": "/images/col-appart-meuble.jpg",
  "Tétouan": "/images/col-duplex-design.jpg",
};

export const NeighborhoodCarousel: React.FC<NeighborhoodCarouselProps> = ({
  venteNeighborhoods,
  locationNeighborhoods,
}) => {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const shouldReduceMotion = useReducedMotion();

  if (!venteNeighborhoods || venteNeighborhoods.length === 0) return null;

  const locationLookup = new Map<string, NeighborhoodMetric>();
  locationNeighborhoods.forEach((n) => {
    locationLookup.set(`${n.city}::${n.neighborhood}`, n);
  });

  const scrollByAmount = (direction: "left" | "right") => {
    if (!scrollRef.current) return;
    const delta = direction === "left" ? -340 : 340;
    scrollRef.current.scrollBy({
      left: delta,
      behavior: shouldReduceMotion ? "auto" : "smooth",
    });
  };

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 mt-16">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div>
          <span className="text-xs font-semibold uppercase tracking-[0.2em] text-gold-600 dark:text-gold-400">
            Quartiers prisés du Royaume
          </span>
          <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            Explorez les quartiers populaires
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Estimation actualisée des prix moyens au m² par secteur (Vente &amp; Location).
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => scrollByAmount("left")}
            aria-label="Quartiers précédents"
            className="p-2.5 rounded-full bg-white dark:bg-navy-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-gold-500 hover:text-gold-600 dark:hover:text-gold-400 transition shadow-sm cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => scrollByAmount("right")}
            aria-label="Quartiers suivants"
            className="p-2.5 rounded-full bg-white dark:bg-navy-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-gold-500 hover:text-gold-600 dark:hover:text-gold-400 transition shadow-sm cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div
        ref={scrollRef}
        className="flex gap-4 overflow-x-auto no-scrollbar pb-3 snap-x snap-mandatory"
      >
        {venteNeighborhoods.slice(0, 14).map((item) => {
          const loc = locationLookup.get(`${item.city}::${item.neighborhood}`);
          const bgImg = CITY_PHOTOS[item.city] || CITY_PHOTOS.Casablanca;

          return (
            <motion.div
              key={`${item.city}-${item.neighborhood}`}
              whileHover={shouldReduceMotion ? undefined : { y: -4 }}
              transition={{ duration: 0.25 }}
              className="snap-start shrink-0 w-[275px] sm:w-[295px]"
            >
              <Link
                to={`/recherche?city=${encodeURIComponent(item.city)}&neighborhood=${encodeURIComponent(item.neighborhood)}`}
                className="group block relative overflow-hidden rounded-2xl p-5 bg-navy-950 text-white border border-gold-500/30 hover:border-gold-400/80 shadow-lg transition-all duration-300"
              >
                {/* Real photograph backdrop with editorial navy gradient */}
                <img
                  src={assetUrl(bgImg)}
                  alt={`${item.neighborhood}, ${item.city}`}
                  className="absolute inset-0 w-full h-full object-cover opacity-45 group-hover:opacity-65 group-hover:scale-105 transition-all duration-500 pointer-events-none"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-navy-950 via-navy-950/70 to-navy-900/45 pointer-events-none" />

                <div className="relative z-10 flex items-start justify-between gap-2">
                  <div>
                    <div className="inline-flex items-center gap-1 text-[11px] uppercase tracking-widest text-gold-300 font-semibold">
                      <MapPin className="w-3 h-3" /> {item.city}
                    </div>
                    <h3 className="mt-1 font-display text-xl font-bold text-white group-hover:text-gold-300 transition">
                      {item.neighborhood}
                    </h3>
                  </div>
                  <span className="p-2 rounded-full bg-white/15 backdrop-blur-sm text-gold-300 group-hover:bg-gold-500 group-hover:text-navy-950 transition">
                    <ArrowUpRight className="w-4 h-4" />
                  </span>
                </div>

                <div className="relative z-10 mt-5 pt-3 border-t border-white/15 grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <div className="text-slate-300">Vente / m²</div>
                    <div className="mt-0.5 font-mono font-bold text-gold-300 text-sm">
                      {Math.round(item.avg_price_m2).toLocaleString("fr-MA")} MAD
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-300">Location / m²</div>
                    <div className="mt-0.5 font-mono font-bold text-emerald-300 text-sm">
                      {loc ? `${Math.round(loc.avg_price_m2)} MAD` : "—"}
                    </div>
                  </div>
                </div>

                <div className="relative z-10 mt-3 text-[11px] text-slate-200 flex items-center justify-between">
                  <span>{item.count.toLocaleString("fr-MA")} biens disponibles</span>
                  <span className="text-gold-300 font-semibold group-hover:underline">Explorer →</span>
                </div>
              </Link>
            </motion.div>
          );
        })}
      </div>
    </section>
  );
};
