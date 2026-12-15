# DealTrace

A local sales operations workspace for reviewing deals from timestamped evidence. FastAPI and SQLAlchemy serve a React and TypeScript client. The bundled fleet software pipeline is entirely fictional. Nothing loads automatically into an empty database.

[Desktop walkthrough](docs/rewind.gif) · [Mobile snapshot](docs/mobile.png) · [Verification and handoff](HANDOFF.md)

## Start locally

Use Python 3.14, PostgreSQL 16 command-line tools and Node.js with npm (tested with Node 26). From the repository root in terminal one, run

```sh
export PATH="$(brew --prefix postgresql@16)/bin:$PATH"
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
test -f .env || cp .env.example .env
./db.sh start
alembic upgrade head
uvicorn app.main:app --host 127.0.0.1 --port 8765
```

In terminal two, from the same repository root, run

```sh
cd web
npm ci
npm run dev
```

Open [DealTrace](http://localhost:5173). Vite forwards /api/ to [FastAPI](http://127.0.0.1:8765/docs). Stop both foreground processes with Ctrl-C, then run `./db.sh stop` from the root. For subsequent starts skip installation and activate the virtual environment again.

The local helper creates a dedicated .pgdata cluster with TCP disabled and a private Unix socket. The hostless example URL uses that socket. For an existing development database set DATABASE_URL to a full postgresql+psycopg URL with a host and skip db.sh.

## Two-minute review

1. Click **Load demo** to import samples/opportunities.csv and samples/events.csv through the same validation path as uploads. Repeating it is safe. Select Lotus Logistics (D101) and try a current stage filter.
2. Click **10 Jan 2026**. Search, stages, counts and pagination reset to the visible pipeline. D101 shows ₹12,00,000 and Proposal with an unavailable outcome. Click E02 to focus the proposal record. The rail marks recording dates, and only visible records get markers.
3. Ask **What changed in this deal?** Click a citation. Then ask **How do similar deals compare?** and click the cohort link to inspect peer IDs and amounts. Three peers have no known outcomes at this point.
4. Enter 19 Jan 2026 at 08:59:59 UTC and press **Rewind**. E03 is now available. Click **19 Jan · 09:00** to see E04. Ask about warning signs and inspect the delayed entry. **Return to latest** restores the current pipeline and enables import.
5. Open **Import CSV** for sample downloads. Upload the same pair for duplicate feedback. Use fresh IDs for new deals. A file with no events gives current pipeline values only.

## Comparison and analyst

The comparison query uses the most recent visible nonblank amount for each deal, requires the same demo flag and includes amounts within ±10% of the target, inclusive. It excludes the target and missing amounts. Wins divided by visible won or lost closures is displayed only with at least two known outcomes. This is a descriptive small sample. It cannot establish causation. The original four deals suffice to show both insufficient evidence and a rate.

Deal Autopsy offers six focused questions. See [engineering notes](docs/ENGINEERING.md) for business queries, planning, review tracking and exports. With no credentials it runs local rules. Warning candidates are mentions of payment terms, pricing, budget or discount, and recording lags of at least 24 hours. For optional AI ranking set ANALYST_KEY and ANALYST_MODEL in the server .env, optionally change ANALYST_URL to a trusted chat-completions endpoint with JSON object support, and restart FastAPI. Never prefix these variables with VITE_.

Asking a question with a configured provider transmits relevant visible event IDs, text, stage and timestamps or an aggregate comparison, plus the focus and cutoff. Only use records you may share. The provider chooses evidence and interpretation categories from a closed list. The server checks every pair, renders facts from the records and keeps suggested interpretations separate. No model-generated SQL or free-form factual claims run. Unsupported responses and timeouts return a retryable error.

## Checks

```sh
source .venv/bin/activate
python -m pip install ruff==0.17.7
alembic check
python -m pytest -q
ruff check app migrations tests
(cd web && npm run lint && npm run build)
```

Pytest creates and removes isolated PostgreSQL schemas. For optional Chromium regression checks, leave Vite running, stop the regular API and run the following from the root with the virtual environment and PostgreSQL tools on PATH. These checks import fictional test rows into a newly created database.

```sh
python -m pip install playwright==1.66.0
python -m playwright install chromium
db="dealtrace_browser_$$"
createdb -h "$(cat .pgdata/socket-dir)" -U dealtrace "$db" &&
(
  export DATABASE_URL="postgresql+psycopg://dealtrace@/$db"
  export ANALYST_KEY='' ANALYST_MODEL=''
  alembic upgrade head || exit 1
  uvicorn app.main:app --port 8765 &
  server=$!
  trap 'kill "$server"' EXIT
  sleep 2
  kill -0 "$server" && DISPOSABLE_DB=yes python tests/browser.py
)
```

## Try the API

In another terminal in this folder run

```sh
base=http://127.0.0.1:8765
curl -fsS "$base/health"
curl -fsS -F opportunities=@samples/opportunities.csv -F events=@samples/events.csv "$base/import"
curl -fsS "$base/opportunities?q=lotus&page=1&size=10"
curl -fsS "$base/opportunities/D101/timeline?as_of=2026-01-10T00:00:00Z" | python3 -m json.tool
```

Search reads current snapshots by name or ID with case-insensitive substring matching. Pages start at 1 and size defaults to 25 (maximum 100). Add as_of to GET /opportunities for historical search and stage for an exact stage filter. GET /opportunities/{id}/comparison takes the same as_of as the timeline. POST /opportunities/{id}/analyst accepts JSON with as_of and focus (warnings, changes, comparison, prediction, before or peers). POST /demo loads the fixtures. Always supply a zoned as_of. Use Z or URL-encode a positive offset sign as %2B.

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
- A validation failure returns HTTP 422 with detail.file, detail.row (header is row 1) and detail.message for the first error. Both files are checked before inserting in one transaction. The SHA-256 batch ID covers the exact file bytes with a length prefix. Identical retries return duplicate=true. Changed files with existing IDs are rejected. DealTrace handles small in-memory uploads and has no update or merge operation.
