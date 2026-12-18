import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { ChevronLeft, ChevronRight, MapPin, Sparkles } from "lucide-react";
import { assetUrl } from "../api";

export interface HeroSlide {
  id: string;
  image: string;
  title: string;
  location: string;
  priceTag: string;
  category: string;
}

const HERO_SLIDES: HeroSlide[] = [
  {
    id: "anfa",
    image: "/images/hero-villa-anfa.jpg",
    title: "Villa Contemporaine & Piscine Miroir",
    location: "Anfa, Casablanca",
    priceTag: "14 500 000 MAD",
    category: "Architecture & Prestige",
  },
  {
    id: "souissi",
    image: "/images/hero-salon-rabat.jpg",
    title: "Intérieur Design & Salon Panoramique",
    location: "Souissi, Rabat",
    priceTag: "6 800 000 MAD",
    category: "Résidence Meublée",
  },
  {
    id: "hivernage",
    image: "/images/hero-riad-marrakech.jpg",
    title: "Riad d'Exception & Suites Raffinées",
    location: "Hivernage, Marrakech",
    priceTag: "9 200 000 MAD",
    category: "Patrimoine & Luxe",
  },
  {
    id: "palmeraie",
    image: "/images/gal-terrasse-piscine.jpg",
    title: "Villa Soleil & Terrasse Paysagée",
    location: "Palmeraie, Marrakech",
    priceTag: "11 800 000 MAD",
    category: "Art de Vivre",
  },
  {
    id: "agdal",
    image: "/images/gal-cuisine-design.jpg",
    title: "Appartement Réception & Cuisine Îlot",
    location: "Agdal, Rabat",
    priceTag: "3 450 000 MAD",
    category: "Finition Noble",
  },
  {
    id: "malabata",
    image: "/images/hero-villa-tanger.jpg",
    title: "Villa Luminosité & Jardin Privatif",
    location: "Malabata, Tanger",
    priceTag: "5 400 000 MAD",
    category: "Vue & Sérénité",
  },
  {
    id: "gauthier",
    image: "/images/gal-salon-luxe.jpg",
    title: "Penthouse Meublé & Loft Contemporain",
    location: "Gauthier, Casablanca",
    priceTag: "4 900 000 MAD",
    category: "Coup de Cœur",
  },
  {
    id: "founty",
    image: "/images/gal-suite-parentale.jpg",
    title: "Suite Panoramique & Terrasses Privées",
    location: "Founty, Agadir",
    priceTag: "4 200 000 MAD",
    category: "Bord de Mer",
  },
];

interface HeroShowcaseProps {
  badgeText: string;
  titlePrefix: string;
  highlightedCount: string;
  titleSuffix: string;
  subtitle: string;
  children?: React.ReactNode;
}

