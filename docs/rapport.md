# Rapport Technique — AtlasImmo (Sujet 18 : Annonces immobilières)

**Binôme** : `MAminezzz` & `MouadWork`  
**Dépôt GitHub** : `https://github.com/MAminezzz/portail-immobilier` (tag `v1.0`)  
**Stack** : PostgreSQL 16 + PostGIS 3.4 (`5434`) · Elasticsearch 8.11.0 (`9200`) + Kibana 8.11.0 (`5601`) · Python 3.12 + FastAPI · React + TypeScript + Tailwind CSS + Leaflet · Mailpit (`1025`/`8025`) · Docker Compose

---

## 1. Contexte et justification de l'architecture hybride

Le portail **AtlasImmo** répond au sujet 18 (*Annonces immobilières*) : permettre la recherche rapide, géographique et pertinente parmi **30 000 biens immobiliers marocains** (vente et location), tout en garantissant une gestion transactionnelle fiable des visites, ventes, locations, favoris et alertes personnalisées.

### Pourquoi une seule base de données ne suffit pas ?
- **Limites de PostgreSQL seul** :
  - `ILIKE` et le SQL classique ne tolèrent pas les fautes de frappe (`'vila piscne anfa'` retourne **0 résultat** en `ILIKE` SQL contre **276 résultats pertinents** en **16,95 ms** sur Elasticsearch avec `fuzziness: "AUTO"` et analyseur `french`).
  - L'évaluation simultanée de facettes dynamiques multi-critères (`cities`, `neighborhoods`, `property_types`, `price_ranges`), de tris par pertinence BM25 et de filtres géographiques nécessite un moteur inversé dédié pour rester fluide à grand volume.
  - PostgreSQL ne dispose pas d'un moteur inversé de requêtes persistantes équivalent au **Percolator** pour confronter instantanément chaque nouvelle annonce aux recherches sauvegardées.
- **Limites d'Elasticsearch seul** :
  - Elasticsearch repose sur une cohérence éventuelle (*near real-time refresh*) et ne fournit ni transactions ACID multi-tables ni clés étrangères (`agencies`, `agents`, `owners`, `users`).
  - Impossible d'y imposer une contrainte atomique empêchant deux clients de réserver au même instant le même créneau de visite pour un bien ou un agent, ni de garantir l'unicité d'une vente finalisée.

### Répartition stricte des rôles
| Composant | Rôle | Données / Index |
|---|---|---|
| **PostgreSQL 16 + PostGIS 3.4** (`5434`) | Source de vérité transactionnelle (ACID) | `agencies`, `users`, `agents`, `owners`, `neighborhoods`, `properties`, `visits`, `transactions`, `favorites`, `saved_searches`, `alerts`, `outbox_events`, `sync_dead_letters` |
| **Elasticsearch 8.11.0** (`9200`) | Recherche plein texte, géo, facettes, analytique & Percolator | Index `properties` (`_id = property.id`, UUID communs avec PostgreSQL) et index `saved_searches_percolator` (`_id = saved_search.id`) |

---

## 2. Modèles de données et contraintes d'intégrité

Les schémas MCD, MLD et le diagramme de séquence Outbox sont détaillés dans [docs/modele.md](modele.md).

Contraintes critiques implémentées dans les migrations Alembic (`0001_initial_schema.py` et `0002_prop_created_idx`) :
1. **Identifiants UUID partagés** : chaque bien possède un `UUID` généré en PostgreSQL et réutilisé comme `_id` dans Elasticsearch (`_id = str(property.id)`).
2. **Zéro visite en double** : grâce à `btree_gist`, deux contraintes `EXCLUDE USING gist` sur `visits` interdisent tout chevauchement de `tstzrange(scheduled_start, scheduled_end, '[)')` pour un même bien (`ex_visits_no_property_overlap`) ou un même agent (`ex_visits_no_agent_overlap`) tant que `status IN ('planifiee', 'confirmee')` -> rejet atomique `HTTP 409 Conflict`.
3. **Unicité de transaction finalisée** : index unique partiel `uq_transactions_finalized_property` sur `(property_id) WHERE status = 'finalisee'`.
4. **Cohérence géométrique PostGIS** : colonnes `location Geometry(POINT, 4326)` sur `properties` et `boundary Geometry(POLYGON, 4326)` sur `neighborhoods`, validées via `ST_Contains(boundary, location)`.
5. **Alertes sans doublon** : contrainte `UNIQUE (saved_search_id, property_id)` sur `alerts` couplée à `INSERT ... ON CONFLICT DO NOTHING`.
6. **Index de tri gestion** (`0002_prop_created_idx`) : index `(created_at DESC)` et `(agent_id, created_at DESC)` ramenant l'endpoint `/api/properties/manage/mine` de **4 249 ms à 57 ms**.

