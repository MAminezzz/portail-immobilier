# AtlasImmo — Portail Immobilier Maroc (PostgreSQL + PostGIS & Elasticsearch)

[![Ouvrir dans GitHub Codespaces](https://github.com/codespaces/badge.svg)](https://codespaces.new/MAminezzz/portail-immobilier)

> **Tester l'application directement depuis GitHub (sans rien installer)** : cliquez sur le badge ci-dessus (**[Ouvrir dans GitHub Codespaces](https://codespaces.new/MAminezzz/portail-immobilier)**) ou dans le dépôt sur **Code → Codespaces → Create codespace on main**. Docker démarre automatiquement les 7 services, génère les 30 000 biens et ouvre l'onglet du portail (port `5173`).

Projet universitaire — **Sujet 18 : Annonces immobilières**  
Binôme : **MAminezzz** & **MouadWork**

---

## 1. Présentation générale

**AtlasImmo** est un portail d'annonces immobilières (vente et location) au Maroc avec recherche plein texte et cartographique, organisation des visites sans chevauchement, gestion des transactions et alertes temps réel.

Architecture hybride conteneurisée via **Docker Compose** :
- **PostgreSQL 16 + PostGIS 3.4** (port hôte `5434`, jamais `5432` ni `5433`) : source de vérité transactionnelle ACID (agences, agents, propriétaires, utilisateurs, biens, visites anti-chevauchement GiST, transactions, favoris, recherches sauvegardées, alertes dédupliquées, outbox et dead-letter queue).
- **Elasticsearch 8.11.0** (`9200`) + **Kibana 8.11.0** (`5601`) : recherche plein texte française tolérante aux fautes, facettes dynamiques (`post_filter` + `aggs`), recherche géospatiale par rayon (`geo_distance`) et polygone (`geo_polygon`), prix moyen au m² (vente et location séparés) et alertes inversées via **Percolator**.
- **Backend FastAPI + Worker Outbox** (Python 3.12, port `8000`) : API REST sécurisée (JWT, RBAC, en-têtes HTTP défensifs, limitation de débit `429`), synchronisation transactionnelle `_bulk` avec backoff exponentiel et rejeu des échecs.
- **Frontend React + TypeScript + Tailwind CSS + Leaflet** (port `5173`) : interface commerciale bleu nuit / ivoire / doré, recherche liste + carte côte à côte avec clustering et dessin de polygone, mode sombre, espaces client/agent/admin et pages d'observabilité.
- **Mailpit** (SMTP `1025`, Web UI `8025`) : réception locale des e-mails d'alerte.

---

## 2. Installation et démarrage en quelques commandes

### Prérequis
- Docker Desktop (avec Docker Compose v2)
- Git

### Installation depuis zéro
```bash
# 1. Cloner le dépôt et entrer dans le dossier
git clone https://github.com/MAminezzz/portail-immobilier.git
cd portail-immobilier

# 2. Initialiser les variables d'environnement locales (personnalisez POSTGRES_PASSWORD et JWT_SECRET)
cp .env.example .env

# 3. Construire et démarrer les 7 services (PostgreSQL, ES, Kibana, Mailpit, API, Worker, Frontend)
docker compose up -d --build

# 4. Peupler les 30 000 biens géolocalisés marocains et les indexer dans Elasticsearch
docker compose exec -T api python -m scripts.seed_data
```

> **Option Windows (1 double-clic)** : exécutez simplement [`demarrer.bat`](demarrer.bat) ; il initialise `.env` si absent, lance Docker Desktop, démarre la stack, génère les 30 000 biens et ouvre `http://localhost:5173`.

---

## 3. Comptes de démonstration & Accès aux services

| Service | URL / Adresse | Rôle / Accès |
|---|---|---|
| **Portail Web AtlasImmo** | http://localhost:5173 | Application utilisateur complète (clair/sombre) |
| **API FastAPI (Swagger)** | http://localhost:8000/docs | Documentation OpenAPI interactive |
| **Kibana** | http://localhost:5601 | Exploration des index `properties` & `saved_searches_percolator` |
| **Mailpit (E-mails)** | http://localhost:8025 | Boîte de réception des alertes Percolator |
| **PostgreSQL + PostGIS** | `localhost:5434` | Base `portail_immo` (identifiants dans `.env` ; ports `5432`/`5433` libres) |

### Comptes de démonstration (connexion en 1 clic sur `/connexion`)
- **Client** : `client@atlasimmo.ma` / `AtlasClient2026!`
- **Agent Casablanca** : `agent.casa@atlasimmo.ma` / `AtlasAgent2026!`
- **Agent Rabat** : `agent.rabat@atlasimmo.ma` / `AtlasAgent2026!`
- **Administrateur** : `admin@atlasimmo.ma` / `AtlasAdmin2026!`

---

## 4. Captures d'écran

| Page d'accueil | Recherche liste + carte & polygone |
|---|---|
| ![Page d'accueil AtlasImmo](docs/screenshots/accueil.png) | ![Recherche split et carte Leaflet](docs/screenshots/recherche_carte.png) |

| Fiche bien & visite anti-doublon | Espace Professionnel (Agent / Admin) |
|---|---|
| ![Fiche bien détaillée](docs/screenshots/fiche_bien.png) | ![Espace professionnel AtlasImmo](docs/screenshots/espace_pro.png) |

---

## 5. Consulter les données dans pgAdmin et Kibana

### Dans pgAdmin (port `5434`)
1. **pgAdmin 4** -> clic droit sur *Servers* -> *Register* -> *Server…*
2. Onglet **General** : `AtlasImmo (Port 5434)`.
3. Onglet **Connection** :
   - **Host** : `localhost` · **Port** : `5434`
   - **Maintenance database** : valeur de `POSTGRES_DB` (défaut `portail_immo`)
   - **Username** : valeur de `POSTGRES_USER` (défaut `immo_admin`)
   - **Password** : valeur de `POSTGRES_PASSWORD` dans votre fichier `.env` local.

### Dans Kibana (port `5601`)
Ouvrez `http://localhost:5601` -> **Management -> Dev Tools** :
```json
GET properties/_count
GET saved_searches_percolator/_search
```

---

## 6. Tests, résilience et benchmarks

```bash
# Tests unitaires (exécutés aussi en CI GitHub Actions)
docker compose exec -T api pytest tests/test_unit.py -v

# Tests unitaires + intégration bout-en-bout (PG + ES + Percolator + RBAC)
docker compose exec -T api pytest tests/test_unit.py tests/test_integration.py -v

# Contrôle de cohérence PostgreSQL <-> Elasticsearch
docker compose exec -T api python -m scripts.check_consistency

# Simulation de panne Elasticsearch, file d'échecs (DLQ) et reprise
docker compose exec -T api python -m scripts.test_es_outage

# Benchmarks PG vs ES (100 répétitions/requête, médiane, p95 et débit de synchro)
python scripts/benchmark.py --iterations 100
```

---

## 7. Documentation du projet
- [Modèles MCD / MLD & Flux Outbox](docs/modele.md)
- [Rapport technique complet, benchmarks 100x & historique Git](docs/rapport.md)
- [Guide de soutenance & questions du jury](docs/soutenance.md)
