#!/usr/bin/env bash
# Локальный кластер PostgreSQL 16 + PostGIS без Docker (Ubuntu 24.04):
#   sudo apt-get install -y postgresql-16 postgresql-16-postgis-3
#   sudo -u postgres bash scripts/local_pg.sh start   (или: stop | restart | status)
# Данные — в /tmp/nomad-pg (только для разработки). Порт 5433, роль nomad/nomad_local, базы nomad и nomad_test.
set -euo pipefail
BIN=/usr/lib/postgresql/16/bin
DATA=${PGDATA_DIR:-/tmp/nomad-pg/data}
PORT=${PGPORT_LOCAL:-5433}
case "${1:-start}" in
  start)
    if [ ! -d "$DATA" ]; then
      mkdir -p "$DATA"
      "$BIN/initdb" -D "$DATA" -U postgres --auth=trust -E UTF8 >/dev/null
      "$BIN/pg_ctl" -D "$DATA" -o "-p $PORT -k /tmp" -l "$DATA/../log" start
      "$BIN/psql" -h 127.0.0.1 -p "$PORT" -U postgres -qc "CREATE ROLE nomad LOGIN PASSWORD 'nomad_local' SUPERUSER"
      "$BIN/psql" -h 127.0.0.1 -p "$PORT" -U postgres -qc "CREATE DATABASE nomad OWNER nomad"
      "$BIN/psql" -h 127.0.0.1 -p "$PORT" -U postgres -qc "CREATE DATABASE nomad_test OWNER nomad"
    else
      "$BIN/pg_ctl" -D "$DATA" -o "-p $PORT -k /tmp" -l "$DATA/../log" start
    fi ;;
  stop) "$BIN/pg_ctl" -D "$DATA" stop ;;
  restart) "$BIN/pg_ctl" -D "$DATA" -o "-p $PORT -k /tmp" -l "$DATA/../log" restart ;;
  status) "$BIN/pg_ctl" -D "$DATA" status ;;
esac
