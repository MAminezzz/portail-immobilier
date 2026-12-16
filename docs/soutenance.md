# Guide de soutenance — AtlasImmo (Sujet 18 : Annonces immobilières)

Ce document résume l'architecture avec des explications simples et prépare aux questions fréquentes du jury.

---

## 1. Pitch en 60 secondes

« Nous avons conçu **AtlasImmo**, un portail immobilier marocain couvrant 8 villes et **30 000 biens géolocalisés**, bâti autour d'une architecture hybride **PostgreSQL + PostGIS (SQL)** et **Elasticsearch (NoSQL)** conteneurisée avec Docker Compose.

PostgreSQL garantit la cohérence transactionnelle (ACID) : agences, agents, propriétaires, biens, transactions financières et planning des visites sans double réservation. Elasticsearch assure la recherche rapide et pertinente en français (tolérance aux fautes, facettes multi-critères, recherche par rayon ou polygone sur carte, prix moyen au m² séparé vente/location, et alertes temps réel via Percolator). Les deux moteurs partagent les **mêmes UUID** et restent synchronisés grâce au **pattern Outbox** avec reprises exponentielles et file des échecs (*Dead-Letter Queue*). »

---

## 2. Questions probables du jury & réponses directes

### Q1 : Pourquoi une seule base de données ne suffit-elle pas ?
- **Si on n'avait que PostgreSQL** :
  - On perdrait la pertinence de recherche textuelle française (tolérance aux fautes d'orthographe avec `fuzziness`, stemming français, synonymes *villa/maison*, *piscine/bassin*, scoring BM25).
  - Les facettes combinées (compteurs par ville, quartier, type, tranches de prix sur 30 000+ annonces) et les requêtes inversées sur des milliers d'alertes (Percolator) seraient beaucoup plus lentes et chargeraient la base transactionnelle.
- **Si on n'avait qu'Elasticsearch** :
  - Pas de transactions ACID multi-tables ni de clés étrangères (`agencies`, `agents`, `owners`, `users`).
  - Impossible d'empêcher atomiquement deux clients de réserver le même créneau de visite en concurrence, ou de vendre deux fois le même bien.

### Q2 : Comment empêchez-vous les visites en double dans PostgreSQL ?
Nous utilisons l'extension `btree_gist` et **deux contraintes d'exclusion (`EXCLUDE USING gist`)** sur la table `visits` :
1. `ex_visits_no_property_overlap` : interdit tout chevauchement d'intervalle `tstzrange(scheduled_start, scheduled_end, '[)')` pour un même bien tant que la visite est active (`planifiee` ou `confirmee`).
2. `ex_visits_no_agent_overlap` : interdit tout chevauchement pour un même agent.
Même si deux requêtes arrivent exactement à la même milliseconde, PostgreSQL rejette la deuxième avec une erreur d'intégrité (`23P01` -> HTTP `409 Conflict`).

### Q3 : Comment garantissez-vous la cohérence entre PostgreSQL et Elasticsearch ?
1. **Identifiants communs** : le document Elasticsearch utilise `_id = str(property.id)` (le même UUID que la clé primaire PostgreSQL). Toute réindexation ou reprise est **idempotente**.
2. **Pattern Outbox** : chaque création, modification ou suppression de bien écrit dans `properties` ET dans `outbox_events` **dans la même transaction SQL**. Il n'y a jamais de « mise à jour perdue » entre l'écriture SQL et l'envoi vers ES.
3. **Worker asynchrone** : lit les événements par lots (`FOR UPDATE SKIP LOCKED`), exécute `_bulk` vers ES, puis interroge le Percolator.
4. **En cas de panne d'Elasticsearch** : le worker réessaie avec un backoff exponentiel (`1s`, `2s`, `4s`). Après 3 échecs, l'événement passe en `sync_dead_letters` (DLQ), consultable et **rejouable en un clic** depuis la page `/supervision`.
5. **Contrôle de cohérence** : un outil compare en direct les ensembles d'UUID entre PG et ES et peut relancer une réindexation complète `_bulk`.

### Q4 : Comment fonctionne l'alerte quand une nouvelle annonce correspond à une recherche sauvegardée ?
Nous utilisons l'**index Percolator** d'Elasticsearch (`saved_searches_percolator`), qui stocke des **requêtes** au lieu de documents :
- Quand un client sauvegarde une recherche, sa requête DSL (texte, ville, budget, polygone…) est indexée dans `saved_searches_percolator`.
- Quand un nouveau bien est indexé par le worker, ce dernier envoie le document du bien à l'API `_search` avec `percolate`. Elasticsearch renvoie en quelques millisecondes toutes les recherches correspondantes.
- L'insertion dans la table `alerts` utilise `ON CONFLICT (saved_search_id, property_id) DO NOTHING` : **zéro doublon** possible, même en cas de rejeu Outbox ! Une notification in-app et un e-mail (capturé par Mailpit) sont ensuite générés.

### Q5 : Comment avez-vous garanti que les 30 000 biens générés sont réalistes et bien placés ?
- Chaque quartier marocain (Anfa, Maârif, Agdal, Hay Riad, Guéliz, Hivernage, Malabata, Founty, etc.) possède un **polygone géographique réel** stocké en `Geometry(POLYGON, 4326)` dans PostGIS.
- Le script de génération (`seed_data.py`, graine fixe `20260418`) tire les coordonnées strictement à l'intérieur du polygone du quartier (`ST_Contains`) et applique des grilles de prix au m² en MAD réalistes par quartier, en séparant vente et location.

### Q6 : Pourquoi les prix au m² séparent-ils vente et location ?
Mélanger un prix de vente (ex. `20 000 MAD/m²`) et un loyer mensuel (ex. `130 MAD/m²/mois`) dans une même moyenne n'aurait aucun sens statistique. Les agrégations Elasticsearch du tableau de bord (`/dashboard`) et des facettes séparent systématiquement `transaction_type = "vente"` et `transaction_type = "location"`.
