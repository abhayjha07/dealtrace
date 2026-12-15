# DealTrace Phase 1

Local backend for reviewing historical deal evidence. All records in samples/ are fictional demo data, including the four comparable fleet software deals. Nothing loads automatically.

## Local setup

Run in the repository root with Python 3.14 and PostgreSQL 16 command-line tools on PATH. On this Mac both are installed.

```sh
export PATH="$(brew --prefix postgresql@16)/bin:$PATH"
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
test -f .env || cp .env.example .env
./db.sh start
alembic upgrade head
python -m pytest -q
uvicorn app.main:app --port 8765
```

The helper creates a dedicated cluster under .pgdata with a private Unix socket and TCP disabled. The hostless example URL uses that socket. To use an existing development database instead, set DATABASE_URL to a full postgresql+psycopg URL with host and skip db.sh. Tests create and drop their own randomly named schemas. Stop Uvicorn with Ctrl-C before running ./db.sh stop. Restart the database before starting the API.

## Try the API

In another terminal in this folder run

```sh
base=http://127.0.0.1:8765
curl -fsS "$base/health"
curl -fsS -F opportunities=@samples/opportunities.csv -F events=@samples/events.csv "$base/import"
curl -fsS "$base/opportunities?q=lotus&page=1&size=10"
curl -fsS "$base/opportunities/D101/timeline?as_of=2026-01-10T00:00:00Z" | python3 -m json.tool
```

Search reads current snapshots by name or ID with case-insensitive substring matching. Pages start at 1 and size defaults to 25 (maximum 100). Only the timeline is historical. Always supply a zoned as_of. Use Z or URL-encode a positive offset sign as %2B.

| D101 cutoff in UTC | Visible IDs | Evidence |
| --- | --- | --- |
| Jan 10, 2026 00:00 | E01, E02 | E01 establishes Demo Lotus Logistics and ₹12 lakh. E02 changes Discovery to Proposal. Outcome unavailable. |
| Jan 14, 2026 08:00 | E01–E03 | The Jan 9 payment terms note was first recorded here. |
| Jan 19, 2026 09:00 | E01–E04 | E04 reveals the Jan 18 loss. |

Both timestamps must be at or before the cutoff. Events replay in occurrence order, then recording time, then ID. The last visible nonblank observation of each field supplies its value and supporting_event_ids entry. Only won or lost events establish an outcome. Missing evidence gives null and an entry in unavailable. Unknown IDs and deals with no visible events both return an empty history. The API trusts the CRM's recorded_at and free text. Supply contemporaneous observations only, without retrospective summaries.

## CSV contract

Use UTF-8 comma-separated files with a header, one record per row and standard CSV quoting. Column order is flexible. Unknown or repeated headers fail. Whitespace is trimmed. Blank optional values are omitted. Multipart fields are opportunities and optionally events.

| File | Required columns | Optional columns |
| --- | --- | --- |
| opportunities.csv | id, name, amount_inr, stage, outcome | is_demo |
| events.csv | id, opportunity_id, occurred_at, recorded_at, kind, detail | name, amount_inr, stage, is_demo |

- IDs are unique per table across batches. Use ASCII letters, digits, hyphens, underscores and periods, excluding . and .. alone. Each event references an opportunity in this upload.
- amount_inr accepts up to 14 whole digits and up to two decimal places, without grouping, signs or currency symbols. API amounts are decimal strings.
- outcome is open, won or lost. Event kind is activity, stage, won or lost. A stage change requires stage. Reserve won and lost stage labels for closing events. At most one closing event per deal, matching its current outcome. Missing history is allowed.
- Both times use ISO 8601 with seconds, optional microseconds and Z or an offset like +05:30. recorded_at must be at or after occurred_at.
- Use true or false for is_demo (default false). Every row must agree. The batch inherits the same flag.
- A validation failure returns HTTP 422 with detail.file, detail.row (header is row 1) and detail.message for the first error. Both files are checked before inserting in one transaction. The SHA-256 batch ID covers the exact file bytes with a length prefix. Identical retries return duplicate=true. Changed files with existing IDs are rejected. Phase 1 handles small in-memory uploads and has no update or merge operation.
