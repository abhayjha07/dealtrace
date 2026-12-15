#!/bin/sh
set -eu
cd "$(dirname "$0")"
export PGDATA="$PWD/.pgdata"
case "${1:-start}" in
  start)
    if [ ! -f "$PGDATA/PG_VERSION" ]; then
      initdb -U dealtrace -A trust -E UTF8 --locale=C
    fi
    if ! pg_ctl status >/dev/null; then
      socket=$(mktemp -d /tmp/dealtrace.XXXXXXXX)
      echo "$socket" > "$PGDATA/socket-dir"
      pg_ctl -l "$PGDATA/server.log" -o "-c listen_addresses='' -k $socket" start
    fi
    socket=$(cat "$PGDATA/socket-dir")
    export PGHOST="$socket" PGUSER=dealtrace
    if ! psql -d postgres -Atc "select 1 from pg_database where datname='dealtrace'" | grep -qx 1; then
      createdb dealtrace
    fi ;;
  stop) pg_ctl stop; rmdir "$(cat "$PGDATA/socket-dir")" ;;
  *) echo "Use ./db.sh start or ./db.sh stop"; exit 1 ;;
esac
