import React, { useRef } from "react";
import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowUpRight, ChevronLeft, ChevronRight, MapPin } from "lucide-react";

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

const CITY_ACCENTS: Record<string, string> = {
  Casablanca: "from-sky-500/20 via-navy-900 to-navy-950",
  Rabat: "from-emerald-500/20 via-navy-900 to-navy-950",
  Marrakech: "from-amber-500/25 via-rose-950/60 to-navy-950",
  Tanger: "from-cyan-500/20 via-navy-900 to-navy-950",
  Agadir: "from-orange-500/20 via-navy-900 to-navy-950",
  "Fès": "from-gold-500/25 via-navy-900 to-navy-950",
  "Meknès": "from-indigo-500/20 via-navy-900 to-navy-950",
  "Tétouan": "from-teal-500/20 via-navy-900 to-navy-950",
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
            Prix moyens au m² calculés par Elasticsearch (Vente &amp; Location séparés).
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => scrollByAmount("left")}
            aria-label="Quartiers précédents"
            className="p-2.5 rounded-full bg-white dark:bg-navy-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-gold-500 hover:text-gold-600 dark:hover:text-gold-400 transition shadow-sm"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => scrollByAmount("right")}
            aria-label="Quartiers suivants"
            className="p-2.5 rounded-full bg-white dark:bg-navy-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-gold-500 hover:text-gold-600 dark:hover:text-gold-400 transition shadow-sm"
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
          const gradient =
            CITY_ACCENTS[item.city] || "from-gold-500/20 via-navy-900 to-navy-950";

          return (
            <motion.div
              key={`${item.city}-${item.neighborhood}`}
              whileHover={shouldReduceMotion ? undefined : { y: -4 }}
              transition={{ duration: 0.25 }}
              className="snap-start shrink-0 w-[270px] sm:w-[290px]"
            >
              <Link
                to={`/recherche?city=${encodeURIComponent(item.city)}&neighborhood=${encodeURIComponent(item.neighborhood)}`}
                className={`group block relative overflow-hidden rounded-2xl p-5 bg-[#0B132B] bg-gradient-to-br ${gradient} text-white border border-gold-500/30 hover:border-gold-400/80 shadow-lg transition-all duration-300`}
              >
                {/* Decorative Moroccan arch silhouette */}
                <div className="absolute -right-6 -bottom-6 w-28 h-28 rounded-t-full border border-gold-400/15 bg-gold-400/5 pointer-events-none group-hover:scale-110 transition-transform duration-500" />

                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="inline-flex items-center gap-1 text-[11px] uppercase tracking-widest text-gold-300 font-semibold">
                      <MapPin className="w-3 h-3" /> {item.city}
                    </div>
                    <h3 className="mt-1 font-display text-xl font-bold text-white group-hover:text-gold-300 transition">
                      {item.neighborhood}
                    </h3>
                  </div>
                  <span className="p-2 rounded-full bg-white/10 text-gold-300 group-hover:bg-gold-500 group-hover:text-navy-950 transition">
                    <ArrowUpRight className="w-4 h-4" />
                  </span>
                </div>

                <div className="mt-4 pt-3 border-t border-white/10 grid grid-cols-2 gap-2 text-xs">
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

                <div className="mt-3 text-[11px] text-slate-300 flex items-center justify-between">
                  <span>{item.count.toLocaleString("fr-MA")} biens en vente</span>
                  <span className="text-gold-300 font-medium group-hover:underline">Voir →</span>
                </div>
              </Link>
            </motion.div>
          );
        })}
      </div>
    </section>
  );
};
