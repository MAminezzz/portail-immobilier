import React from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, Sparkles } from "lucide-react";
import { assetUrl } from "../api";

interface GalleryItem {
  image: string;
  title: string;
  location: string;
  tag: string;
  href: string;
}

const ROW_ONE: GalleryItem[] = [
  {
    image: "/images/hero-villa-anfa.jpg",
    title: "Villa Architecte & Miroir d'Eau",
    location: "Anfa, Casablanca",
    tag: "Villa Prestige",
    href: "/recherche?city=Casablanca&property_type=villa",
  },
  {
    image: "/images/gal-salon-luxe.jpg",
    title: "Salon Lumineux & Baies Vitrées",
    location: "Gauthier, Casablanca",
    tag: "Intérieur Design",
    href: "/recherche?city=Casablanca&property_type=appartement",
  },
  {
    image: "/images/gal-terrasse-piscine.jpg",
    title: "Terrasse Ensoleillée & Piscine",
    location: "Palmeraie, Marrakech",
    tag: "Vente & Location",
    href: "/recherche?city=Marrakech&has_pool=true",
  },
  {
    image: "/images/gal-cuisine-design.jpg",
    title: "Cuisine Contemporaine Équipée",
    location: "Agdal, Rabat",
    tag: "Clés en main",
    href: "/recherche?city=Rabat&property_type=appartement",
  },
  {
    image: "/images/hero-riad-marrakech.jpg",
    title: "Riad d'Exception & Suites",
    location: "Médina, Marrakech",
    tag: "Patrimoine",
    href: "/recherche?city=Marrakech&property_type=riad",
  },
  {
    image: "/images/gal-suite-parentale.jpg",
    title: "Suite Parentale Panoramique",
    location: "Souissi, Rabat",
    tag: "Haut Standing",
    href: "/recherche?city=Rabat&property_type=villa",
  },
];

const ROW_TWO: GalleryItem[] = [
  {
    image: "/images/hero-salon-rabat.jpg",
    title: "Séjour Double Hauteur",
    location: "Hay Riad, Rabat",
    tag: "Duplex Luxe",
    href: "/recherche?city=Rabat&property_type=duplex",
  },
  {
    image: "/images/gal-villa-facade.jpg",
    title: "Façade Contemporaine & Jardin",
    location: "Malabata, Tanger",
    tag: "Vue Dégagée",
    href: "/recherche?city=Tanger&property_type=villa",
  },
  {
    image: "/images/gal-loft-lumineux.jpg",
    title: "Appartement Meublé & Décoré",
    location: "Maârif, Casablanca",
    tag: "Prêt à vivre",
    href: "/recherche?city=Casablanca&property_type=appartement",
  },
  {
    image: "/images/col-riad-patio.jpg",
    title: "Cour Intérieure & Zellige",
    location: "Fès El Bali, Fès",
    tag: "Riad Authentique",
    href: "/recherche?city=F%C3%A8s&property_type=riad",
  },
  {
    image: "/images/gal-chambre-riad.jpg",
    title: "Chambre Raffinée & Boiseries",
    location: "Hivernage, Marrakech",
    tag: "Confort Absolu",
    href: "/recherche?city=Marrakech",
  },
  {
    image: "/images/gal-studio-cosy.jpg",
    title: "Studio Urbain & Finitions Soignées",
    location: "Centre Ville, Tanger",
    tag: "Investissement",
    href: "/recherche?city=Tanger&property_type=studio",
  },
];

const GalleryTrack: React.FC<{ items: GalleryItem[]; reverse?: boolean }> = ({ items, reverse = false }) => {
  const doubled = [...items, ...items];

  return (
    <div className="overflow-hidden marquee-group py-2">
      <div
        className={`flex gap-4 w-max will-change-transform ${
          reverse ? "animate-marquee-right" : "animate-marquee-left"
        }`}
      >
        {doubled.map((item, idx) => (
          <Link
            key={`${item.title}-${idx}`}
            to={item.href}
            className="group relative w-[270px] sm:w-[320px] h-[200px] sm:h-[220px] rounded-2xl overflow-hidden shrink-0 border border-ivory-300/70 dark:border-gold-500/25 hover:border-gold-500 shadow-md hover:shadow-[0_20px_40px_-15px_rgba(201,154,46,0.38)] transition-all duration-300"
          >
            <img
              src={assetUrl(item.image)}
              alt={item.title}
              className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700 ease-out"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-navy-950/90 via-navy-950/25 to-transparent" />

            <div className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-navy-950/75 backdrop-blur-md border border-gold-400/40 text-gold-300 text-[10px] font-semibold uppercase tracking-wider">
              {item.tag}
            </div>

            <div className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/15 backdrop-blur-md text-white group-hover:bg-gold-400 group-hover:text-navy-950 flex items-center justify-center transition">
              <ArrowUpRight className="w-4 h-4" />
            </div>

            <div className="absolute inset-x-0 bottom-0 p-4 text-white">
              <div className="text-[11px] uppercase tracking-wider text-gold-300 font-semibold">
                {item.location}
              </div>
              <div className="font-display text-base sm:text-lg font-bold leading-snug group-hover:text-gold-300 transition">
                {item.title}
              </div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
};

export const LuxuryGalleryMarquee: React.FC = () => {
  return (
    <section className="mt-16 py-12 bg-gradient-to-b from-ivory-200/70 via-ivory-100 to-ivory-100 dark:from-navy-900/60 dark:via-navy-950 dark:to-navy-950 border-y border-ivory-300/80 dark:border-gold-500/15">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.22em] text-gold-600 dark:text-gold-400">
            <Sparkles className="w-3.5 h-3.5" /> Galerie Immobilière en Mouvement
          </span>
          <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-navy-900 dark:text-white">
            Intérieurs d&apos;exception &amp; architectures de rêve
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
            Survolez une photo pour mettre en pause ou cliquez pour explorer les biens similaires.
          </p>
        </div>
        <Link
          to="/recherche"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-navy-900 dark:bg-gold-500 text-white dark:text-navy-950 text-xs font-bold hover:opacity-90 transition shadow"
        >
          Voir toute la collection →
        </Link>
      </div>

      <div className="space-y-4">
        <GalleryTrack items={ROW_ONE} />
        <GalleryTrack items={ROW_TWO} reverse />
      </div>
    </section>
  );
};
