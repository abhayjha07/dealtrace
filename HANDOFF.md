# Antigravity handoff · DealTrace Phase 4

Verified implementation **36e7c35** on main. Documentation follows in the next commit. Resolve the current tip with `git rev-parse HEAD`. Original base **c6af03e** is preserved on checkpoint/c6af03e. Interrupted work is preserved on checkpoint/phase4-resume at **e22f22c**. Local only.

[Engineering, setup, data and backup](docs/ENGINEERING.md) · [Audit, benchmarks, gallery and experiments](docs/release/REPORT.md) · [Baseline evaluation](docs/EVALUATION.md)

## Resume

The prepared checkout is running at http://localhost:5173 with API http://127.0.0.1:8765/docs. The following commands are for a restart only. From the repository root use two terminals.

```sh
export PATH="$(brew --prefix postgresql@16)/bin:$PATH"
source ../../work/venv/bin/activate
./db.sh start
alembic upgrade head
uvicorn app.main:app --host 127.0.0.1 --port 8765 --no-access-log
```

```sh
cd web && npm run dev
```

Fresh installs use README setup. Preserve ignored .env, .pgdata and local/ here. Do not rerun preparation or training on this checkout. All nine saved model checksums matched. pgAdmin Desktop host **/tmp/dealtrace.XXXXXXXX** changes after PostgreSQL restart. Check `cat .pgdata/socket-dir`. Port 5432, user and database dealtrace. Local private socket only.

## Contracts

Alembic head 624fe9b15155. Two fictional import_batches own 10,004 opportunities and 77,322 deal_events. 10,000 opening_profiles reference their first event. review_log holds separate server-timestamped entries, zero on the working database. Both occurrence and recording must be visible. D101 at 2026-01-10T00:00:00Z has E01 and E02 only. Select IN00003 for prediction evidence and 632 peers at December 1. No synthetic data or model was replaced.

- GET /health, /sources, /samples/{file}, /opportunities, /models, /models.pdf, /forecast, /forecast.pdf and /provider.
- GET /opportunities/{id}/timeline, /comparison, /prediction, /dossier.pdf and /reviews with as_of. Use size=25 and page for comparisons.
- POST /import, /demo, /metrics, /movement, /actions, /ask, /provider/verify, /opportunities/export.csv, /opportunities/{id}/analyst and /opportunities/{id}/reviews.

## Verification and next decisions

`python -m pytest -q` passed 42. Isolated install without local artifacts passed 40 with two artifact skips. Alembic migration and drift checks, Ruff, 16 Node tests, Oxlint, TypeScript, Prettier and production build passed. Starlette warns about httpx. Vite warns about chart size and Lucide directives. Original import and race checks passed with disposable API routing. Restored backup counts matched. Review writes were tested on the disposable copy only.

Use Playwright with installed engines for `python tests/release_browser.py`, `python tests/workspaces.py` and `python tests/navigation.py`. They assume this prepared fictional workspace and rules mode. Capture only on demo-only data. tests/review_browser.py requires DISPOSABLE_DB=yes and a disposable API with D101–D104 on 8768. The scratch services are stopped. Use `PYTHONPATH=. python tests/load_check.py /tmp/dealtrace-timings.json` for the warmed API workload.

No local blocker. India ranking remains weak. Preserve the 2026 reference and use fresh data for any new model selection. Forecast is fictional, scenarios are assumptions and no provider was configured. Live inference, tenant isolation, production security and full accessibility certification remain unverified. No push or public deployment.
