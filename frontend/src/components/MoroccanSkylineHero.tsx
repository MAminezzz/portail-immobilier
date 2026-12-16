import React, { useMemo, useRef } from "react";
import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { Sparkles } from "lucide-react";

interface MoroccanSkylineHeroProps {
  badgeText: string;
  titlePrefix: string;
  highlightedCount: string;
  titleSuffix: string;
  subtitle: string;
  children?: React.ReactNode;
}

interface WindowSpec {
  x: number;
  y: number;
  w: number;
  h: number;
  delayIdx: number;
  warm: boolean;
}

const CITY_WINDOWS: WindowSpec[] = [
  // Left luxury tower
  { x: 92, y: 120, w: 8, h: 10, delayIdx: 1, warm: true },
  { x: 108, y: 120, w: 8, h: 10, delayIdx: 4, warm: false },
  { x: 92, y: 140, w: 8, h: 10, delayIdx: 7, warm: true },
  { x: 108, y: 140, w: 8, h: 10, delayIdx: 2, warm: true },
  { x: 92, y: 160, w: 8, h: 10, delayIdx: 11, warm: true },
  { x: 108, y: 160, w: 8, h: 10, delayIdx: 5, warm: false },
  // Twin business tower A
  { x: 256, y: 88, w: 10, h: 12, delayIdx: 3, warm: true },
  { x: 274, y: 88, w: 10, h: 12, delayIdx: 8, warm: true },
  { x: 256, y: 110, w: 10, h: 12, delayIdx: 12, warm: false },
  { x: 274, y: 110, w: 10, h: 12, delayIdx: 6, warm: true },
  { x: 256, y: 132, w: 10, h: 12, delayIdx: 9, warm: true },
  { x: 274, y: 132, w: 10, h: 12, delayIdx: 14, warm: true },
  // Twin business tower B
  { x: 312, y: 98, w: 10, h: 12, delayIdx: 2, warm: true },
  { x: 330, y: 98, w: 10, h: 12, delayIdx: 10, warm: true },
  { x: 312, y: 120, w: 10, h: 12, delayIdx: 15, warm: false },
  { x: 330, y: 120, w: 10, h: 12, delayIdx: 7, warm: true },
  // Moroccan Minaret lantern windows
  { x: 540, y: 74, w: 8, h: 14, delayIdx: 0, warm: true },
  { x: 540, y: 102, w: 8, h: 14, delayIdx: 4, warm: true },
  { x: 540, y: 130, w: 8, h: 14, delayIdx: 9, warm: true },
  // Mid-right modern residential complex
  { x: 718, y: 112, w: 12, h: 10, delayIdx: 5, warm: true },
  { x: 738, y: 112, w: 12, h: 10, delayIdx: 13, warm: true },
  { x: 758, y: 112, w: 12, h: 10, delayIdx: 6, warm: false },
  { x: 718, y: 134, w: 12, h: 10, delayIdx: 16, warm: true },
  { x: 738, y: 134, w: 12, h: 10, delayIdx: 3, warm: true },
  { x: 758, y: 134, w: 12, h: 10, delayIdx: 11, warm: true },
  { x: 718, y: 156, w: 12, h: 10, delayIdx: 8, warm: true },
  { x: 758, y: 156, w: 12, h: 10, delayIdx: 17, warm: false },
  // Right luxury tower
  { x: 966, y: 95, w: 11, h: 11, delayIdx: 1, warm: true },
  { x: 984, y: 95, w: 11, h: 11, delayIdx: 10, warm: true },
  { x: 1002, y: 95, w: 11, h: 11, delayIdx: 4, warm: true },
  { x: 966, y: 116, w: 11, h: 11, delayIdx: 12, warm: false },
  { x: 984, y: 116, w: 11, h: 11, delayIdx: 6, warm: true },
  { x: 1002, y: 116, w: 11, h: 11, delayIdx: 15, warm: true },
  { x: 966, y: 137, w: 11, h: 11, delayIdx: 18, warm: true },
  { x: 984, y: 137, w: 11, h: 11, delayIdx: 7, warm: true },
  // Far right riad
  { x: 1126, y: 136, w: 9, h: 12, delayIdx: 5, warm: true },
  { x: 1144, y: 136, w: 9, h: 12, delayIdx: 14, warm: true },
  { x: 1162, y: 136, w: 9, h: 12, delayIdx: 9, warm: false },
];

