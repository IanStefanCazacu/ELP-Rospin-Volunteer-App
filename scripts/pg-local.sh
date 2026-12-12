#!/usr/bin/env bash
# Local PostgreSQL cluster for machines without Docker. Data lives in ./.pgdata (git-ignored).
# TCP only (localhost:$PORT): no Unix socket, so deep checkout paths (>107 bytes) still work.
# Usage: scripts/pg-local.sh start|stop|status
set -euo pipefail
cd "$(dirname "$0")/.."
PGDATA="$PWD/.pgdata"; PORT="${PGPORT_LOCAL:-54329}"; LOG="$PWD/.pg.log"
case "${1:-start}" in
  start)
    if [ ! -f "$PGDATA/PG_VERSION" ]; then
      initdb -D "$PGDATA" -U postgres --auth=scram-sha-256 --pwfile=<(printf 'postgres\n') -E UTF8 --locale=C >/dev/null
      printf "listen_addresses = 'localhost'\nport = %s\nunix_socket_directories = ''\ntimezone = 'UTC'\n" "$PORT" >> "$PGDATA/postgresql.conf"
    fi
    if pg_ctl -D "$PGDATA" status >/dev/null 2>&1; then echo "postgres already running on :$PORT"; else
      pg_ctl -D "$PGDATA" -l "$LOG" -w start >/dev/null && echo "postgres started on :$PORT"; fi ;;
  stop) pg_ctl -D "$PGDATA" -w stop ;;
  status) pg_ctl -D "$PGDATA" status ;;
  *) echo "usage: $0 start|stop|status"; exit 2 ;;
esac
