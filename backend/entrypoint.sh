#!/bin/sh
# Indítás: migrációk (dbmate up), opcionális egyszeri demóadat (SEED_DEMO=true), majd az API.
set -e
dbmate up
if [ "$SEED_DEMO" = "true" ]; then
  if [ "$(psql "$DATABASE_URL" -tAc 'SELECT count(*) FROM party')" = "0" ]; then
    echo "Demóadat betöltése..."
    psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f /app/db/seed/demo.sql
  else
    echo "Az adatbázis nem üres, a demóadat betöltése kimarad."
  fi
fi
ASPNETCORE_URLS=http://+:${PORT:-8080} exec dotnet Pharmaverzum.Api.dll