---

## 3. Jeu de données reproductible (30 000 biens)

Le script [backend/scripts/seed_data.py](../backend/scripts/seed_data.py) (`SEED = 20260418`) génère de façon idempotente :
- **6 agences**, **8 agents**, **60 propriétaires**, **14 comptes clients/admin**.
- **31 quartiers réels** dotés de polygones PostGIS répartis sur **8 villes marocaines** : Casablanca, Rabat, Marrakech, Tanger, Agadir, Fès, Meknès et Tétouan.
- **30 000 biens géolocalisés** avec prix réalistes en **MAD** (vente et location séparées) et **0 point hors polygone** vérifié par `ST_Contains`.

---

## 4. Requêtes représentatives (SQL & DSL Elasticsearch)

### SQL (PostgreSQL + PostGIS) — Vérification d'appartenance au quartier
```sql
SELECT ST_Contains(boundary, ST_SetSRID(ST_MakePoint(:lon, :lat), 4326))
FROM neighborhoods
WHERE id = :nid;
```

### SQL (PostgreSQL + PostGIS) — Recherche par rayon 5 km
```sql
SELECT id, ST_Distance(location::geography, ST_SetSRID(ST_MakePoint(-7.6345, 33.5815), 4326)::geography) AS dist_m
FROM properties
WHERE status = 'disponible'
  AND ST_DWithin(location::geography, ST_SetSRID(ST_MakePoint(-7.6345, 33.5815), 4326)::geography, 5000)
ORDER BY dist_m ASC
LIMIT 20;
```

### DSL Elasticsearch — Recherche texte floue + rayon + facettes (`aggs` + `post_filter`)
```json
{
  "query": {
    "bool": {
      "must": [
        { "multi_match": { "query": "vila", "fields": ["title^3", "neighborhood.text^2", "city.text^2", "description", "address"], "fuzziness": "AUTO", "prefix_length": 1 } },
        { "multi_match": { "query": "piscne", "fields": ["title^3", "neighborhood.text^2", "city.text^2", "description", "address"], "fuzziness": "AUTO", "prefix_length": 1 } },
        { "multi_match": { "query": "anfa", "fields": ["title^3", "neighborhood.text^2", "city.text^2", "description", "address"], "fuzziness": "AUTO", "prefix_length": 1 } }
      ],
      "filter": [
        { "term": { "status": "disponible" } },
        { "geo_distance": { "distance": "5km", "location": { "lat": 33.5815, "lon": -7.6345 } } }
      ]
    }
  },
  "aggs": {
    "cities": { "terms": { "field": "city", "size": 20 } },
    "neighborhoods": { "terms": { "field": "neighborhood", "size": 30 } },
    "property_types": { "terms": { "field": "property_type", "size": 15 } }
  }
}
```

### DSL Elasticsearch — Analytique prix moyen au m² (Vente vs Location séparés)
```json
{
  "size": 0,
  "query": { "bool": { "filter": [{ "term": { "status": "disponible" } }] } },
  "aggs": {
    "by_transaction_type": {
      "terms": { "field": "transaction_type", "size": 5 },
      "aggs": {
        "avg_price_m2": { "avg": { "field": "price_per_m2" } },
        "by_city": {
          "terms": { "field": "city", "size": 25 },
          "aggs": {
            "by_neighborhood": {
              "terms": { "field": "neighborhood", "size": 40 },
              "aggs": { "avg_price_m2": { "avg": { "field": "price_per_m2" } } }
            }
          }
        }
      }
    }
  }
}
```

---

## 5. Mesures réelles de performance — 100 répétitions PG vs ES (30 000 biens)

Toutes les mesures ci-dessous ont été exécutées réellement sur la stack Docker Compose locale via `python -m scripts.benchmark --iterations 100` (**100 répétitions** après warm-up pour chaque requête).

### Comparatif PostgreSQL + PostGIS vs Elasticsearch

