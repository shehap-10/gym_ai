#!/bin/sh
set -eu

createdb="NOCREATEDB"
if [ "${APP_DATABASE_CREATEDB:-false}" = "true" ]; then
  createdb="CREATEDB"
fi

psql -v ON_ERROR_STOP=1 \
  --username "$POSTGRES_USER" \
  --dbname "$POSTGRES_DB" \
  -v app_user="$APP_DATABASE_USER" \
  -v app_password="$APP_DATABASE_PASSWORD" \
  -v db_name="$POSTGRES_DB" \
  -v createdb="$createdb" <<-'EOSQL'
CREATE ROLE :"app_user"
  LOGIN
  PASSWORD :'app_password'
  NOSUPERUSER
  :createdb
  NOCREATEROLE
  NOINHERIT;
GRANT CONNECT ON DATABASE :"db_name" TO :"app_user";
GRANT USAGE, CREATE ON SCHEMA public TO :"app_user";
EOSQL
