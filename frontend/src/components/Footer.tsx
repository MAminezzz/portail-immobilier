import React from "react";
import { Link } from "react-router-dom";

export const Footer: React.FC = () => (
  <footer className="mt-16 border-t border-slate-200 dark:border-slate-800 bg-navy-950 text-slate-300">
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 grid grid-cols-1 md:grid-cols-3 gap-8 text-sm">
      <div>
        <div className="text-lg font-bold text-white">
          Atlas<span className="text-gold-400">Immo</span>
        </div>
        <p className="mt-2 text-slate-400 leading-relaxed">
          Portail immobilier marocain hybride combinant <strong>PostgreSQL + PostGIS</strong> (source de vérité ACID)
          et <strong>Elasticsearch</strong> (recherche full-text française, facettes, géospatial &amp; percolator).
        </p>
      </div>
      <div>
        <div className="font-semibold text-white mb-2">Navigation</div>
        <ul className="space-y-1.5 text-slate-400">
          <li><Link to="/recherche" className="hover:text-gold-400">Recherche multicritère &amp; Carte</Link></li>
          <li><Link to="/dashboard" className="hover:text-gold-400">Analytique Prix au m² (MAD)</Link></li>
          <li><Link to="/architecture" className="hover:text-gold-400">Architecture PG + ES</Link></li>
          <li><Link to="/supervision" className="hover:text-gold-400">Supervision Outbox &amp; DLQ</Link></li>
        </ul>
      </div>
      <div>
        <div className="font-semibold text-white mb-2">Outils &amp; Observabilité</div>
        <ul className="space-y-1.5 text-slate-400">
          <li>Kibana : <a href="http://localhost:5601" target="_blank" rel="noreferrer" className="text-gold-400 hover:underline">http://localhost:5601</a></li>
          <li>Mailpit (E-mails alertes) : <a href="http://localhost:8025" target="_blank" rel="noreferrer" className="text-gold-400 hover:underline">http://localhost:8025</a></li>
          <li>API Swagger : <a href="http://localhost:8000/docs" target="_blank" rel="noreferrer" className="text-gold-400 hover:underline">http://localhost:8000/docs</a></li>
          <li className="text-xs text-slate-500 pt-1">Binôme MAminezzz &amp; MouadWork — Sujet 18</li>
        </ul>
      </div>
    </div>
  </footer>
);