export const HeroShowcase: React.FC<HeroShowcaseProps> = ({
  badgeText,
  titlePrefix,
  highlightedCount,
  titleSuffix,
  subtitle,
  children,
}) => {
  const containerRef = useRef<HTMLElement | null>(null);
  const shouldReduceMotion = Boolean(useReducedMotion());
  const [activeIdx, setActiveIdx] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start start", "end start"],
  });
  const bgY = useTransform(scrollYProgress, [0, 1], ["0%", shouldReduceMotion ? "0%" : "15%"]);

  useEffect(() => {
    if (shouldReduceMotion || isPaused) return;
    const timer = setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 4500);
    return () => clearInterval(timer);
  }, [shouldReduceMotion, isPaused]);

  const prefixWords = useMemo(() => titlePrefix.trim().split(/\s+/), [titlePrefix]);
  const suffixWords = useMemo(() => titleSuffix.trim().split(/\s+/), [titleSuffix]);
  const currentSlide = HERO_SLIDES[activeIdx];

  const goPrev = () => setActiveIdx((prev) => (prev - 1 + HERO_SLIDES.length) % HERO_SLIDES.length);
  const goNext = () => setActiveIdx((prev) => (prev + 1) % HERO_SLIDES.length);

  return (
    <section
      ref={containerRef}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      className="relative overflow-hidden bg-navy-950 text-white min-h-[650px] lg:min-h-[730px] flex items-center"
    >
      {/* Interactive Real Architectural & Furnished Interior Background Slider */}
      <motion.div style={{ y: bgY }} className="absolute inset-0 pointer-events-none">
        <AnimatePresence mode="sync">
          <motion.img
            key={currentSlide.id}
            src={assetUrl(currentSlide.image)}
            alt={currentSlide.title}
            initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, scale: 1.07 }}
            animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1.0 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0 }}
            transition={{ duration: shouldReduceMotion ? 0.2 : 1.0, ease: [0.22, 1, 0.36, 1] }}
            className="absolute inset-0 w-full h-full object-cover will-change-transform"
          />
        </AnimatePresence>
      </motion.div>

      {/* Warm Golden-Hour Sapphire Scrims for vivid imagery & inviting warmth */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "linear-gradient(108deg, rgba(11,22,44,0.84) 0%, rgba(15,31,61,0.52) 52%, rgba(201,154,46,0.14) 100%)",
        }}
      />
      <div className="absolute inset-x-0 bottom-0 h-36 bg-gradient-to-t from-navy-950 via-navy-950/45 to-transparent pointer-events-none" />

      {/* Main Content */}
      <div className="relative z-20 w-full max-w-7xl mx-auto px-4 sm:px-6 pt-12 pb-16 lg:pt-16 lg:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end">
          <div className="lg:col-span-8">
            <motion.div
              initial={shouldReduceMotion ? false : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.1 }}
            >
              <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-navy-950/60 backdrop-blur-md border border-gold-300/45 text-gold-200 text-xs font-semibold uppercase tracking-widest shadow-lg">
                <Sparkles className="w-3.5 h-3.5 text-gold-300" />
                {badgeText}
              </span>
            </motion.div>

            {/* Word-by-word editorial serif headline */}
            <h1 className="mt-5 font-display text-4xl sm:text-5xl lg:text-[3.5rem] font-bold tracking-tight leading-[1.12] text-white drop-shadow-[0_4px_24px_rgba(0,0,0,0.65)]">
              {prefixWords.map((word, idx) => (
                <React.Fragment key={`pre-${idx}`}>
                  <motion.span
                    className="inline-block"
                    initial={shouldReduceMotion ? false : { opacity: 0, y: 18 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.45,
                      delay: shouldReduceMotion ? 0 : 0.2 + idx * 0.05,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                  >
                    {word}
                  </motion.span>{" "}
                </React.Fragment>
              ))}
              <motion.span
                className="inline-block bg-gradient-to-r from-gold-200 via-gold-300 to-gold-400 bg-clip-text text-transparent font-extrabold"
                initial={shouldReduceMotion ? false : { opacity: 0, y: 20, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{
                  duration: 0.5,
                  delay: shouldReduceMotion ? 0 : 0.2 + prefixWords.length * 0.05,
                  ease: [0.22, 1, 0.36, 1],
                }}
              >
                {highlightedCount}
              </motion.span>{" "}
              {suffixWords.map((word, idx) => (
                <React.Fragment key={`suf-${idx}`}>
                  <motion.span
                    className="inline-block"
                    initial={shouldReduceMotion ? false : { opacity: 0, y: 18 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.45,
                      delay: shouldReduceMotion
                        ? 0
                        : 0.26 + (prefixWords.length + 1 + idx) * 0.05,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                  >
                    {word}
                  </motion.span>
                  {idx < suffixWords.length - 1 ? " " : ""}
                </React.Fragment>
              ))}
            </h1>

            <motion.p
              className="mt-4 max-w-2xl text-base sm:text-lg text-ivory-100 leading-relaxed drop-shadow"
              initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: shouldReduceMotion ? 0 : 0.5 }}
            >
              {subtitle}
            </motion.p>
          </div>

          {/* Interactive 8-Property Spotlight Switcher */}
          <div className="lg:col-span-4 flex flex-col items-start lg:items-end gap-3">
            <div className="w-full max-w-sm rounded-2xl glass-panel p-4 shadow-2xl">
              <div className="flex items-center justify-between text-[11px] uppercase tracking-widest text-gold-300 font-semibold">
                <span>{currentSlide.category}</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={goPrev}
                    aria-label="Bien vedette précédent"
                    className="p-1 rounded-full bg-white/10 hover:bg-gold-400 hover:text-navy-950 transition cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={goNext}
                    aria-label="Bien vedette suivant"
                    className="p-1 rounded-full bg-white/10 hover:bg-gold-400 hover:text-navy-950 transition cursor-pointer"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="mt-2 font-display text-lg font-bold text-white leading-snug">
                {currentSlide.title}
              </div>
              <div className="mt-1 flex items-center justify-between text-xs text-ivory-200">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-gold-300" /> {currentSlide.location}
                </span>
                <span className="font-semibold text-gold-300">{currentSlide.priceTag}</span>
              </div>

              {/* 8 clickable photo thumbnails (4x2 crisp grid) */}
              <div className="mt-3 grid grid-cols-4 gap-1.5">
                {HERO_SLIDES.map((slide, idx) => (
                  <button
                    key={slide.id}
                    type="button"
                    onClick={() => setActiveIdx(idx)}
                    aria-label={`Afficher ${slide.title}`}
                    className={`relative h-10 rounded-lg overflow-hidden border-2 transition-all cursor-pointer ${
                      idx === activeIdx
                        ? "border-gold-300 scale-[1.04] shadow-[0_0_16px_rgba(223,184,77,0.5)]"
                        : "border-white/20 opacity-65 hover:opacity-100"
                    }`}
                  >
                    <img
                      src={assetUrl(slide.image)}
                      alt={slide.location}
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>

              {/* Slide Progress Indicator */}
              <div className="mt-3 flex items-center gap-2 text-[10px] font-mono text-gold-200/90">
                <span>0{activeIdx + 1} / 0{HERO_SLIDES.length}</span>
                <div className="flex-1 h-1 rounded-full bg-white/15 overflow-hidden">
                  <motion.div
                    key={currentSlide.id}
                    initial={{ width: shouldReduceMotion ? "100%" : "0%" }}
                    animate={{ width: "100%" }}
                    transition={{ duration: shouldReduceMotion || isPaused ? 0 : 4.5, ease: "linear" }}
                    className="h-full bg-gradient-to-r from-gold-200 via-gold-300 to-gold-500 rounded-full"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Search bar & live KPIs slot */}
        <motion.div
          initial={shouldReduceMotion ? false : { opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: shouldReduceMotion ? 0 : 0.6 }}
        >
          {children}
        </motion.div>
      </div>
    </section>
  );
};