const STARS = [
  { x: "8%", y: "14%", size: 2, delay: 0.2 },
  { x: "16%", y: "9%", size: 1.5, delay: 0.8 },
  { x: "27%", y: "18%", size: 2, delay: 1.4 },
  { x: "42%", y: "11%", size: 1.5, delay: 0.5 },
  { x: "58%", y: "8%", size: 2.5, delay: 1.1 },
  { x: "71%", y: "16%", size: 1.5, delay: 1.8 },
  { x: "84%", y: "10%", size: 2, delay: 0.4 },
  { x: "93%", y: "21%", size: 1.5, delay: 1.6 },
];

const MidgroundBuildingsTile: React.FC<{ shouldReduceMotion: boolean; tileKey: string }> = ({
  shouldReduceMotion,
  tileKey,
}) => (
  <svg
    viewBox="0 0 1200 240"
    preserveAspectRatio="none"
    className="w-[1200px] sm:w-full h-full shrink-0"
    aria-hidden="true"
  >
    {/* Midground skyline silhouettes */}
    <path
      d="M0,240 L0,165 L45,165 L45,135 L78,135 L78,102 L126,102 L126,155 L165,155 L165,125 L210,125 L210,160 L242,160 L242,72 L292,72 L292,115 L302,115 L302,82 L348,82 L348,148 L398,148 L398,118 L442,118 L442,158 L518,158 L518,95 L526,95 L526,56 L544,32 L562,56 L562,95 L570,95 L570,148 L630,148 L630,120 L688,120 L688,152 L704,152 L704,96 L782,96 L782,145 L830,145 L830,115 L878,115 L878,162 L948,162 L948,78 L1022,78 L1022,142 L1068,142 L1068,118 L1112,118 L1112,122 L1178,122 L1178,158 L1200,158 L1200,240 Z"
      fill="#0B132B"
      fillOpacity="0.92"
    />
    {/* Subtle rooftop gold rim lines */}
    <path
      d="M78,102 L126,102 M242,72 L292,72 M302,82 L348,82 M704,96 L782,96 M948,78 L1022,78"
      stroke="#D4AF37"
      strokeOpacity="0.32"
      strokeWidth="1.5"
    />
    {/* Moroccan Arch cutouts on riad roof */}
    <path
      d="M408,148 L408,135 C408,127 422,127 422,135 L422,148 Z M646,148 L646,133 C646,124 662,124 662,133 L662,148 Z"
      fill="#F59E0B"
      fillOpacity="0.22"
    />
    {/* Windows lighting up one by one */}
    {CITY_WINDOWS.map((win, idx) => (
      <motion.rect
        key={`${tileKey}-${idx}`}
        x={win.x}
        y={win.y}
        width={win.w}
        height={win.h}
        rx="1.5"
        fill={win.warm ? "#FBBF24" : "#FDE68A"}
        initial={shouldReduceMotion ? { opacity: 0.78 } : { opacity: 0.06 }}
        animate={{ opacity: [0.15, 0.92, 0.72] }}
        transition={
          shouldReduceMotion
            ? { duration: 0 }
            : {
                delay: 0.75 + win.delayIdx * 0.085,
                duration: 2.2,
                repeat: Infinity,
                repeatType: "reverse",
                repeatDelay: 3 + (win.delayIdx % 5),
                ease: "easeOut",
              }
        }
      />
    ))}
  </svg>
);

