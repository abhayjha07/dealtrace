# DealTrace maintainer handoff

Start from the current main branch. Use the [installation instructions](README.md#start-locally) and [engineering notes](docs/ENGINEERING.md). No personal environment, database or model files are needed. Preserve existing databases, source manifests and trusted models when upgrading. Run Alembic before starting FastAPI.

The private PostgreSQL socket directory is printed by `cat .pgdata/socket-dir` after `./db.sh start`. Both database and user are dealtrace on port 5432. The review_log migration is 624fe9b15155. Never use present-day opportunity fields in a historical view. D101 at 2026-01-10T00:00:00Z has only E01 and E02.

The original [implementation review](docs/release/REPORT.md) records 42 backend and 16 frontend tests. Two backend tests require separately prepared artifacts. The browser teaching edition runs on an isolated export of fictional records. It has no upload, database, external provider or model execution. Only share aggregate research results. Use the public smoke test before publishing a new build.
