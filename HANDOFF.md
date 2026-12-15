# DealTrace handoff for Antigravity

Implementation commit aa14d5b22d462561f5383b47016be43d5ccb9840 on main. Local only. No blockers.

- See README.md for startup, sample curl commands and CSV rules. The local PostgreSQL cluster contains the verified fictional demo batch. Both services are stopped.
- Alembic b0e940b28d69 creates import_batches (content hash, import time), opportunities (current snapshot), and deal_events (opportunity ID, occurrence and recording timestamps, observations). Both child tables reference the batch. All three store is_demo.
- GET /health, POST /import, GET /opportunities?q=&page=1&size=25 and GET /opportunities/{id}/timeline?as_of=2026-01-10T00:00:00Z.
- Keep timeline independent of current snapshots. D101 should show only E01 and E02 at that cutoff. Re-import is byte-idempotent, changed uploads cannot replace IDs.
- 13 tests passed against PostgreSQL 16. Live HTTP import, retry, search and cutoff checks passed. Alembic check and Ruff passed. Starlette warns about the test client's httpx dependency.
