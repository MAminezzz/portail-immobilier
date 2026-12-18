# Modèle de données — AtlasImmo (Sujet 18 : Annonces immobilières)

## 1. Répartition des rôles : PostgreSQL + PostGIS vs Elasticsearch

| Critère | PostgreSQL + PostGIS (SQL) | Elasticsearch (NoSQL) |
|---|---|---|
| **Rôle principal** | Source de vérité transactionnelle (ACID) | Moteur de recherche, géofiltrage, agrégations et alertes |
| **Données hébergées** | `agencies`, `users`, `agents`, `owners`, `neighborhoods`, `properties`, `visits`, `transactions`, `favorites`, `saved_searches`, `alerts`, `outbox_events`, `sync_dead_letters` | Index `properties` (documents dénormalisés partageant le **même UUID** `_id`) et index `saved_searches_percolator` (requêtes enregistrées) |
| **Garanties** | Clés étrangères, `CHECK`, `UNIQUE`, exclusion temporelle GiST (`visits`), index partiel unique (`transactions`), `ST_Contains` PostGIS | Analyseur linguistique français (`french` + `asciifolding`), fuzziness, scoring BM25, `geo_distance`, `geo_polygon`, facettes dynamiques, Percolator |
| **Pourquoi une seule base ne suffit pas** | Sans ES : pas de recherche full-text tolérante aux fautes avec scoring BM25 rapide, ni de facettes combinées sub-100ms sur 30 000+ biens, ni de percolator inversé temps réel | Sans PG : pas de transactions ACID multi-tables, pas d'intégrité référentielle, impossible d'empêcher atomiquement le double créneau de visite ou la double vente |

---

## 2. Modèle Conceptuel de Données (MCD)

```mermaid
erDiagram
    AGENCIES ||--o{ AGENTS : emploie
    AGENCIES ||--o{ PROPERTIES : gere
    USERS ||--o| AGENTS : "est profil agent"
    AGENTS ||--o{ PROPERTIES : suit
    OWNERS ||--o{ PROPERTIES : possede
    NEIGHBORHOODS ||--o{ PROPERTIES : localise
    PROPERTIES ||--o{ VISITS : recoit
    AGENTS ||--o{ VISITS : anime
    USERS ||--o{ VISITS : demande
    PROPERTIES ||--o{ TRANSACTIONS : fait_l_objet
    AGENTS ||--o{ TRANSACTIONS : conclut
    USERS ||--o{ TRANSACTIONS : achete_ou_loue
    USERS ||--o{ FAVORITES : sauvegarde
    PROPERTIES ||--o{ FAVORITES : est_favori
    USERS ||--o{ SAVED_SEARCHES : cree
    SAVED_SEARCHES ||--o{ ALERTS : declenche
    USERS ||--o{ ALERTS : recoit
    PROPERTIES ||--o{ ALERTS : concerne
    PROPERTIES ||--o{ OUTBOX_EVENTS : emet
    OUTBOX_EVENTS ||--o| SYNC_DEAD_LETTERS : "echec apres N retries"
```

---

## 3. Modèle Logique de Données (MLD) & Correspondance MCD (12 entités) ↔ PostgreSQL (15 tables)

