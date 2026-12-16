@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"

echo =======================================================
echo   AtlasImmo - Demarrage complet (PG+PostGIS + ES + UI)
echo =======================================================

where docker >nul 2>&1
if errorlevel 1 (
    echo [ERREUR] Docker n'est pas installe ou pas dans le PATH.
    pause
    exit /b 1
)

docker info >nul 2>&1
if errorlevel 1 (
    echo [INFO] Demarrage de Docker Desktop...
    start "" "C:\Program Files\Docker\Docker\Docker Desktop.exe"
    echo Attente du moteur Docker...
    :wait_docker
    timeout /t 4 /nobreak >nul
    docker info >nul 2>&1
    if errorlevel 1 goto wait_docker
)

if not exist .env (
    if exist .env.example (
        echo [INFO] Creation de .env depuis .env.example...
        copy /Y .env.example .env >nul
    )
)

echo [1/4] Lancement des conteneurs Docker Compose...
docker compose up -d --build
if errorlevel 1 (
    echo [ERREUR] Echec de docker compose up.
    pause
    exit /b 1
)

echo [2/4] Attente de la disponibilite de l'API (http://localhost:8000/api/health)...
:wait_api
timeout /t 3 /nobreak >nul
powershell -Command "try { $r = Invoke-WebRequest -UseBasicParsing http://localhost:8000/api/health -TimeoutSec 2; if ($r.StatusCode -eq 200) { exit 0 } else { exit 1 } } catch { exit 1 }" >nul 2>&1
if errorlevel 1 goto wait_api

echo [3/4] Verification / generation des 30 000 biens marocains...
docker compose exec -T api python -m scripts.seed_data

echo [4/4] Ouverture du portail AtlasImmo dans le navigateur...
start "" "http://localhost:5173"

echo.
echo Portail pret :
echo   - Site web :  http://localhost:5173
echo   - API Docs :  http://localhost:8000/docs
echo   - Kibana :    http://localhost:5601
echo   - Mailpit :   http://localhost:8025
echo   - Postgres :  localhost:5434 (voir .env)
echo.
pause
