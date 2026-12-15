# DealTrace handoff

Verified implementation commit **c8d4f5b13f713cd3815c649c2770049cb592fdae** on main, based on e55afb0. The following documentation commit adds this handoff and the captures. Run `git rev-parse HEAD` for the checkout tip.

## Restart

From the root after the first-time setup in [README](README.md), use two terminals.

```sh
export PATH="$(brew --prefix postgresql@16)/bin:$PATH"
source .venv/bin/activate
./db.sh start
alembic upgrade head
uvicorn app.main:app --port 8765
```

```sh
cd web && npm run dev
```

Open http://localhost:5173. During verification the Python environment was in ../../work/venv. The README creates a repo-local .venv for a fresh setup. DATABASE_URL in .env points to the private local cluster. Optional ANALYST_KEY, ANALYST_MODEL and ANALYST_URL stay server-side.

## Boundaries

Alembic b0e940b28d69 remains current. import_batches stores content hashes, opportunities holds current snapshots, deal_events stores occurrence and recording times. Every table carries is_demo. Timeline replay and the PostgreSQL cohort and search queries must filter both timestamps. Keep current snapshots out of historical requests.

GET /health, GET /samples/{file}, POST /demo, POST /import, GET /opportunities and per-opportunity GET /timeline, GET /comparison and POST /analyst under /opportunities/{id}. See README for examples.

## Verified locally

- PostgreSQL 16 migration on a fresh database and schema drift check passed. Original local data still contains D101–D104. Pytest passed 24 cases including all 13 original cases. Ruff, Oxlint, TypeScript, Prettier and Vite build passed.
- Chromium 1440×950 and 390×950 passed demo, Jan 10, Jan 19 before and at 09:00 UTC, no-key fallback, event focus and cohort expansion. Delayed deal, cutoff and analyst response checks passed. Desktop invalid row 3 left zero matching rows, then valid and duplicate uploads passed. Browser imports used disposable databases. See [GIF](docs/rewind.gif) and [mobile capture](docs/mobile.png).
- Mock provider passed supported and invalid citations, cutoff filtering, invalid JSON and timeout tests. No live provider was configured or tested. The analyst ranks controlled findings for three questions. Starlette warns about its test client dependency. No local blocker.

## Intelligence track
Recovery branch checkpoint/1c12211. Run alembic upgrade head then python -m app.prepare for the pinned public files and fictional Indian batch. Profiles attach to first evidence. Comparisons require the same batch. Raw data stays in ignored local/.
Analytics milestone: POST /metrics uses UTC first-observation cohorts, /sources exposes local provenance. See docs/plan.txt.
Training milestone: python -m app.training persists local versioned models. Only India allows day-14 inference, beginning 2026. Maven selected the prior. Salvirt is retrospective.
UI and question tools: seven destinations, source-specific analytics, deterministic /ask and optional validated provider routing. Run checks below before release.