### Pourquoi pgAdmin affiche 15 tables pour 12 entités dans le MCD Mocodo ?
- **12 tables métier** issues directement des 12 entités du MCD ([`docs/mcd_mocodo.txt`](mcd_mocodo.txt)).
- **+ 1 table d'association N–N (`favorites`)** : dans la méthode Merise, l'association `FAVORIS (0N UTILISATEUR, 0N BIEN)` devient obligatoirement une table de jointure au passage MCD → MLD.
- **+ 2 tables techniques créées automatiquement par les outils** (absentes du MCD conceptuel car elles ne représentent pas des données métier) : `alembic_version` (suivi des migrations Alembic) et `spatial_ref_sys` (catalogue des projections GPS créé par l'extension PostGIS).

| Entité / Association MCD (Français) | Table PostgreSQL (Anglais) | Origine |
|---|---|---|
| `AGENCE` | `agencies` | Entité MCD (1/12) |
| `AGENT` | `agents` | Entité MCD (2/12) |
| `UTILISATEUR` | `users` | Entité MCD (3/12) |
| `PROPRIETAIRE` | `owners` | Entité MCD (4/12) |
| `QUARTIER` | `neighborhoods` | Entité MCD (5/12) |
| `BIEN` | `properties` | Entité MCD (6/12) |
| `VISITE` | `visits` | Entité MCD (7/12) |
| `TRANSACTION` | `transactions` | Entité MCD (8/12) |
| `RECHERCHE_SAUVEGARDEE` | `saved_searches` | Entité MCD (9/12) |
| `ALERTE` | `alerts` | Entité MCD (10/12) |
| `OUTBOX_EVENT` | `outbox_events` | Entité MCD (11/12) |
| `SYNC_DEAD_LETTER` | `sync_dead_letters` | Entité MCD (12/12) |
| `FAVORIS` *(association `0N — 0N`)* | `favorites` | Association MCD (13/15) |
| — | `alembic_version` | Technique Alembic (14/15) |
| — | `spatial_ref_sys` | Technique PostGIS (15/15) |

### Détail des colonnes du MLD

- **agencies** (`id` UUID PK, `name`, `city`, `address`, `phone`, `email` UNIQUE, `created_at`)
- **users** (`id` UUID PK, `email` UNIQUE, `password_hash`, `full_name`, `phone`, `role` IN `('client','agent','admin')`, `is_active`, `created_at`)
- **agents** (`id` UUID PK, `user_id` FK -> `users.id` UNIQUE, `agency_id` FK -> `agencies.id`, `license_number` UNIQUE, `specialty`, `created_at`)
- **owners** (`id` UUID PK, `full_name`, `email`, `phone`, `owner_type` IN `('particulier','promoteur','entreprise')`, `city`, `created_at`)
- **neighborhoods** (`id` UUID PK, `city`, `name`, `boundary` `Geometry(POLYGON, 4326)`, `center_lat`, `center_lon`, UNIQUE(`city`, `name`))
- **properties** (`id` UUID PK, `reference_code` UNIQUE, `title`, `description`, `transaction_type` IN `('vente','location')`, `property_type` IN `('appartement','villa','riad','duplex','studio','terrain','bureau')`, `status` IN `('disponible','reserve','vendu','loue','archive')`, `price_mad` > 0, `surface_m2` > 0, `price_per_m2` STORED `ROUND(price_mad/surface_m2, 2)`, `rooms`, `bedrooms`, `bathrooms`, `floor`, `has_elevator`, `has_parking`, `has_garden`, `has_pool`, `city`, `neighborhood_id` FK -> `neighborhoods.id`, `neighborhood`, `address`, `latitude`, `longitude`, `location` `Geometry(POINT, 4326)`, `images` JSONB, `agency_id` FK, `agent_id` FK, `owner_id` FK, `published_at`, `created_at`, `updated_at`)
- **visits** (`id` UUID PK, `property_id` FK, `agent_id` FK, `client_id` FK, `scheduled_start`, `scheduled_end`, `status` IN `('planifiee','confirmee','annulee','terminee')`, `notes`, `created_at`)
  - **Contrainte d'exclusion GiST** `ex_visits_no_property_overlap` : interdit tout chevauchement de `tstzrange(scheduled_start, scheduled_end, '[)')` pour un même `property_id` lorsque `status IN ('planifiee','confirmee')`.
  - **Contrainte d'exclusion GiST** `ex_visits_no_agent_overlap` : interdit tout chevauchement de créneau pour un même `agent_id` lorsque `status IN ('planifiee','confirmee')`.
- **transactions** (`id` UUID PK, `property_id` FK, `agent_id` FK, `client_id` FK, `transaction_type`, `amount_mad` > 0, `commission_mad` >= 0, `status` IN `('en_cours','finalisee','annulee')`, `signed_at`, `notes`, `created_at`)
  - **Index unique partiel** `uq_transactions_finalized_property` sur `(property_id)` `WHERE status = 'finalisee'` : garantit qu'un bien ne peut être vendu ou loué définitivement qu'une seule fois.
- **favorites** (`id` UUID PK, `user_id` FK, `property_id` FK, `created_at`, UNIQUE(`user_id`, `property_id`))
- **saved_searches** (`id` UUID PK, `user_id` FK, `name`, `criteria` JSONB, `is_active`, `email_alerts`, `created_at`)
- **alerts** (`id` UUID PK, `saved_search_id` FK, `user_id` FK, `property_id` FK, `channel_in_app`, `channel_email`, `is_read`, `email_sent_at`, `created_at`, UNIQUE(`saved_search_id`, `property_id`))
- **outbox_events** (`id` BIGSERIAL PK, `aggregate_type`, `aggregate_id` UUID, `event_type` IN `('UPSERT','DELETE')`, `payload` JSONB, `status` IN `('pending','processing','processed','failed')`, `retry_count`, `next_retry_at`, `last_error`, `created_at`, `processed_at`)
- **sync_dead_letters** (`id` BIGSERIAL PK, `outbox_event_id`, `aggregate_type`, `aggregate_id` UUID, `event_type`, `payload` JSONB, `error_message`, `retry_count`, `resolved`, `resolved_at`, `created_at`)

---

## 4. Mapping Elasticsearch & Percolator

### Index `properties`
- Identifiant du document : `_id = str(property.id)` (UUID partagé avec PostgreSQL, garantissant l'idempotence des réindexations et mises à jour `bulk`).
- Analyseur personnalisé `french_immo` : `standard` + `lowercase` + `asciifolding` + `french_elision` + `french_stop` + `french_stemmer` pour supporter les fautes d'accents (`residence`, `résidence`), pluriels et radicaux français, complété par `fuzziness: "AUTO"`.
- Champ géospatial `location` de type `geo_point` (`{"lat": ..., "lon": ...}`) pour `geo_distance` et `geo_polygon`.
- Champs numériques/mots-clés pour facettes et agrégations : `city`, `neighborhood`, `transaction_type`, `property_type`, `status`, `price_mad`, `surface_m2`, `price_per_m2`, `rooms`, `bedrooms`, `has_pool`, `has_parking`, `has_garden`, `has_elevator`.

### Index `saved_searches_percolator`
- Identifiant du document : `_id = str(saved_search.id)`.
- Champ `query` de type `percolator` contenant la requête Elasticsearch DSL correspondant aux critères sauvegardés.
- Lors de chaque indexation de bien disponible dans Elasticsearch, le worker exécute une requête `percolate` avec le document du bien pour identifier instantanément toutes les recherches sauvegardées correspondantes, puis insère les alertes en base avec `ON CONFLICT (saved_search_id, property_id) DO NOTHING`.

---

## 5. Flux de synchronisation transactionnelle (Outbox Pattern)

```mermaid
sequenceDiagram
    participant C as Client / Agent
    participant API as FastAPI
    participant PG as PostgreSQL + PostGIS
    participant W as Worker Outbox
    participant ES as Elasticsearch
    participant MP as Mailpit SMTP

    C->>API: POST/PUT/DELETE bien
    API->>PG: BEGIN TRANSACTION
    API->>PG: INSERT/UPDATE properties
    API->>PG: INSERT outbox_events (status='pending')
    API->>PG: COMMIT
    API-->>C: 201 / 200 (source PG)

    loop Polling par batch (250)
        W->>PG: SELECT ... FOR UPDATE SKIP LOCKED
        W->>ES: _bulk (idempotent _id = property.id)
        alt Succes ES
            W->>ES: _search percolator (saved_searches_percolator)
            ES-->>W: Liste saved_search_id correspondants
            W->>PG: INSERT alerts ON CONFLICT DO NOTHING
            W->>MP: Envoi e-mail alerte (si active)
            W->>PG: UPDATE outbox_events SET status='processed'
        else Panne ES
            W->>PG: retry_count++ & backoff exponentiel
            Note over W,PG: Apres max_retries -> sync_dead_letters + status='failed'
        end
    end
```
