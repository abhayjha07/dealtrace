#!/bin/sh
# Run after installation. Keep PostgreSQL available when the UI closes.
set -eu
cd "$(dirname "$0")"
. .venv/bin/activate
test -f .env || cp .env.example .env
./db.sh start
alembic upgrade head
uvicorn app.main:app --host 127.0.0.1 --port 8765 --no-access-log &
api=$!
trap 'kill "$api" 2>/dev/null || true' EXIT
sleep 1
kill -0 "$api"
npm --prefix web run dev