export const MoroccanSkylineHero: React.FC<MoroccanSkylineHeroProps> = ({
  badgeText,
  titlePrefix,
  highlightedCount,
  titleSuffix,
  subtitle,
  children,
}) => {
  const containerRef = useRef<HTMLElement | null>(null);
  const shouldReduceMotion = Boolean(useReducedMotion());

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start start", "end start"],
  });

  // Distinct scroll parallax speeds per depth layer
  const ySkyGlow = useTransform(scrollYProgress, [0, 1], [0, shouldReduceMotion ? 0 : 75]);
  const yFarLayer = useTransform(scrollYProgress, [0, 1], [0, shouldReduceMotion ? 0 : 50]);
  const yMidLayer = useTransform(scrollYProgress, [0, 1], [0, shouldReduceMotion ? 0 : 28]);
  const yNearLayer = useTransform(scrollYProgress, [0, 1], [0, shouldReduceMotion ? 0 : 12]);

  const prefixWords = useMemo(() => titlePrefix.trim().split(/\s+/), [titlePrefix]);
  const suffixWords = useMemo(() => titleSuffix.trim().split(/\s+/), [titleSuffix]);

  return (
    <section
      ref={containerRef}
      className="relative overflow-hidden bg-[#070C1B] text-white min-h-[620px] lg:min-h-[690px] flex items-center"
    >
      {/* Sunset Moroccan Sky Gradient */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "linear-gradient(180deg, #070C1B 0%, #0B132B 34%, #1A1B3A 62%, #4A1E3A 82%, #92400E 96%, #B45309 100%)",
        }}
      />

      {/* Twinkling Dusk Stars */}
      <div className="absolute inset-0 pointer-events-none">
        {STARS.map((star, idx) => (
          <motion.span
            key={idx}
            className="absolute rounded-full bg-gold-200"
            style={{
              left: star.x,
              top: star.y,
              width: `${star.size}px`,
              height: `${star.size}px`,
            }}
            initial={{ opacity: 0.35 }}
            animate={
              shouldReduceMotion
                ? { opacity: 0.45 }
                : { opacity: [0.2, 0.85, 0.25], scale: [1, 1.35, 1] }
            }
            transition={
              shouldReduceMotion
                ? { duration: 0 }
                : { duration: 3.5 + star.delay, repeat: Infinity, delay: star.delay, ease: "easeInOut" }
            }
          />
        ))}
      </div>

      {/* Setting Sun + Radial Golden Aura */}
      <motion.div
        style={{ y: ySkyGlow }}
        className="absolute inset-x-0 bottom-20 flex justify-center pointer-events-none"
      >
        <div className="relative flex items-center justify-center">
          <div className="w-[520px] h-[520px] sm:w-[700px] sm:h-[700px] rounded-full bg-gradient-radial from-amber-400/25 via-orange-500/10 to-transparent blur-3xl" />
          <div
            className="absolute w-44 h-44 sm:w-64 sm:h-64 rounded-full opacity-55 blur-[2px]"
            style={{
              background:
                "radial-gradient(circle, rgba(253,224,71,0.85) 0%, rgba(245,158,11,0.45) 45%, rgba(217,119,6,0) 75%)",
            }}
          />
        </div>
      </motion.div>

      {/* Layer 1: Far Atlas Mountain & Distant City Silhouette (Slow drift + Far scroll parallax) */}
      <motion.div
        style={{ y: yFarLayer }}
        initial={shouldReduceMotion ? false : { y: 60, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
        className="absolute inset-x-0 bottom-0 h-56 sm:h-72 pointer-events-none overflow-hidden opacity-75"
      >
        <motion.div
          className="flex w-[200%] h-full"
          animate={shouldReduceMotion ? undefined : { x: ["0%", "-50%"] }}
          transition={
            shouldReduceMotion
              ? undefined
              : { duration: 85, repeat: Infinity, ease: "linear" }
          }
        >
          {[0, 1].map((idx) => (
            <svg
              key={idx}
              viewBox="0 0 1200 220"
              preserveAspectRatio="none"
              className="w-1/2 h-full shrink-0"
              aria-hidden="true"
            >
              <path
                d="M0,220 L0,145 L110,122 L205,140 L315,105 L430,136 L545,98 L650,128 L780,104 L895,134 L1015,110 L1120,132 L1200,118 L1200,220 Z"
                fill="#1E1B3A"
                fillOpacity="0.85"
              />
            </svg>
          ))}
        </motion.div>
      </motion.div>

      {/* Layer 2: Midground Moroccan Skyline + Illuminated Windows (Medium drift + Mid scroll parallax + Bottom rise) */}
      <motion.div
        style={{ y: yMidLayer }}
        initial={shouldReduceMotion ? false : { y: 95, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 1.0, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
        className="absolute inset-x-0 bottom-0 h-48 sm:h-64 pointer-events-none overflow-hidden"
      >
        <motion.div
          className="flex w-[200%] h-full"
          animate={shouldReduceMotion ? undefined : { x: ["0%", "-50%"] }}
          transition={
            shouldReduceMotion
              ? undefined
              : { duration: 52, repeat: Infinity, ease: "linear" }
          }
        >
          <div className="w-1/2 h-full flex">
            <MidgroundBuildingsTile shouldReduceMotion={shouldReduceMotion} tileKey="tile-a" />
          </div>
          <div className="w-1/2 h-full flex">
            <MidgroundBuildingsTile shouldReduceMotion={shouldReduceMotion} tileKey="tile-b" />
          </div>
        </motion.div>
      </motion.div>

      {/* Layer 3: Foreground Moroccan Arches & Palm Silhouettes (Fast drift / Near scroll anchor) */}
      <motion.div
        style={{ y: yNearLayer }}
        initial={shouldReduceMotion ? false : { y: 70, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 1.1, delay: 0.22, ease: [0.22, 1, 0.36, 1] }}
        className="absolute inset-x-0 bottom-0 h-28 sm:h-36 pointer-events-none"
      >
        <svg
          viewBox="0 0 1440 160"
          preserveAspectRatio="none"
          className="w-full h-full"
          aria-hidden="true"
        >
          {/* Left Palm Tree Silhouette */}
          <g fill="#050814" opacity="0.96">
            <path d="M52,160 Q58,108 46,66 L54,65 Q68,108 62,160 Z" />
            <path d="M50,67 Q20,52 6,72 Q28,66 50,70 Z" />
            <path d="M50,65 Q30,36 16,44 Q38,48 51,67 Z" />
            <path d="M52,65 Q68,36 88,48 Q68,52 53,67 Z" />
            <path d="M53,68 Q84,58 98,78 Q74,70 52,71 Z" />
          </g>
          {/* Right Palm Tree Silhouette */}
          <g fill="#050814" opacity="0.96">
            <path d="M1374,160 Q1368,104 1384,60 L1392,62 Q1378,104 1384,160 Z" />
            <path d="M1386,62 Q1352,46 1336,68 Q1362,62 1386,66 Z" />
            <path d="M1387,60 Q1366,30 1348,40 Q1372,44 1388,63 Z" />
            <path d="M1388,61 Q1410,32 1428,46 Q1404,48 1389,64 Z" />
            <path d="M1389,64 Q1420,56 1436,78 Q1412,68 1388,67 Z" />
          </g>
          {/* Foreground Riad Terrace & Moroccan Parapet */}
          <path
            d="M0,160 L0,126 L130,126 L130,112 L260,112 L260,128 L490,128 L490,116 L600,116 L600,130 L960,130 L960,114 L1120,114 L1120,128 L1310,128 L1310,116 L1440,116 L1440,160 Z"
            fill="#070C1B"
          />
        </svg>
      </motion.div>

      {/* Bottom Readability Vignette */}
      <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#070C1B] via-[#070C1B]/65 to-transparent pointer-events-none" />

      {/* Hero Foreground Content */}
      <div className="relative z-20 w-full max-w-7xl mx-auto px-4 sm:px-6 pt-12 pb-16 lg:pt-16 lg:pb-24">
        <div className="max-w-4xl">
          <motion.div
            initial={shouldReduceMotion ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.25 }}
          >
            <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-gold-500/15 backdrop-blur-md border border-gold-400/40 text-gold-300 text-xs font-semibold uppercase tracking-widest shadow-lg">
              <Sparkles className="w-3.5 h-3.5 text-gold-400" />
              {badgeText}
            </span>
          </motion.div>

          {/* Word-by-word animated serif headline */}
          <h1 className="mt-5 font-display text-4xl sm:text-5xl lg:text-[3.5rem] font-bold tracking-tight leading-[1.12] text-white drop-shadow-[0_4px_24px_rgba(0,0,0,0.65)]">
            {prefixWords.map((word, idx) => (
              <React.Fragment key={`pre-${idx}`}>
                <motion.span
                  className="inline-block"
                  initial={shouldReduceMotion ? false : { opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.5,
                    delay: shouldReduceMotion ? 0 : 0.38 + idx * 0.055,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                >
                  {word}
                </motion.span>{" "}
              </React.Fragment>
            ))}
            <motion.span
              className="inline-block bg-gradient-to-r from-gold-300 via-gold-400 to-amber-300 bg-clip-text text-transparent font-extrabold"
              initial={shouldReduceMotion ? false : { opacity: 0, y: 22, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{
                duration: 0.55,
                delay: shouldReduceMotion ? 0 : 0.38 + prefixWords.length * 0.055,
                ease: [0.22, 1, 0.36, 1],
              }}
            >
              {highlightedCount}
            </motion.span>{" "}
            {suffixWords.map((word, idx) => (
              <React.Fragment key={`suf-${idx}`}>
                <motion.span
                  className="inline-block"
                  initial={shouldReduceMotion ? false : { opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.5,
                    delay: shouldReduceMotion
                      ? 0
                      : 0.44 + (prefixWords.length + 1 + idx) * 0.055,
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
            className="mt-4 max-w-2xl text-base sm:text-lg text-slate-200/95 leading-relaxed drop-shadow"
            initial={shouldReduceMotion ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: shouldReduceMotion ? 0 : 0.8 }}
          >
            {subtitle}
          </motion.p>
        </div>

        {/* Search bar & live KPIs slot */}
        <motion.div
          initial={shouldReduceMotion ? false : { opacity: 0, y: 22 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, delay: shouldReduceMotion ? 0 : 0.92, ease: [0.22, 1, 0.36, 1] }}
        >
          {children}
        </motion.div>
      </div>
    </section>
  );
};
