# Rapport Technique — AtlasImmo (Sujet 18 : Annonces immobilières)

**Binôme** : `MAminezzz` & `MouadWork`  
**Stack** : PostgreSQL 16 + PostGIS 3.4 · Elasticsearch 8.11.0 + Kibana 8.11.0 · Python 3.12 + FastAPI · React + TypeScript + Tailwind CSS + Leaflet · Mailpit · Docker Compose

---

## 1. Objectif et justification de l'architecture hybride

Le portail **AtlasImmo** gère des annonces immobilières au Maroc (vente et location) avec organisation des visites, suivi des transactions, recherche multicritère/géographique sur **30 000 biens** et alertes temps réel.

### Pourquoi une seule base de données ne suffit pas ?
- **Limites de PostgreSQL seul** :
  - Pas de moteur natif de tolérance aux fautes linguistiques françaises avec scoring BM25 multi-champs (`title^3`, `neighborhood.text^2`, `city.text^2`, `description`, `address`) et synonymes immobiliers.
  - Calcul de facettes dynamiques multi-critères (`cities`, `neighborhoods`, `property_types`, `price_ranges`) combiné à du full-text et du géofiltrage moins adapté à la montée en charge sans dégrader les requêtes transactionnelles.
  - Absence de moteur inversé (*Percolator*) permettant d'évaluer instantanément chaque nouvelle annonce contre des centaines/milliers de recherches sauvegardées.
- **Limites d'Elasticsearch seul** :
  - Cohérence éventuelle (*near real-time*), absence de transactions ACID multi-tables et de clés étrangères (`agencies`, `agents`, `owners`, `users`).
  - Impossible de garantir atomiquement qu'un créneau de visite n'est pas réservé deux fois en concurrence ou qu'un bien n'est vendu/loué définitivement qu'une seule fois.

### Répartition stricte des rôles
| Composant | Rôle | Données / Index |
|---|---|---|
| **PostgreSQL + PostGIS** (port `5434`) | Source de vérité transactionnelle (ACID) | `agencies`, `users`, `agents`, `owners`, `neighborhoods`, `properties`, `visits`, `transactions`, `favorites`, `saved_searches`, `alerts`, `outbox_events`, `sync_dead_letters` |
| **Elasticsearch** (port `9200`) | Recherche, facettes, analytique & alertes inversées | Index `properties` (`_id = property.id`) et index `saved_searches_percolator` (`_id = saved_search.id`) |

---

## 2. Modèle de données et contraintes d'intégrité

Les schémas complets (MCD, MLD et diagramme de séquence Outbox) sont détaillés dans [docs/modele.md](modele.md).

Contraintes critiques implémentées dans la migration Alembic `0001_initial_schema.py` :
1. **Identifiants communs** : chaque bien possède un `UUID` unique généré côté PostgreSQL et utilisé comme `_id` dans Elasticsearch (`_id = str(property.id)`).
2. **Zéro visite en double** : grâce à l'extension `btree_gist`, deux contraintes `EXCLUDE USING gist` sur `visits` empêchent tout chevauchement de `tstzrange(scheduled_start, scheduled_end, '[)')` pour un même bien (`ex_visits_no_property_overlap`) ou un même agent (`ex_visits_no_agent_overlap`) tant que `status IN ('planifiee', 'confirmee')`.
3. **Unicité de transaction finalisée** : index unique partiel `uq_transactions_finalized_property` sur `(property_id) WHERE status = 'finalisee'`.
4. **Cohérence géographique PostGIS** : colonne `location Geometry(POINT, 4326)` dans `properties` et `boundary Geometry(POLYGON, 4326)` dans `neighborhoods`, vérifiées par `ST_Contains(boundary, location)`.
5. **Alertes sans doublon** : contrainte `UNIQUE (saved_search_id, property_id)` sur `alerts` couplée à `INSERT ... ON CONFLICT DO NOTHING`.

---

