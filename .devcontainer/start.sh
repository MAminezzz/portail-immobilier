#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

if [ ! -f .env ]; then
  echo "[AtlasImmo] Generation de .env local..."
  cp .env.example .env
  RAND_PG=$(openssl rand -hex 12)
  RAND_JWT=$(openssl rand -hex 24)
  sed -i "s/CHANGE_ME_RANDOM_PASSWORD/${RAND_PG}/g" .env
  sed -i "s/CHANGE_ME_RANDOM_JWT_SECRET/${RAND_JWT}/g" .env
fi

echo "[AtlasImmo] Demarrage des 7 conteneurs Docker Compose..."
docker compose up -d --build

echo "[AtlasImmo] Attente de l'API (http://localhost:8000/api/health)..."
until curl -sf http://localhost:8000/api/health | grep -q '"postgres":true'; do
  sleep 3
done

echo "[AtlasImmo] Verification / peuplement des 30 000 biens marocains..."
docker compose exec -T api python -m scripts.seed_data

echo "======================================================="
echo "  AtlasImmo pret dans GitHub Codespaces !"
echo "  Ouvrez l'onglet Ports -> AtlasImmo Portail Web (5173)"
echo "======================================================="
