import React, { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "framer-motion";
import { BedDouble, ChevronLeft, ChevronRight, Crosshair, Heart, MapPin, Maximize2, Sparkles } from "lucide-react";
import { assetUrl, formatMad } from "../api";
import { PropertyItem } from "../types";

interface Props {
  property: PropertyItem;
  isFavorite?: boolean;
  onToggleFavorite?: (id: string) => void;
  onLocateOnMap?: (property: PropertyItem) => void;
  isLocated?: boolean;
}

const LOCAL_GALLERY_BY_TYPE: Record<string, string[]> = {
  appartement: ["/images/hero-salon-rabat.jpg", "/images/col-appart-meuble.jpg", "/images/gal-salon-luxe.jpg", "/images/gal-cuisine-design.jpg"],
  villa: ["/images/hero-villa-anfa.jpg", "/images/hero-villa-tanger.jpg", "/images/col-villa-piscine.jpg", "/images/gal-villa-facade.jpg"],
  riad: ["/images/hero-riad-marrakech.jpg", "/images/col-riad-patio.jpg", "/images/gal-chambre-riad.jpg", "/images/gal-terrasse-piscine.jpg"],
  duplex: ["/images/col-duplex-design.jpg", "/images/gal-loft-lumineux.jpg", "/images/gal-suite-parentale.jpg", "/images/gal-salon-luxe.jpg"],
  studio: ["/images/gal-studio-cosy.jpg", "/images/col-appart-meuble.jpg", "/images/gal-cuisine-design.jpg"],
  bureau: ["/images/gal-loft-lumineux.jpg", "/images/gal-salon-luxe.jpg", "/images/hero-salon-rabat.jpg"],
  terrain: ["/images/gal-terrasse-piscine.jpg", "/images/gal-villa-facade.jpg", "/images/col-villa-piscine.jpg"],
};

export const PropertyCard: React.FC<Props> = ({
  property,
  isFavorite,
  onToggleFavorite,
  onLocateOnMap,
  isLocated,
}) => {
  const localPool = LOCAL_GALLERY_BY_TYPE[property.property_type] || LOCAL_GALLERY_BY_TYPE.appartement;
  const rawImages = property.images && property.images.length > 0 ? property.images : localPool;
  const idSeed = property.id
    .split("")
    .reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) % 997, 7);
  const rotatedLocal = localPool[idSeed % localPool.length];
  const images = Array.from(new Set([...rawImages, rotatedLocal, ...localPool])).slice(0, 4);

  const [imgIndex, setImgIndex] = useState(0);
  const [imgFallback, setImgFallback] = useState(false);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const shouldReduceMotion = useReducedMotion();

  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const rotateX = useSpring(useTransform(mouseY, [-0.5, 0.5], [4.5, -4.5]), { stiffness: 260, damping: 24 });
  const rotateY = useSpring(useTransform(mouseX, [-0.5, 0.5], [-4.5, 4.5]), { stiffness: 260, damping: 24 });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (shouldReduceMotion || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    mouseX.set((e.clientX - rect.left) / rect.width - 0.5);
    mouseY.set((e.clientY - rect.top) / rect.height - 0.5);
  };

  const handleMouseLeave = () => {
    mouseX.set(0);
    mouseY.set(0);
  };

  const nextImage = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setImgIndex((prev) => (prev + 1) % images.length);
  };

  const prevImage = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setImgIndex((prev) => (prev - 1 + images.length) % images.length);
  };

  return (
    <div style={{ perspective: 1000 }} className="h-full">
      <motion.div
        ref={cardRef}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        style={shouldReduceMotion ? undefined : { rotateX, rotateY, transformStyle: "preserve-3d" }}
        whileHover={shouldReduceMotion ? undefined : { y: -4 }}
        transition={{ duration: 0.25 }}
        className={`group h-full rounded-2xl overflow-hidden bg-ivory-50 dark:bg-navy-800/95 border transition-shadow duration-300 flex flex-col will-change-transform ${
          isLocated
            ? "border-gold-500 ring-2 ring-gold-400/60 shadow-[0_22px_44px_-15px_rgba(201,154,46,0.45)]"
            : "border-ivory-300/90 dark:border-gold-500/20 hover:border-gold-500/70 shadow-[0_10px_28px_-14px_rgba(13,27,54,0.16)] hover:shadow-[0_22px_44px_-15px_rgba(201,154,46,0.34)]"
        }`}
      >
        <div className="relative h-56 overflow-hidden">
          <Link to={`/biens/${property.id}`} className="block w-full h-full">
            <img
              src={assetUrl(imgFallback ? rotatedLocal : images[imgIndex])}
              alt={`${property.title} — photo ${imgIndex + 1}`}
              onError={() => setImgFallback(true)}
              className="w-full h-full object-cover group-hover:scale-[1.06] transition-transform duration-700 ease-out"
              loading="lazy"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-navy-950/80 via-transparent to-navy-950/20 pointer-events-none" />
          </Link>

          {/* Interactive Real Photo Carousel Controls inside Property Card */}
          {images.length > 1 && (
            <>
              <button
                type="button"
                onClick={prevImage}
                aria-label="Photo précédente"
                className="opacity-0 group-hover:opacity-100 focus:opacity-100 absolute left-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-navy-950/70 hover:bg-gold-500 text-white hover:text-navy-950 transition shadow-md cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={nextImage}
                aria-label="Photo suivante"
                className="opacity-0 group-hover:opacity-100 focus:opacity-100 absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-navy-950/70 hover:bg-gold-500 text-white hover:text-navy-950 transition shadow-md cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <div className="absolute bottom-3 right-3 flex items-center gap-1.5 px-2 py-1 rounded-full bg-navy-950/60 backdrop-blur-sm">
                {images.map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setImgIndex(idx);
                    }}
                    aria-label={`Photo ${idx + 1}`}
                    className={`h-1.5 rounded-full transition-all cursor-pointer ${
                      idx === imgIndex ? "w-4 bg-gold-400" : "w-1.5 bg-white/50 hover:bg-white"
                    }`}
                  />
                ))}
              </div>
            </>
          )}

          <div className="absolute top-3 left-3 flex items-center gap-2">
            <span
              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold uppercase tracking-wider shadow-md backdrop-blur-sm ${
                property.transaction_type === "vente"
                  ? "bg-navy-900/90 text-gold-400 border border-gold-500/40"
                  : "bg-emerald-600/90 text-white"
              }`}
            >
              {property.transaction_type === "vente" ? "Vente" : "Location"}
            </span>
            <span className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-white/90 dark:bg-navy-900/90 text-slate-800 dark:text-slate-100 capitalize backdrop-blur-sm shadow-sm">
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
              className="absolute top-3 right-3 p-2 rounded-full bg-white/90 dark:bg-navy-900/90 text-slate-700 dark:text-slate-200 hover:text-rose-500 hover:scale-110 transition shadow-md cursor-pointer"
              title={isFavorite ? "Retirer des favoris" : "Ajouter aux favoris"}
            >
              <Heart className={`w-4 h-4 ${isFavorite ? "fill-rose-500 text-rose-500" : ""}`} />
            </button>
          )}

          <div className="absolute bottom-3 left-3 px-3 py-1 rounded-xl bg-navy-950/85 backdrop-blur-md border border-gold-500/30 text-white font-bold text-base shadow-lg">
            {formatMad(property.price_mad, property.transaction_type)}
          </div>
        </div>

        <div className="p-4 flex-1 flex flex-col justify-between gap-3">
          <div>
            <Link to={`/biens/${property.id}`} className="block">
              <h3 className="font-display font-semibold text-lg text-slate-900 dark:text-white line-clamp-1 group-hover:text-gold-600 dark:group-hover:text-gold-400 transition">
                {property.title}
              </h3>
            </Link>
            <div className="mt-1.5 flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-300">
              <MapPin className="w-4 h-4 text-gold-500 shrink-0" />
              <span className="truncate font-medium">
                {property.neighborhood}, {property.city}
              </span>
              {property.distance_km !== undefined && (
                <span className="ml-auto text-xs font-mono text-gold-600 dark:text-gold-400 shrink-0">
                  {property.distance_km} km
                </span>
              )}
            </div>
            {property.address && (
              <div className="mt-0.5 pl-5 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {property.address}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-700/70 text-xs text-slate-600 dark:text-slate-300 gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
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
            <div className="flex items-center gap-2 shrink-0">
              {onLocateOnMap && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onLocateOnMap(property);
                  }}
                  title="Voir la localisation exacte sur la carte"
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg font-semibold transition cursor-pointer ${
                    isLocated
                      ? "bg-gold-400 text-navy-950"
                      : "bg-navy-900/10 dark:bg-white/10 hover:bg-gold-500/25 text-navy-900 dark:text-gold-300"
                  }`}
                >
                  <Crosshair className="w-3 h-3" />
                  Localiser
                </button>
              )}
              <Link
                to={`/biens/${property.id}`}
                className="font-semibold text-gold-600 dark:text-gold-400 hover:underline"
              >
                Détails →
              </Link>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
