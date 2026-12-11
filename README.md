# Pharmaverzum

Gyógyszertárak és gyógyszerészek piactere: helyettesítés, állás, patika-adásvétel, apróhirdetés.

| Rész | Hol | Mi |
|---|---|---|
| Frontend | [frontend/](frontend/) | Next.js 16, csak renderel (SSR), az `/api/*` hívásokat a C# API-hoz továbbítja ([ADR-0004](docs/adr/0004-nextjs-render-layer-csharp-backend.md)) |
| Backend | [backend/](backend/) | .NET 10 minimal API, Dapper + Npgsql, sütis munkamenet |
| Adatbázis | [db/](db/) | PostgreSQL, kézzel írt SQL migrációk (dbmate), demóadat |
| Fogalmak | [GLOSSARY.md](GLOSSARY.md), [docs/data-model.md](docs/data-model.md) | szótár, adatmodell |

## Fejlesztés Docker nélkül

Három terminál:

```sh
# 1. Postgres (PGlite, memóriában) migrációkkal és demóadattal
cd tools/devdb && npm install && cd ../..
node tools/devdb/server.mjs --seed --port 54329

# 2. C# API
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54329/postgres \
  dotnet run --project backend/src/Pharmaverzum.Api --urls http://127.0.0.1:5080

# 3. Next.js (API_INTERNAL_URL alapértelmezése: http://127.0.0.1:5080)
cd frontend && npm install && npm run dev
```

Megnyitás: http://localhost:3000. A PGlite-adatbázis újraindításkor visszaáll a demóállapotra.

Tesztek: `dotnet test backend` (saját devdb-t indít, vagy `TEST_DATABASE_URL`-t használ).

## Fejlesztés Dockerrel

```sh
docker compose --profile demo up --build
```

## Demó belépés

Jelszó nincs ([ADR-0002](docs/adr/0002-temporary-username-login.md)): a fejléc gombja dönti el a belépési módot, és csak felhasználónevet kér.

- Gyógyszertár: `szentanna`, `kigyo`, `aranyeso`, …
- Gyógyszerész: `kovacs.eszter`, `szabo.peter`, `farkas.lilla` (privát profil), …

A teljes lista a [db/seed/demo.sql](db/seed/demo.sql) fájlban van.

## Railway

| Szolgáltatás | Build | Változók |
|---|---|---|
| api | `backend/Dockerfile`, kontextus: repó gyökér; pre-deploy: `dbmate up` | `DATABASE_URL` (Railway Postgres, `?sslmode=require`) |
| web | `frontend/Dockerfile`, kontextus: `frontend` | `API_INTERNAL_URL=http://api.railway.internal:<port>`, `PUBLIC_SITE_URL=https://…` |

Csak a `web` kap nyilvános domaint; az API a belső hálózaton érhető el. A demóadat betöltése egyszeri: `psql "$DATABASE_URL" -f db/seed/demo.sql`.