## 3. Jeu de données reproductible (30 000 biens marocains)

Le script [backend/scripts/seed_data.py](../backend/scripts/seed_data.py) utilise une graine fixe (`SEED = 20260418`) pour générer :
- **6 agences**, **8 agents**, **60 propriétaires**, **14 comptes clients/admin**.
- **31 quartiers réels** dotés de polygones géographiques PostGIS répartis sur **8 villes marocaines** : Casablanca (Anfa, Maârif, Gauthier, Aïn Diab, Sidi Maârouf, Hay Hassani), Rabat (Agdal, Hay Riad, Souissi, Hassan), Marrakech (Guéliz, Hivernage, Palmeraie, Médina, Targa), Tanger (Malabata, Centre Ville, Iberia, Mesnana), Agadir (Founty, Talborjt, Hay Mohammadi, Sonaba), Fès (Ville Nouvelle, Route d'Immouzzer, Fès El Bali, Narjiss), Meknès (Hamria, Marjane) et Tétouan (Martil, Wilaya).
- **30 000 biens géolocalisés** avec grille tarifaire cohérente en **MAD** (séparant vente et location), dont **0 point hors polygone** vérifié par PostGIS (`ST_Contains`).
- Temps d'insertion PostgreSQL + indexation Elasticsearch mesuré : **121,36 s** (batches de 2 000).

---

## 4. Exemples de requêtes SQL & DSL Elasticsearch

### Requête SQL (PostgreSQL + PostGIS) — Vérification spatiale à l'insertion d'un bien
```sql
SELECT ST_Contains(boundary, ST_SetSRID(ST_MakePoint(:lon, :lat), 4326))
FROM neighborhoods
WHERE id = :nid;
```

### Requête SQL — Réservation de visite protégée par exclusion GiST
```sql
INSERT INTO visits (id, property_id, agent_id, client_id, scheduled_start, scheduled_end, status)
VALUES (:id, :property_id, :agent_id, :client_id, :start, :end, 'planifiee');
-- En cas de chevauchement sur le bien ou l'agent -> SQLSTATE 23P01 -> HTTP 409 Conflict
```

### Requête Elasticsearch DSL — Recherche texte floue + filtres + rayon + facettes
```json
{
  "query": {
    "bool": {
      "must": [
        {
          "bool": {
            "must": [
              { "multi_match": { "query": "vila", "fields": ["title^3", "neighborhood.text^2", "city.text^2", "description", "address"], "fuzziness": "AUTO", "prefix_length": 1 } },
              { "multi_match": { "query": "piscne", "fields": ["title^3", "neighborhood.text^2", "city.text^2", "description", "address"], "fuzziness": "AUTO", "prefix_length": 1 } },
              { "multi_match": { "query": "anfa", "fields": ["title^3", "neighborhood.text^2", "city.text^2", "description", "address"], "fuzziness": "AUTO", "prefix_length": 1 } }
            ]
          }
        }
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

### Requête Elasticsearch DSL — Analytique prix moyen au m² (Vente vs Location séparés)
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

## 5. Mesures réelles de performance (30 000 biens)

Mesures collectées sur la stack Docker Compose locale via `python -m scripts.benchmark` (30 itérations par scénario après warm-up, 15 itérations pour le scan PostGIS multi-polygones) :

| Scénario | Moteur | Itérations | Médiane (ms) | p95 (ms) | Min (ms) | Max (ms) | Résultats |
|---|---|---:|---:|---:|---:|---:|---:|
| Recherche plein texte floue (`'vila piscne anfa'`) | Elasticsearch | 30 | **21,19** | **34,50** | 14,99 | 42,99 | 276 |
| Filtres combinés + Facettes (`Casablanca, vente, 500k–2,5M`) | Elasticsearch | 30 | **19,23** | **30,60** | 9,18 | 32,93 | 1 725 |
| Géospatial Rayon (`geo_distance` 5 km autour de Maârif) | Elasticsearch | 30 | **12,01** | **17,75** | 8,79 | 20,79 | 5 238 |
| Géospatial Polygone (`geo_polygon` Anfa–Maârif) | Elasticsearch | 30 | **22,44** | **67,56** | 14,16 | 354,27 | 2 694 |
| Analytique Prix/m² (Vente & Location séparés) | Elasticsearch | 30 | **10,11** | **14,30** | 7,34 | 15,00 | — |
| Fiche bien + jointures (`agencies`, `agents`, `owners`) | PostgreSQL | 30 | **1,67** | **3,14** | 0,99 | 4,59 | 1 |
| Vérification spatiale `ST_Contains` sur Rabat | PostGIS | 15 | **74,16** | **86,63** | 46,03 | 86,95 | — |

---

## 6. Synchronisation, gestion des pannes & contrôle de cohérence

1. **Outbox transactionnelle** : toute création/modification/suppression sur `properties` insère une ligne dans `outbox_events` au sein de la même transaction SQL.
2. **Idempotence** : les appels `_bulk` utilisent `_id = str(property.id)`. Une double exécution ou réindexation complète produit exactement le même état dans Elasticsearch.
3. **Résilience aux pannes (testée réellement via `scripts/test_es_outage.py`)** :
   - En cas d'indisponibilité d'Elasticsearch (`ConnectionError`), le worker applique un backoff exponentiel (`1 s`, `2 s`, `4 s`) jusqu'à `WORKER_MAX_RETRIES = 3`.
   - Après 3 échecs, l'événement passe en `failed` et est copié dans `sync_dead_letters` (`DLQ`).
   - Une fois Elasticsearch rétabli, le rejeu depuis `/supervision` (`POST /api/supervision/dead-letters/{id}/replay`) réinjecte l'événement et termine la synchronisation sans perte de données.
4. **Contrôle de cohérence PG ↔ ES** (`scripts/check_consistency.py`) : comparaison des 30 000 UUID entre PostgreSQL et Elasticsearch exécutée en **843,67 ms** avec **`missing_in_es_count = 0`** et **`extra_in_es_count = 0`**.

---

## 7. Tests automatisés

Exécution complète de `pytest tests/test_unit.py tests/test_integration.py -v` : **6 tests réussis en 16,38 s** :
- Hachage/vérification `bcrypt` des mots de passe.
- Construction DSL plein texte multi-mots avec `fuzziness: "AUTO"`, filtres, `geo_distance` et `geo_polygon`.
- Cohérence des 30 000 biens PG ↔ ES et `0` point hors polygone PostGIS (`ST_Contains`).
- Recherche floue `'vila piscne anfa'`, rayon, polygone et séparation vente/location des prix au m².
- Rejet atomique (`409 Conflict`) d'une visite chevauchante via contrainte GiST PostgreSQL.
- Déclenchement d'alerte Percolator lors de la publication d'un bien + réception de l'e-mail dans Mailpit.

---

## 8. Limites et pistes d'amélioration

- **Cohérence éventuelle entre écriture et recherche** : un délai de quelques centaines de millisecondes (intervalle de polling du worker : `1,5 s`) existe entre la validation SQL et la visibilité dans Elasticsearch. Un bus de messages (Kafka/RabbitMQ) ou Debezium CDC réduirait encore cette latence à très grande échelle.
- **Requête `geo_polygon` dépréciée dans ES 8.x** : Elasticsearch 8 émet un avertissement suggérant `geo_shape` (utilisable ultérieurement pour des polygones GeoJSON avec trous).
- **Mono-nœud Elasticsearch** : la configuration locale `single-node` (`number_of_replicas: 0`) convient au développement et à la soutenance ; en production, un cluster à 3 nœuds avec réplicas assurerait la haute disponibilité sans arrêt de service.
- **Données synthétiques** : les 30 000 annonces sont générées avec des grilles de prix réalistes par quartier marocain, mais utilisent des photos génériques Unsplash par type de bien.
