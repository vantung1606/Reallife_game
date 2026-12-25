#!/bin/bash
# Starts REALM on a Linux hosting service: brings the database up to date, then runs the server. Built by railpack.json.
set -euo pipefail
cd "$(dirname "$0")"
if [ -z "${DATABASE_URL:-}" ] && [ -z "${Realm__Database:-}" ]; then
  echo "DATABASE_URL is missing. On Railway: open this service, Variables, add DATABASE_URL with the value \${{Postgres.DATABASE_URL}}" >&2
  exit 1
fi
export REALM_MIGRATIONS_DIR="$PWD/Database/Migrations" REALM_SEEDS_DIR="$PWD/Database/Seeds" REALM_ENVIRONMENT=Production
./migrator/Realm.Migrator
export ASPNETCORE_ENVIRONMENT=Production ASPNETCORE_URLS="http://[::]:${PORT:-8080}" DOTNET_gcServer=0 Realm__WebRoot="$PWD/web"
exec ./api/Realm.Api
