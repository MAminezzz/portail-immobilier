# AtlasImmo — Portail Immobilier Maroc (PostgreSQL + PostGIS & Elasticsearch)

Projet universitaire — **Sujet 18 : Annonces immobilières**  
Binôme : **MAminezzz** & **MouadWork**

---

## 1. Présentation générale

**AtlasImmo** est un portail complet d'annonces immobilières (vente et location) au Maroc avec organisation des visites, gestion des transactions et alertes temps réel.

Il repose sur une architecture hybride conteneurisée via **Docker Compose** :
- **PostgreSQL 16 + PostGIS 3.4** (port hôte `5434`) : source de vérité transactionnelle ACID (agences, agents, propriétaires, utilisateurs, biens, visites anti-chevauchement GiST, transactions, favoris, recherches sauvegardées, alertes dédupliquées, outbox et dead-letter queue).
- **Elasticsearch 8.11.0** (port `9200`) + **Kibana** (port `5601`) : recherche plein texte française tolérante aux fautes, facettes dynamiques, recherche géospatiale par rayon (`geo_distance`) et par polygone (`geo_polygon`), analytique prix au m² (vente vs location séparés) et alertes inversées via **Percolator**.
- **Backend FastAPI + Worker Outbox** (Python 3.12, port `8000`) : API REST, synchronisation transactionnelle par batch `_bulk`, backoff exponentiel et rejeu des échecs.
- **Frontend React + TypeScript + Tailwind CSS + Leaflet** (port `5173`) : interface commerciale bleu nuit / blanc / doré avec mode sombre, carte interactive avec dessin de polygone, et badges d'observabilité SQL vs Elasticsearch sur chaque écran.
- **Mailpit** (SMTP `1025`, Web UI `8025`) : capture des e-mails d'alerte.

---

## 2. Démarrage rapide

### Sur Windows (en un double-clic)
Double-cliquez sur **`demarrer.bat`** à la racine du projet.  
Le script démarre Docker Desktop si nécessaire, construit et lance tous les conteneurs, attend que l'API soit prête, génère les **30 000 biens marocains** (si la base est vide), puis ouvre `http://localhost:5173`.

### En ligne de commande
```bash
# 1. Créer .env à partir de .env.example (généré automatiquement sur ce poste)
cp .env.example .env

# 2. Lancer toute la stack
docker compose up -d --build

# 3. Générer les 30 000 biens + indexation Elasticsearch (idempotent)
docker compose exec api python -m scripts.seed_data
```

---

## 3. Accès aux services & Comptes de démonstration

| Service | URL / Adresse | Notes |
|---|---|---|
| **Portail Web AtlasImmo** | http://localhost:5173 | Interface principale (mode clair/sombre) |
| **API FastAPI (Swagger)** | http://localhost:8000/docs | Documentation interactive OpenAPI |
| **Kibana** | http://localhost:5601 | Exploration des index `properties` et `saved_searches_percolator` |
| **Mailpit (E-mails)** | http://localhost:8025 | Boîte de réception locale des alertes |
| **PostgreSQL + PostGIS** | `localhost:5434` | Base `portail_immo` (identifiants dans `.env` ; ports 5432/5433 non utilisés) |

### Comptes de démonstration (connexion en 1 clic sur `/connexion`)
- **Client** : `client@atlasimmo.ma` / `AtlasClient2026!`
- **Agent Casablanca** : `agent.casa@atlasimmo.ma` / `AtlasAgent2026!`
- **Agent Rabat** : `agent.rabat@atlasimmo.ma` / `AtlasAgent2026!`
- **Administrateur** : `admin@atlasimmo.ma` / `AtlasAdmin2026!`

---

## 4. Voir les données dans pgAdmin et Kibana

### Dans pgAdmin (port `5434`)
1. Ouvrez **pgAdmin 4** -> clic droit sur *Servers* -> *Register* -> *Server…*
2. Onglet **General** : Nom `AtlasImmo (Port 5434)`.
3. Onglet **Connection** :
   - **Host** : `localhost`
   - **Port** : `5434`
   - **Maintenance database** : `portail_immo`
   - **Username** : `immo_admin`
   - **Password** : la valeur de `POSTGRES_PASSWORD` présente dans votre fichier `.env` local.
4. Dépliez `Databases -> portail_immo -> Schemas -> public -> Tables` pour consulter `properties`, `visits`, `transactions`, `outbox_events`, `sync_dead_letters`, etc.

### Dans Kibana (port `5601`)
1. Ouvrez **http://localhost:5601**.
2. Allez dans le menu **Management -> Dev Tools** pour exécuter des requêtes DSL directement :
   ```json
   GET properties/_count
   GET saved_searches_percolator/_search
   ```
3. Ou créez une *Data View* dans **Stack Management -> Data Views** sur le motif `properties` pour explorer les 30 000 documents dans **Discover**.

---

## 5. Scripts de test, résilience & benchmarks

```bash
# Tests unitaires
cd backend && pytest tests/test_unit.py -v

# Tests d'intégration bout-en-bout (stack Docker démarrée)
docker compose exec api pytest tests/test_integration.py -v

# Contrôle de cohérence PG <-> ES
docker compose exec api python -m scripts.check_consistency

# Simulation panne Elasticsearch + DLQ + reprise
docker compose exec api python -m scripts.test_es_outage

# Benchmarks réels (médiane & p95)
docker compose exec api python -m scripts.benchmark
```

---

## 6. Documentation technique
- [Modèles MCD / MLD & Flux Outbox](docs/modele.md)
- [Rapport technique, requêtes & mesures réelles](docs/rapport.md)
- [Guide de soutenance & questions du jury](docs/soutenance.md)