| Scénario | Moteur | Itérations | Médiane (ms) | p95 (ms) | Min (ms) | Max (ms) | Résultats |
|---|---|---:|---:|---:|---:|---:|---:|
| **1a. Texte exact** (`'villa piscine anfa'`) | PostgreSQL (`ILIKE`) | 100 | 222,00 | 423,22 | 187,24 | 959,96 | 20 (limité) |
| **1a. Texte exact** (`'villa piscine anfa'`) | **Elasticsearch (`multi_match`)** | 100 | **31,06** | **54,76** | 19,23 | 309,07 | **276** + facettes |
| **1b. Texte avec fautes** (`'vila piscne anfa'`) | PostgreSQL (`ILIKE`) | 100 | 195,95 | 508,21 | 176,89 | 705,63 | **0** (échec fonctionnel) |
| **1b. Texte avec fautes** (`'vila piscne anfa'`) | **Elasticsearch (`fuzziness AUTO`)** | 100 | **16,95** | **31,44** | 11,89 | 61,54 | **276** + facettes |
| **2. Rayon 5 km** (Maârif) | PostGIS (`ST_DWithin` geography) | 100 | 160,11 | 286,00 | 130,89 | 343,41 | 20 (limité) |
| **2. Rayon 5 km** (Maârif) | **Elasticsearch (`geo_distance`)** | 100 | **13,83** | **23,44** | 9,33 | 35,90 | **5 238** + facettes |
| **3. Polygone** (Anfa–Maârif) | **PostGIS (`ST_Contains` + `LIMIT 20`)** | 100 | **1,31** | **2,39** | 0,95 | 2,92 | 20 (sans total/facettes) |
| **3. Polygone** (Anfa–Maârif) | Elasticsearch (`geo_polygon` + facettes) | 100 | 20,12 | 45,47 | 14,67 | 60,90 | **2 694** + facettes |
| **4. Filtres + Facettes** (`Casa, vente, 500k–2,5M`) | **PostgreSQL (`GROUP BY` B-tree)** | 100 | **9,46** | **15,58** | 5,62 | 19,35 | 1 725 (groupes seuls) |
| **4. Filtres + Facettes** (`Casa, vente, 500k–2,5M`) | Elasticsearch (`aggs + post_filter`) | 100 | 18,10 | 34,14 | 10,18 | 94,82 | 1 725 (20 hits + 4 facettes) |
| **5. Prix moyen au m²** (Vente & Location séparés) | PostgreSQL (`AVG GROUP BY`) | 100 | 42,95 | 104,72 | 32,73 | 440,78 | 62 groupes |
| **5. Prix moyen au m²** (Vente & Location séparés) | **Elasticsearch (`terms + avg`)** | 100 | **11,13** | **18,47** | 7,15 | 231,57 | Vente & Location séparés |
| **6. Fiche bien + 4 jointures ACID** | **PostgreSQL (`PK + JOIN`)** | 100 | **0,82** | **1,80** | 0,50 | 2,53 | 1 |

#### Lecture honnête des résultats
- **Où PostgreSQL/PostGIS excelle** : lecture d'une fiche par clé primaire avec 4 jointures (**0,82 ms**), vérification spatiale simple `ST_Contains` avec `LIMIT 20` (**1,31 ms** grâce à l'index GiST dès que l'on ne demande ni comptage global ni facettes), et `GROUP BY` sur colonnes indexées en B-tree (**9,46 ms**).
- **Où Elasticsearch est irremplaçable** : recherche plein texte française (`7x` plus rapide sans faute, et **seul moteur capable de renvoyer les 276 annonces sur `'vila piscne anfa'`**), recherche par rayon avec tri par distance sur `geography` (**11,6x** plus rapide : 13,83 ms vs 160,11 ms), analytique globale prix/m² (**3,8x** plus rapide : 11,13 ms vs 42,95 ms), et combinaison simultanée texte + géo + tri + comptage exact + 4 facettes en **~18 ms**.

### Débit de synchronisation mesuré (`PG -> ES _bulk`)
Mesuré sur **5 lots de 1 000 biens réels** (`5 000` documents réindexés de manière idempotente) :
- Extraction SQL jointe (`properties + agencies + agents + users`, 1 000 lignes) : **40,56 ms**
- Appel Elasticsearch `_bulk` (1 000 docs) : médiane **1 018,37 ms**, p95 **1 531,95 ms**
- **Débit réel mesuré** : **903,0 documents/seconde**

---

## 6. Cohérence, gestion des pannes, sécurité & tests

