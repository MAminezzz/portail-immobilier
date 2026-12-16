import React from "react";
import { Link } from "react-router-dom";
import { BedDouble, Heart, MapPin, Maximize2, Sparkles } from "lucide-react";
import { formatMad } from "../api";
import { PropertyItem } from "../types";

interface Props {
  property: PropertyItem;
  isFavorite?: boolean;
  onToggleFavorite?: (id: string) => void;
}

export const PropertyCard: React.FC<Props> = ({ property, isFavorite, onToggleFavorite }) => {
  const img = property.images?.[0] || "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1000&q=80";

  return (
    <div className="group rounded-2xl overflow-hidden bg-white dark:bg-navy-800 border border-slate-200/80 dark:border-slate-700/80 shadow-sm hover:shadow-xl transition-all duration-300 flex flex-col">
      <div className="relative h-52 overflow-hidden">
        <Link to={`/biens/${property.id}`}>
          <img
            src={img}
            alt={property.title}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
            loading="lazy"
          />
        </Link>
        <div className="absolute top-3 left-3 flex items-center gap-2">
          <span
            className={`px-2.5 py-1 rounded-full text-xs font-semibold uppercase tracking-wide shadow ${
              property.transaction_type === "vente"
                ? "bg-navy-900/90 text-gold-400 border border-gold-500/40"
                : "bg-emerald-600/90 text-white"
            }`}
          >
            {property.transaction_type === "vente" ? "Vente" : "Location"}
          </span>
          <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-white/90 dark:bg-navy-900/90 text-slate-800 dark:text-slate-100 capitalize">
            {property.property_type}
          </span>
        </div>

        {onToggleFavorite && (
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              onToggleFavorite(property.id);
            }}
            className="absolute top-3 right-3 p-2 rounded-full bg-white/90 dark:bg-navy-900/90 text-slate-700 dark:text-slate-200 hover:text-rose-500 transition shadow"
            title={isFavorite ? "Retirer des favoris" : "Ajouter aux favoris"}
          >
            <Heart className={`w-4 h-4 ${isFavorite ? "fill-rose-500 text-rose-500" : ""}`} />
          </button>
        )}

        <div className="absolute bottom-3 left-3 px-3 py-1 rounded-lg bg-navy-900/85 backdrop-blur text-white font-bold text-base shadow">
          {formatMad(property.price_mad, property.transaction_type)}
        </div>
      </div>

      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
        <div>
          <Link to={`/biens/${property.id}`} className="block">
            <h3 className="font-semibold text-slate-900 dark:text-white line-clamp-1 group-hover:text-gold-600 dark:group-hover:text-gold-400 transition">
              {property.title}
            </h3>
          </Link>
          <div className="mt-1 flex items-center gap-1.5 text-sm text-slate-500 dark:text-slate-400">
            <MapPin className="w-4 h-4 text-gold-500 shrink-0" />
            <span className="truncate">{property.neighborhood}, {property.city}</span>
            {property.distance_km !== undefined && (
              <span className="ml-auto text-xs font-mono text-gold-600 dark:text-gold-400">
                {property.distance_km} km
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-700/70 text-xs text-slate-600 dark:text-slate-300">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <Maximize2 className="w-3.5 h-3.5 text-gold-500" />
              {property.surface_m2} m²
            </span>
            <span className="inline-flex items-center gap-1">
              <BedDouble className="w-3.5 h-3.5 text-gold-500" />
              {property.rooms} p.
            </span>
            {property.has_pool && (
              <span className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-400">
                <Sparkles className="w-3.5 h-3.5" />
                Piscine
              </span>
            )}
          </div>
          <span className="font-mono text-[11px] text-slate-400">
            {Math.round(property.price_per_m2).toLocaleString("fr-MA")} MAD/m²
          </span>
        </div>
      </div>
    </div>
  );
};
