import React from "react";
import { Link } from "react-router-dom";

export const Footer: React.FC = () => (
  <footer className="mt-16 border-t border-gold-500/20 bg-navy-950 text-slate-300">
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 md:grid-cols-3 gap-8 text-sm">
      <div>
        <div className="font-display text-xl font-bold text-white">
          Atlas<span className="text-gold-400">Immo</span>
        </div>
        <p className="mt-2.5 text-slate-400 leading-relaxed">
          Portail immobilier de référence au Maroc pour l&apos;achat, la vente et la location de résidences d&apos;exception,
          villas, riads et appartements contemporains.
        </p>
      </div>
      <div>
        <div className="font-semibold text-white mb-2.5">Explorer</div>
        <ul className="space-y-1.5 text-slate-400">
          <li><Link to="/recherche?transaction_type=vente" className="hover:text-gold-400 transition">Acheter un bien</Link></li>
          <li><Link to="/recherche?transaction_type=location" className="hover:text-gold-400 transition">Louer un bien</Link></li>
          <li><Link to="/dashboard" className="hover:text-gold-400 transition">Tendances &amp; Prix au m² (MAD)</Link></li>
          <li><Link to="/connexion" className="hover:text-gold-400 transition">Espace Client &amp; Conseillers</Link></li>
        </ul>
      </div>
      <div>
        <div className="font-semibold text-white mb-2.5">Villes principales</div>
        <ul className="space-y-1.5 text-slate-400">
          <li><Link to="/recherche?city=Casablanca" className="hover:text-gold-400 transition">Casablanca · Anfa, Maârif, Gauthier</Link></li>
          <li><Link to="/recherche?city=Rabat" className="hover:text-gold-400 transition">Rabat · Souissi, Hay Riad, Agdal</Link></li>
          <li><Link to="/recherche?city=Marrakech" className="hover:text-gold-400 transition">Marrakech · Hivernage, Palmeraie, Guéliz</Link></li>
          <li className="text-xs text-slate-500 pt-1">© {new Date().getFullYear()} AtlasImmo — Tous droits réservés</li>
        </ul>
      </div>
    </div>
  </footer>
);