1. **Outbox transactionnelle & Idempotence** : toute écriture sur `properties` insère dans `outbox_events` dans la même transaction SQL ; le worker lit par `SELECT ... FOR UPDATE SKIP LOCKED` et écrit avec `_id = property.id`.
2. **Tolérance aux pannes (`scripts/test_es_outage.py`)** : backoff exponentiel (`1 s`, `2 s`, `4 s`), bascule en `sync_dead_letters` (`DLQ`) après 3 échecs, et rejeu manuel depuis `/supervision`.
3. **Contrôle de cohérence (`scripts/check_consistency.py`)** : vérification des 30 000 UUID entre PostgreSQL et Elasticsearch avec **`0` manquant** et **`0` orphelin**.
4. **Sécurité & robustesse API** ([backend/app/middleware.py](../backend/app/middleware.py), [backend/app/main.py](../backend/app/main.py), [frontend/nginx.conf](../frontend/nginx.conf)) :
   - Authentification JWT (`HS256`) + `bcrypt`, RBAC strict sur 4 rôles (`visiteur`, `client`, `agent`, `admin`).
   - Limitation de débit glissante (`RateLimitMiddleware`, HTTP `429` + `Retry-After`) : `40 req/min` sur `/api/auth/login` et `/api/auth/register`, `300 req/min` sur le reste de `/api/`.
   - En-têtes défensifs sur API et Nginx : `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `Cache-Control: no-store`.
   - Gestionnaires globaux d'erreurs structurés JSON (`422`, `409`, `500`) sans fuite de traces SQL/internes.
5. **Tests automatisés & CI** :
   - Suite complète `pytest tests/test_unit.py tests/test_integration.py -v` : **10 tests** (5 unitaires : bcrypt, DSL texte/filtres/géo, rate limiter 429, headers sécurité + handler 422 ; 5 intégration : santé/30k biens, recherche floue/géo/facettes/prix-m², visite anti-chevauchement GiST + Percolator/Mailpit, déduplication Percolator match vs non-match, RBAC 401/403 + workflows Agent/Admin).
   - Pipeline GitHub Actions [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) : compilation Python, tests unitaires `pytest`, vérification TypeScript (`tsc --noEmit`) et build Vite production.

---

## 7. Limites et pistes d'amélioration

- **Latence d'indexation asynchrone** : le polling du worker (`1,5 s`) induit un léger délai entre la validation SQL et la visibilité dans Elasticsearch ; un connecteur CDC (Debezium + Kafka) réduirait ce délai sous 100 ms à très grande échelle.
- **Limitation de débit en mémoire locale** : le `SlidingWindowRateLimiter` utilise un stockage en mémoire adapté à une instance API unique ; un déploiement multi-réplicas nécessiterait Redis.
- **Avertissement `geo_polygon` dans ES 8.11** : Elasticsearch 8 suggère `geo_shape` pour supporter des polygones GeoJSON complexes avec trous.
- **Topologie mono-nœud Elasticsearch** : configurée à 1 Go JVM sans réplicas pour le développement local ; en production, un cluster multi-nœuds assure la haute disponibilité.

---

## 8. Répartition du travail tirée de l'historique Git

Projet réalisé en **binôme sur poste partagé (pair-programming)** : chaque commit de l'historique `git log` est signé par **MAminezzz** (`amineazaouaghe04@gmail.com`) avec co-auteur officiel **MouadWork** (`Co-authored-by: MouadWork <169256666+MouadWork@users.noreply.github.com>`).

| Phase (d'après `git log`) | Commits clés | Contribution principale |
|---|---|---|
| Initialisation & Infrastructure Docker | `ce32692`, `c44ad46` | Cahier des charges `AGENTS.md`, `.gitignore`, `.env.example`, stack 7 conteneurs Docker Compose (`5434` PG/PostGIS, ES, Kibana, Mailpit, API, Worker, Frontend) |
| Modélisation SQL/PostGIS & Seed 30k | `9f1f4c1`, `dcbd91c`, `854906d`..`b236e2f` | Schéma relationnel + Alembic, contraintes GiST anti-chevauchement, `docs/modele.md` + Mocodo, seed reproductible 30 000 biens marocains, worker Outbox/DLQ |
| API FastAPI, Recherche, Percolator & RBAC | `41162b1`, `f890da5`, sécurisation & benchmarks | Endpoints recherche/facettes/analytique, Percolator + Mailpit sans doublon, CRUD Agent/Admin/Client, tests unitaires/intégration, middleware sécurité & rate limiting, benchmark 100x PG vs ES |
| Interface React/Leaflet & Observabilité | `2bef637`, `4a00aac`, `711e740`, `e3c5449`, `88bd1a1`, `d34933c` | Design commercial ivoire/bleu nuit/doré, carte Leaflet avec clustering, rayon et dessin de polygone, espaces client/agent/admin, pages Architecture, Supervision et Dashboard |
| Documentation, CI & Validation finale | `8f6a04f`, documentation v1.0 | Tests CI GitHub Actions, `demarrer.bat`, `README.md` avec captures, `docs/rapport.md`, `docs/soutenance.md`, test sur clone vierge et tag `v1.0` |
