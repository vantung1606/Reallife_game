#!/bin/sh
# Runs once, on an empty volume. The API role is separate from the schema owner.
set -eu
psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -v owner_pw="$REALM_OWNER_PASSWORD" -v app_pw="$REALM_APP_PASSWORD" -v nakama_pw="$NAKAMA_DB_PASSWORD" <<'SQL'
CREATE ROLE realm_owner LOGIN PASSWORD :'owner_pw';
CREATE ROLE realm_app LOGIN PASSWORD :'app_pw';
CREATE ROLE nakama LOGIN PASSWORD :'nakama_pw';
CREATE DATABASE realm OWNER realm_owner;
CREATE DATABASE realm_test OWNER realm_owner;
CREATE DATABASE nakama OWNER nakama;
REVOKE CONNECT ON DATABASE realm, realm_test, nakama FROM PUBLIC;
GRANT CONNECT ON DATABASE realm, realm_test TO realm_app;
SQL
