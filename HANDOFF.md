# Antigravity handoff · DealTrace

Implementation **02a4c87** on main. The next commit records the handoff, measurements and browser captures. Use `git rev-parse HEAD` to resolve the documentation tip. Original recovery branch **checkpoint/1c12211** is intact. No push or public deployment.

[Engineering and source licenses](docs/ENGINEERING.md) · [Full model comparison](docs/EVALUATION.md) · [Query plan](docs/plan.txt) · [HTTP measurements](docs/latency.json) · [Browser evidence](docs/screens/)

## Restart this checkout

The development server and API were left running at http://localhost:5173 and http://127.0.0.1:8765/docs. After a stop, run the following from the repository root, then use a second terminal for the client.

```sh
export PATH="$(brew --prefix postgresql@16)/bin:$PATH"
source ../../work/venv/bin/activate
./db.sh start
alembic upgrade head
uvicorn app.main:app --port 8765 --no-access-log
```

```sh
cd web
npm run dev
```

On a fresh checkout create .venv and install requirements.txt, copy .env.example only when .env is absent, run the two preparation commands in ENGINEERING.md after migration, and install web dependencies with npm ci. No need to repeat preparation here. DATABASE_URL defaults to the local private socket via .env. ANALYST_KEY, ANALYST_MODEL and optionally ANALYST_URL enable server-side routing and ranking. Credentials remain out of Git. No live provider was tested. Ollama was absent.

## Data and contracts

PostgreSQL 16 revision 0014a54fd59a adds opening_profiles and batch indexes to import_batches, opportunities and deal_events. Two main database batches contain 10,004 deals, 77,322 events and 10,000 generated profiles. Every row belongs to a fictional environment. Public files are separate under ignored local/. Keep those files together with the models, reports and prior runs. The original nine events and samples are unchanged. Earlier research artifacts in local/ used the server timezone. The active UTC reports are India 987d82aa69b0, Maven 21126ef29a89 and Salvirt c54fed17d35f.

GET /health, /sources, /models, /samples/{file}, /opportunities and /opportunities/{id}/timeline, /comparison, /prediction. POST /demo, /import, /metrics (records=true for pages), /movement, /ask and /opportunities/{id}/analyst. The Vite proxy strips /api. History requires occurrence and record time at or before as_of. Do not substitute current snapshots. Cohorts and charts use one batch. The UI clears historical state on explicit return to latest. Use IN00003 for the day-14 explanation. D101 stays model-ineligible.

## Verified

- `python -m pytest -q` passed 32 tests including the original 24. `ruff check app migrations tests`, fresh migration, `alembic check`, `cd web && npm test && npm run lint && npm run build` passed. Three Node tests cover quarterly calculations and export quoting. Starlette warns about httpx and Vite reports the large ECharts bundle and Lucide directives.
- Run `python tests/workspaces.py` with the prepared demo and no provider. Chromium covered seven destinations at 375, 390, 430, 768, 1024, 1280, 1440 and 1920 pixels. It verified chart tables, CSV and PNG downloads, historical drill-through, D101 JSON export, peer selection, evidence drawer, contribution clicks and dark mode. CAPTURE_DEMOS=yes overwrites the local screenshot set. Only use it on a demo-only database.
- The original browser workflow ran with network routing to a separate local disposable database. It passed the fresh and duplicate demo, Jan 10 and Jan 19 cutoff boundaries, rules-based answers, citations, late deal/cutoff/answer responses, invalid row 3 with zero partial writes, successful and duplicate import, search and no-history checks. The original README browser command targets a blank disposable database without generated data.
- On this local Mac with Vite and a fresh Chromium page, the last run reached visible KPIs in 940 ms and the first chart canvas in 945 ms. These are navigation-to-element timings including network and startup, not final animation paint. JavaScript heap after the walkthrough was 55,331,746 bytes, not total browser RSS. Use `PYTHONPATH=. python tests/benchmark.py` for localhost sequential calls with a reused client and warmed API. Ten measured calls after one discarded request gave median search 5.06 ms, rewind 0.84 ms, prediction 4.55 ms, aggregate analytics 136.39 ms, historical list 69.56 ms, comparison 55.4 ms and filtered page 52.81 ms. A separate cold prediction took 752 ms including imports. EXPLAIN ANALYZE measured 138.56 ms for the generated population. No concurrency or production SLO claims.

## Limitations and next work

No local blocker. Predictions are simulated day-14 replays, never scores for user uploads. The generated model discriminates weakly and closed-only evaluation is censored. The public data does not provide historical evidence. No live-provider guarantee. The deterministic assistant recognizes a limited vocabulary and fixed 14-day rule. It handles deal questions in Autopsy and business questions separately. Cancellation discards stale results but cannot guarantee termination of upstream work. Saved views are one local slot per batch. Scope includes only supported observations. Data aggregation reconstructs a batch per request, the historical list still runs separate count and stage queries, and large peer sets render eagerly. Use measured workload before adding a cache. The generated opening profiles lack separate event histories for dimension changes. The JSON investigation export includes visible timeline evidence, not a full printable analyst dossier. Screens were checked with Chromium, not Safari or a physical device.
Research checkpoint · checkpoint/c6af03e preserves the baseline. python -m app.horizons uses 2023–25 only. No scoring replacement. GET /forecast supports India from 2024.
Review milestone · migration 624fe9b15155 creates an append-only review log. Action queue and PDF exports use the selected cutoff. See docs/release for previews.
Workspace checkpoint · Forecast, Scenarios, Action Center and AI Provider are lazy routes. Named views use this browser. No live model was configured.

Resume milestone · e22f22c preserves the interrupted state. All 42 Python tests, three engine walkthroughs and the original Chromium workspace checks passed after keyboard, retry and zero-size chart fixes. Added forecast PDF, filtered CSV and two-snapshot pipeline differences.

Verification milestone · Live SQL restore to an isolated cluster matched all five counts. Disposable browser notes persisted across reload and vanished on rewind. All nine model checksums matched. Added evaluation PDF, tested keyboard and historical retry, measured 35 cycles and expanded to 16 frontend tests.
