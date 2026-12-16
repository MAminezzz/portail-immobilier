import React from "react";
import { ArrowRight, Database, GitMerge, Layers, ShieldAlert, Zap } from "lucide-react";

export const ArchitecturePage: React.FC = () => {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-10">
      <div className="p-8 rounded-3xl bg-gradient-to-br from-navy-950 via-navy-900 to-navy-800 text-white border border-gold-500/30 shadow-xl">
        <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-gold-500/15 text-gold-400 text-xs font-bold uppercase tracking-wider">
          <Layers className="w-4 h-4" /> Architecture Hybride SQL + NoSQL
        </span>
        <h1 className="mt-4 font-display text-3xl sm:text-4xl font-bold">
          Pourquoi PostgreSQL + PostGIS ET Elasticsearch ?
        </h1>
        <p className="mt-3 text-slate-300 max-w-3xl text-sm sm:text-base leading-relaxed">
          Chaque moteur répond à une contrainte d&apos;ingénierie précise : les <strong>transactions ACID et l&apos;intégrité</strong>{" "}
          relèvent de PostgreSQL, tandis que la <strong>recherche floue, géospatiale, les facettes et le Percolator</strong>{" "}
          relèvent d&apos;Elasticsearch. Les deux partagent les <strong>mêmes UUID</strong>.
        </p>
      </div>

      {/* Comparison cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-6 rounded-2xl bg-white dark:bg-navy-800 border border-sky-500/30 shadow-sm space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center">
              <Database className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">PostgreSQL 16 + PostGIS 3.4</h2>
              <div className="text-xs font-mono text-sky-600 dark:text-sky-400">Source de vérité transactionnelle · Port 5434</div>
            </div>
          </div>
          <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-300">
            <li>• <strong>Tables métier</strong> : <code>agencies</code>, <code>agents</code>, <code>owners</code>, <code>users</code>, <code>neighborhoods</code>, <code>properties</code>, <code>visits</code>, <code>transactions</code>, <code>favorites</code>, <code>saved_searches</code>, <code>alerts</code>.</li>
            <li>• <strong>Anti-double réservation</strong> : contraintes d&apos;exclusion <code>EXCLUDE USING gist</code> sur <code>tstzrange(scheduled_start, scheduled_end)</code> empêchant deux visites simultanées sur un même bien ou un même agent.</li>
            <li>• <strong>Unicité des ventes/locations</strong> : index unique partiel <code>WHERE status = &apos;finalisee&apos;</code> sur <code>transactions</code>.</li>
            <li>• <strong>Vérification spatiale exacte</strong> : <code>ST_Contains(boundary, location)</code> garantit que chaque bien est situé dans son quartier officiel.</li>
            <li>• <strong>Journal Outbox</strong> : <code>outbox_events</code> écrit dans la même transaction SQL que les mutations sur <code>properties</code>.</li>
          </ul>
        </div>

        <div className="p-6 rounded-2xl bg-white dark:bg-navy-800 border border-amber-500/30 shadow-sm space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <Zap className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">Elasticsearch 8 + Kibana 8</h2>
              <div className="text-xs font-mono text-amber-600 dark:text-amber-400">Moteur de recherche, facettes &amp; alertes · Port 9200 / 5601</div>
            </div>
          </div>
          <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-300">
            <li>• <strong>Index <code>properties</code></strong> : même UUID <code>_id</code> que PostgreSQL (idempotence des réindexations et <code>_bulk</code>).</li>
            <li>• <strong>Tolérance aux fautes françaises</strong> : analyseur personnalisé <code>french_immo</code> (élision, accents, stemming léger, synonymes) + <code>fuzziness: &quot;AUTO&quot;</code> + pertinence BM25.</li>
            <li>• <strong>Géospatial rapide</strong> : recherche par rayon (<code>geo_distance</code>) et par polygone dessiné sur carte (<code>geo_polygon</code>).</li>
            <li>• <strong>Facettes &amp; Analytique</strong> : compteurs dynamiques par ville, quartier, type, tranches de prix et calcul du prix/m² séparé Vente / Location en quelques millisecondes.</li>
            <li>• <strong>Percolator inversé</strong> : index <code>saved_searches_percolator</code> évaluant chaque nouvelle annonce contre toutes les recherches sauvegardées.</li>
          </ul>
        </div>
      </div>

      {/* Why one DB is not enough */}
      <div className="p-6 rounded-2xl bg-white dark:bg-navy-800 border border-slate-200 dark:border-slate-700 space-y-4">
        <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <ShieldAlert className="w-5 h-5 text-gold-500" /> Pourquoi une seule base ne suffit pas ?
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm text-slate-600 dark:text-slate-300">
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-navy-900">
            <div className="font-bold text-slate-900 dark:text-white mb-1">Si l&apos;on utilisait uniquement PostgreSQL :</div>
            La recherche floue multi-champs sur 30 000+ descriptions françaises avec synonymes, scoring BM25, facettes
            multi-critères simultanées et requêtes inversées (Percolator sur milliers d&apos;alertes) dégraderait fortement
            les latences et surchargerait la base transactionnelle.
          </div>
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-navy-900">
            <div className="font-bold text-slate-900 dark:text-white mb-1">Si l&apos;on utilisait uniquement Elasticsearch :</div>
            Elasticsearch est éventuellement cohérent et ne supporte ni les transactions ACID multi-tables, ni les clés
            étrangères (agences, agents, propriétaires), ni les contraintes atomiques d&apos;exclusion de créneaux de visites
            ou de clôture unique de transaction.
          </div>
        </div>
      </div>

      {/* Outbox pipeline */}
      <div className="p-6 rounded-2xl bg-white dark:bg-navy-800 border border-slate-200 dark:border-slate-700 space-y-5">
        <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <GitMerge className="w-5 h-5 text-gold-500" /> Pipeline de synchronisation Outbox &amp; Résilience
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 items-center text-xs text-center">
          {[
            { step: "1. Mutation API", desc: "POST/PUT/DELETE bien -> PostgreSQL + outbox_events (1 transaction ACID)" },
            { step: "2. Worker Polling", desc: "SELECT ... FOR UPDATE SKIP LOCKED par batch de 250 événements" },
            { step: "3. Bulk Idempotent", desc: "POST /properties/_bulk avec _id = property.id (UUID identique)" },
            { step: "4. Percolator & Mailpit", desc: "Matching alertes sans doublon (UNIQUE search_id, property_id)" },
            { step: "5. Reprise & DLQ", desc: "Backoff exponentiel (1s, 2s, 4s) puis sync_dead_letters rejouable" },
          ].map((item, idx) => (
            <div key={item.step} className="relative p-4 rounded-xl bg-slate-50 dark:bg-navy-900 border border-slate-200 dark:border-slate-700 h-full flex flex-col justify-center">
              <div className="font-bold text-gold-600 dark:text-gold-400">{item.step}</div>
              <div className="mt-1 text-slate-600 dark:text-slate-300 leading-relaxed">{item.desc}</div>
              {idx < 4 && (
                <ArrowRight className="hidden sm:block w-4 h-4 text-gold-500 absolute -right-2.5 top-1/2 -translate-y-1/2 bg-white dark:bg-navy-800 rounded-full" />
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
