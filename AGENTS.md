# AGENTS.md — Cahier des charges & Architecture (Sujet 18 : Annonces immobilières)

## Contexte du projet
- **Projet universitaire** : Sujet 18 « Annonces immobilières » — Portail de biens à vendre ou à louer avec organisation des visites.
- **Binôme** : `MAminezzz` & `MouadWork`
- **Objectif** : Recherche rapide, géographique et pertinente grâce à l'architecture hybride **PostgreSQL + PostGIS (SQL)** et **Elasticsearch (NoSQL)** dans une seule application conteneurisée via **Docker Compose**.

## Répartition stricte des rôles des bases de données
1. **PostgreSQL + PostGIS (port hôte `5434`, jamais `5432` ni `5433`)** — *Source de vérité transactionnelle (ACID)* :
   - Données relationnelles et intégrité : `agencies`, `agents`, `owners`, `users`, `properties`, `visits`, `transactions`, `favorites`, `saved_searches`, `alerts`, `outbox_events`, `sync_dead_letters`.
   - Règles métier critiques : unicité et non-chevauchement des visites (aucune visite en double sur un créneau pour un bien ou un agent), cohérence des transactions (vente/location) et statut du bien, contraintes d'intégrité référentielle, géométries PostGIS pour vérification spatiale exacte.
   - Journal transactionnel **Outbox** écrit dans la même transaction SQL que les mutations sur `properties`.

2. **Elasticsearch (port `9200`) + Kibana (port `5601`)** — *Moteur d'indexation, recherche, agrégation et alertes* :
   - Index des annonces `properties` partageant les **mêmes UUID** que PostgreSQL.
   - Recherche texte français tolérante aux fautes (analyseur `french` + fuzziness + synonymes/accent folding).
   - Recherche géospatiale : par rayon (`geo_distance`) et par polygone de quartier / dessiné sur carte (`geo_polygon`).
   - Filtres combinés et facettes dynamiques (`terms` / `range` aggregations : ville, quartier, type de transaction, type de bien, prix, surface, pièces).
   - Calculs analytiques : prix moyen au m² par quartier en **séparant vente et location**.
   - **Percolator** (`saved_searches_percolator`) pour déclencher instantanément les alertes dès qu'une nouvelle annonce correspond à une recherche sauvegardée.

3. **Pourquoi une seule base ne suffit pas** :
   - PostgreSQL seul ne fournit pas nativement la tolérance linguistique française avec scoring BM25, les facettes multi-critères sub-100ms sur de grands volumes ni le percolator inversé temps réel.
   - Elasticsearch seul n'offre pas les transactions ACID multi-tables, les clés étrangères ni l'exclusion atomique de créneaux de visites ou de transactions financières.

## Stack technique & Ports
- **PostgreSQL 16 + PostGIS 3.4** : port hôte `5434` (`5432` interne). *Ne jamais utiliser 5432 ou 5433 sur l'hôte.*
- **Elasticsearch 8.x** : port `9200` (single-node, sécurité configurée proprement ou désactivée en dev local maîtrisé — cohérente entre API, worker et Kibana).
- **Kibana 8.x** : port `5601`.
- **Backend API** : Python 3.12 + FastAPI + SQLAlchemy/psycopg + elasticsearch-py : port `8000`.
- **Worker de synchronisation** : Python 3.12 (lecture outbox par batch, bulk ES, retries exponentiels, dead-letter queue `sync_dead_letters`, percolator -> notifications + Mailpit).
- **Frontend** : React + TypeScript + Vite + Tailwind CSS + Leaflet (+ Leaflet.draw / dessin de polygone) : port `5173` (ou servi via Nginx sur `3000`/`8080`, port unique clair documenté).
- **Mailpit** : SMTP `1025`, UI Web `8025`.

## Exigences fonctionnelles & qualité
- **Données** : Script reproductible (graine fixe) générant **30 000 biens géolocalisés** dans de vraies villes et vrais quartiers marocains (Casablanca, Rabat, Marrakech, Tanger, Agadir, Fès, etc.), prix en **MAD** cohérents, chaque point géométrique appartenant réellement au polygone de son quartier.
- **Synchronisation fiable** : Outbox pattern, `bulk` ES avec `_id = property.id` (idempotence), backoff & reprises sur panne ES, file des échecs (`sync_dead_letters`) consultable/rejouable, script/endpoint de réindexation complète et contrôle de cohérence PG ↔ ES.
- **Alertes sans doublon** : Percolator ES lors de l'indexation d'un bien, déduplication `(saved_search_id, property_id)` en base, notification in-app + e-mail envoyé vers Mailpit.
- **Interface utilisateur commerciale** : Design haut de gamme (bleu nuit `#0B132B` / `#0F172A`, blanc, doré `#D4AF37`), responsive, mode sombre/clair, page d'accueil soignée, recherche liste + carte + dessin de polygone, fiche bien, favoris, demande de visite, comptes `client`, `agent`, `admin`, gestion des biens et transactions.
- **Observabilité pédagogique intégrée** :
  - Badges PostgreSQL vs Elasticsearch sur les résultats et actions affichant la durée (ms) et la requête exécutée.
  - Page `/architecture` (rôle de chaque base, MCD/MLD, flux outbox).
  - Page `/supervision` (santé PG/ES/Worker, lag outbox, dead letters, déclenchement de réindexation et contrôle de cohérence).
  - Page `/dashboard` (tableau de bord des prix au m² par ville/quartier séparant vente et location).

## Livrables & Documentation
- `docs/modele.md` : MCD, MLD et diagrammes Mermaid.
- `docs/rapport.md` : Architecture, modèles, requêtes SQL & DSL ES, mesures réelles (médiane, p95), gestion des pannes, limites.
- `docs/soutenance.md` : Explications simples et réponses aux questions probables du jury.
- `README.md` : Installation, démarrage, comptes de démo, accès pgAdmin (`5434`) et Kibana (`5601`).
- `demarrer.bat` : Script Windows lançant l'ensemble en un double-clic.
- Tests automatisés + GitHub Actions CI.

## Règles Git & Sécurité
- `.env` généré localement avec mots de passe aléatoires, **jamais commité** (`.gitignore`).
- Un commit et un push après chaque étape validée, sans `--force`, sans modification de dates.
- Trailer obligatoire sur chaque commit fait en binôme :
  `Co-authored-by: MouadWork <169256666+MouadWork@users.noreply.github.com>`
- Aucune mesure inventée : toutes les latences et preuves proviennent d'exécutions réelles.
