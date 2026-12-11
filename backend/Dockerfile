# Build kontextus: a repó gyökere (a db/migrations miatt).
#   docker build -f backend/Dockerfile .
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY backend/src/Pharmaverzum.Api/Pharmaverzum.Api.csproj backend/src/Pharmaverzum.Api/
RUN dotnet restore backend/src/Pharmaverzum.Api/Pharmaverzum.Api.csproj
COPY backend/src/ backend/src/
RUN dotnet publish backend/src/Pharmaverzum.Api/Pharmaverzum.Api.csproj -c Release -o /app --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends postgresql-client && rm -rf /var/lib/apt/lists/*
# dbmate a migrációkhoz (Railway pre-deploy parancs: dbmate up)
ADD --chmod=755 https://github.com/amacneil/dbmate/releases/download/v2.39.0/dbmate-linux-amd64 /usr/local/bin/dbmate
COPY db/migrations /app/db/migrations
COPY db/seed /app/db/seed
COPY --from=build /app .
COPY --chmod=755 backend/entrypoint.sh /app/entrypoint.sh
ENV DBMATE_MIGRATIONS_DIR=/app/db/migrations \
    DBMATE_NO_DUMP_SCHEMA=true
# A Railway a PORT változóban adja meg a portot.
CMD ["/app/entrypoint.sh"]
