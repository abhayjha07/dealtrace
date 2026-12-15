# Revenue intelligence engineering notes

[Phase 4 audit, horizon study, gallery and benchmarks](release/REPORT.md) · [Operator handoff](../HANDOFF.md)

## Reproduce

The local database already contains both demonstration batches. To start a new checkout use the README's Python environment, npm and private PostgreSQL setup. After `alembic upgrade head` run the following in the project root.

```sh
python -m app.prepare
OMP_NUM_THREADS=2 OPENBLAS_NUM_THREADS=1 python -m app.training
uvicorn app.main:app --port 8765 --no-access-log
```

Use `cd web && npm ci && npm run dev` in a second terminal. Open http://localhost:5173. On a new database use **Load demo** in Data Sources for D101. No external credentials are required. Model files, raw data, cleaned CSVs, fingerprints and evaluation history live under ignored local/. Keep this directory across restarts. Training is explicit. The API never retrains. Only load self-generated joblib files on a trusted machine. Checksums protect against accidental corruption, not malicious artifact replacement.

## Sources and rights

- [Maven Analytics CRM Sales Opportunities](https://mavenanalytics.io/data-playground/crm-sales-opportunities) labels the fictional dataset Public Domain. The downloaded archive contains 8,800 deals, accounts, products, sales teams and a dictionary. The publisher's label permits reuse. Keep source credit and verify any other applicable rights before external release. The pipeline reconciles GTXPro to GTX Pro, validates many-to-one joins, normalizes ISO dates and excludes missing commitments from modeling. There are 1,425 missing accounts and 2,089 missing closing values. Account revenue is described in USD millions. No opportunity-level currency conversions were inferred. Closing value is excluded from features.
- [Marko Bohanec / Salvirt, B2B Sales data](https://huggingface.co/datasets/markobo/B2B_Sales_data/tree/c3bae20f010d8ec74f6e9f85ef19368811dd15d3) uses [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Redistribution and adaptations require credit, license link and indication of changes. See the [related paper](https://ojs.srce.hr/crorr/article/view/4559). The pinned semicolon file and dictionary contain 448 rows, 22 attributes plus Status, 227 wins, 221 losses and 83 exact repeated rows. Seller and product use codes. No customer identity, event or recording timestamps are present. Independent re-identification risk assessment was outside this work. The cleaned file replaces Unknown with missing and uses commas. Equal input profiles are kept together to limit duplicate leakage. There is no unique account key to establish independence.
- Local files are pinned by SHA-256 in app/prepare.py. A mismatched download stops preparation. Only aggregate evaluation reports and fictional screenshots go into Git. The two public sources are research snapshots and never enter the INR ledger. No other source was needed to demonstrate these two distinct evaluation designs.
- Fictional India uses random seed 1742, four field teams, twelve sellers, six industries and unique accounts. The generation period starts January 2023 and stops before December 2026. Latent fit, independent noise, contract scale and variable activity timing create uncertainty. The seasonality and behavioral rules are invented. Every generated opportunity, batch and event is marked demo. The observation window is truncated. A December 15 view flags all 639 unresolved deals because the last activity is November 30. Use an earlier UTC cutoff for a less stale population.
- The independent original four-deal fixture and D101 events are unchanged. CSV imports get their own byte fingerprint and transaction. Earlier data never gets updated by a new batch. Use unique IDs across batches. The unscoped legacy list can browse non-generated records. Analytical populations and peer comparisons require one batch. Imported CSVs do not have the synthetic profile columns. Unsupported dimensions are unknown. Current-only uploads are browsable in Deal Autopsy but excluded from historical metrics.

## Metric contract

All historical paths require both occurrence and recording at or before the cutoff. The last nonblank observation per field wins in occurrence, recording, ID order. Only a visible won or lost event resolves a deal. The server never imputes a current snapshot into a historical population. Retrospective mode means all evidence available by the displayed current time. Historical mode restricts the screen and exported JSON to the visible evidence. Earlier requests are aborted or discarded when the scope changes.

Start and end dates are inclusive UTC first-observation dates. Apply UTC sets a separate knowledge boundary. Overview and Analytics use calendar opening cohorts. Forecast uses recognition months. Revenue is the last observed amount of a deal with a documented win, not billing or cash. Total pipeline is all visible INR amounts. Open pipeline sums unresolved records, which can include undocumented closures. Closed revenue, average and median skip missing amounts. Largest win share measures single-deal concentration. There is no reliable linked-account concentration.

Win rate is wins divided by known closures. Peer rates require at least two known closures. Peer eligibility requires a known amount within ±10% of the selected deal, inclusive, in its batch. Missing amounts and the selected ID are excluded. Peer comparisons are descriptive and can be confounded. Cycle days run from first occurrence to closing occurrence. Idle days count whole days since latest occurrence. Stalled means unresolved and idle at least 14 days. Stage age is time since the most recent stage observation. Transition edges count adjacent distinct documented stages, including skipped stages. A repeated transition can count twice. Opening-to-close and opening-to-win funnel steps are counts. Quarterly growth is percent change in won value of adjacent opening cohorts, excluding zero baselines. Velocity is unresolved amount times observed win rate divided by mean closed cycle days. Immature cohorts are right-censored. The descriptive dashboards do not estimate future wins.

Completeness checks visible name, stage and amount plus budget, authority and competition for generated profiles. The source tab reports raw missingness separately. The reason plot groups exact closing notes. Unstructured notes are never executed. The assistant uses fixed queries, bound values and allowlisted sort and tool names. It supports variable inactivity thresholds, missing data, channel conversion, industry declines, product cycles, quarter comparisons, loss detail and pipeline cohorts. Its optional provider routes the question only. Deal Autopsy also supports provider-ranked evidence, before-proposal evidence, similar successes and probability explanations. Responses derive numbers from server queries. The browser can abort requests. A dispatched synchronous provider call may continue up to its timeout.

## Evaluation contract

Fit transformations only within training partitions. Categorical inputs use one-hot encoding and unknown categories are ignored. Compare a prior, regularized logistic regression, random forest and gradient boosting by validation log loss. Threshold 0.5 is fixed. No resampling or threshold tuning. Public results classify retrospective records and must never score CRM uploads. Salvirt uses three repeated five-fold grouped splits with disjoint train, validation and test folds per iteration. Its pooled confusion counts contain three appearances per row. Each selected model is chosen within its own validation split. No independent Salvirt holdout. Its saved estimator represents the last fold only, not a deployable ensemble. Maven uses deterministic account hash buckets with mutually separated time ranges. Its baseline wins validation.

India uses 14 days after opening was recorded. Opening observations supply industry, product, size, acquisition channel, region, budget, authority and competition. Deal value is floor(log2 INR), contacts count visible entries including opening, recency is whole four-day intervals since latest occurrence. No outcome, closing timestamp or closing value, future stage, reason or subsequent entry is a feature. The generator has one opportunity per account. History and outcome labels are isolated chronologically. Training uses labels known by December 2024, validation uses 2025 day-14 observations with outcomes known by year end. The test set is day-14 observations in 2026 with recorded outcomes. A sigmoid calibration slope and intercept are fitted on validation logits. Estimates for unlabeled deals may have different reliability. The replay simulates a January 2026 model availability date. These predictions were reconstructed after the fact, not issued at the time.

The selected logistic model gives exact contributions in calibrated log odds relative to modal training inputs. The waterfall converts sequential substitutions to probability-point changes, which depend on order and add to prediction minus reference. A click opens the relevant timeline record. Count features cite the latest included entry, with earlier entries in the timeline. Importance is one seeded permutation per input measured by increased test log loss. This post-selection diagnostic does not change the classifier. Contributions describe learned associations only.

Calibration error uses ten equal-width bins weighted by sample count. PR-AUC uses trapezoidal integration, which can flatter classifiers with tied scores. Average precision is included for comparison. The India interval resamples test predictions 500 times with replacement and does not include training uncertainty. Evaluation coverage divides evaluated distinct rows by all source rows. Model Lab exports the entire evaluation record including splits, segment Brier scores, high-error examples, feature hash, parameters, timestamp and artifact checksum. The first local run used the database session time zone. The corrected UTC split changed the winning model by a very small validation margin. Candidate configurations and decision rules remained fixed. Interpret test scores as exploratory because the earlier run was inspected before the timestamp correction.

## Architecture and storage

Vite serves the TypeScript shell on loopback and strips /api when forwarding to FastAPI. The synchronous API uses one SQLAlchemy pool. PostgreSQL computes scoped snapshots and aggregations. There is no separate task queue or external CRM. Client pages are loaded on demand. Named views use browser storage scoped by dataset, with forecast month added for scenarios. Theme and sidebar settings are browser-wide. Conversation history lives in the active scope and clears on navigation or scope change. The side drawer writes only personal review entries.

|Relation|Keys and meaning|
|---|---|
|import_batches|id is a SHA-256 fingerprint of the input pair. imported_at is server time. is_demo identifies fictional records.|
|opportunities|Global text id and batch_id. Name, stage and numeric(16,2) INR amount describe the current listing. Never use them to fill historical gaps.|
|deal_events|Global event id, batch_id and opportunity_id. occurred_at and recorded_at are zoned timestamps with recording at or after occurrence. kind is activity, stage, won or lost. detail is literal evidence. Optional name, stage and amount_inr are sparse observations.|
|opening_profiles|One generated profile per opportunity id. source_event links to the opening event. Industry, product, region, team, rep, channel, size, budget, authority and competition are observed opening attributes.|
|review_log|Bigint id, opportunity_id, server clock created_at, status, note, due and snooze. The application appends only. The foreign key ties a review to a single deal. Review history never modifies evidence or model features.|

See [CSV fields](../README.md#csv-contract) and [OpenAPI](http://127.0.0.1:8765/docs). For a replay, the client sends an ISO timestamp with an explicit offset. All filters are validated parameters. A profile contributes only through its visible source event. Closed labels and notes use their own visibility rules. A missing closing event leaves the outcome unknown.

## Planning and review rules

Forecast is restricted to the fictional India batch. Use the UTC first of the selected month, capped at 1 December 2026. Include entries strictly before this boundary on both clocks. A win is recognized once when recorded at the then-known deal value. Opening pipeline sums priced, unresolved deals carried into the month. The weighted method multiplies that value by the previous six months' wins from opening deals divided by their summed opening pipeline. Zero exposure contributes zero. The displayed forecast averages this result and the previous three monthly actuals. Earlier forecasts are frozen before each actual. After six residuals add the empirical 10th and 90th ranks of the last 18 signed errors to the blend with a floor of zero. This descriptive band has no nominal confidence guarantee. Calendar quarters sum available monthly observations. The ledger includes realized win event IDs. Use the batch and month boundary to reconstruct exposure. New estimates stop at the coverage limit.

Scenario inputs are relative fractions except for additional seats and user-supplied monthly seat cost in INR. Estimated revenue equals the monthly blend times (1 + conversion uplift) times (1 + contract change) times (1 − discount) times min(1 + lead change, 1 + seats / 12) divided by (1 − cycle reduction) and by (1 − 0.1 × follow-up reduction). Twelve is the fictional team size. The 10% delay share and capacity rule are assumptions. Sensitivity changes one lever at a time. Incremental cost is seats times cost, unavailable for new hires without a cost. No payroll, acquisition costs, causal elasticity or profit are inferred. Saved scenarios are hidden during historical replay.

The action queue uses visible unresolved deals. Latest review means greatest created_at then id at or before cutoff. Ready excludes completed and still-snoozed reviews. Overdue adds 100 points or due within seven UTC dates adds 50, inactivity adds 20, inactive proposal adds 10 and missing profile or state adds 5. The Missing view also checks unconfirmed authority. Changes use the most recent stage observation within seven days. Due dates come only from review entries. The dataset has no external task schedule. The default inactivity threshold is 14 whole days. Snoozes expire on the chosen UTC date.

The analyst parses ISO opening ranges, quarter references, rolling days, region, industry, channel and selected follow-ups. The last two completed quarters are opening cohorts. Industry decline compares successive observed quarters with at least two known outcomes each. Long rep cycles require three closures and an average above the filtered mean. Pipeline change compares membership, stage and amount just before the previous month with the selected cutoff, showing the first 25 changed IDs. Counts and amounts come from SQL. Model explanations and won peers live in Deal Autopsy. Unsupported questions can return no finding. There is no free-form SQL.

## Local access, backup and privacy

PostgreSQL 16 is socket-only. In pgAdmin Desktop on the same Mac under the same user, choose Register → Server. Use any display name such as DealTrace local. On Connection, enter the directory printed by the following command as Host name/address. The 15 December session used **/tmp/dealtrace.XXXXXXXX**. Port **5432**, maintenance database **dealtrace**, username **dealtrace**. Leave the password empty for this private trust socket. Do not substitute localhost. The directory changes after a restart. Recheck the host and restart FastAPI if it changes. Verified using pgAdmin's bundled psql.

```sh
cat .pgdata/socket-dir
export PGHOST="$(cat .pgdata/socket-dir)" PGPORT=5432 PGUSER=dealtrace
psql -d dealtrace -c 'select current_database(), current_user, count(*) from opportunities'
```

For backup use a trusted local disk with restricted permissions. The following creates a new archive and a new verification database. Run from the repository root with the preceding PG variables. Never restore over the working database.

```sh
set -e
umask 077
mkdir -p local/backups
stamp=$(date +%Y%m%d%H%M%S)
archive="local/backups/dealtrace-$stamp.dump"
pg_dump -Fc -d dealtrace -f "$archive"
createdb "verify_$stamp"
pg_restore --exit-on-error --no-owner -d "verify_$stamp" "$archive"
psql -d "verify_$stamp" -c 'select count(*) from deal_events'
```

Retain encrypted copies of trusted model artifacts and manifests separately. The database backup excludes browser storage and models. Restore rehearsal used a separate temporary cluster. Import validation is atomic. The combined CSV payload has a 32 MiB application limit after multipart parsing. PDF text is escaped, CSV text formula prefixes are guarded and API responses use no-store. POST requests from unexpected browser origins are refused. No wildcard CORS. These are local precautions, not authentication. Keep the services on loopback. Local files, secrets and private exports must stay out of Git. The release fixtures contain only fictional data and aggregate evaluations. Never enable screenshot capture with customer data. A browser profile can retain search terms and settings.

Configure ANALYST_MODEL, ANALYST_KEY and optionally ANALYST_URL only on the server. The provider page reads status and tests an explicitly configured router with a synthetic question. An OpenAI-compatible local server must support chat completions and JSON objects. For an existing compatible Ollama installation the local route would be http://127.0.0.1:11434/v1/chat/completions. No Ollama installation or live credentials were found. No live routing was tested. A configured endpoint may receive questions or visible CRM evidence. Obtain permission before enabling it. Invalid provider replies fail visibly. Local rules operate without credentials.

Before hosting for multiple people, add identity, role checks, tenant ownership on every row and artifact, enforced database separation, personal note permissions, TLS, secret rotation, CSRF controls, request limits before multipart processing, rate limits, job timeouts, encrypted backup retention, export auditing, deletion policies, monitoring and independent privacy and accessibility testing. The current application shares one local trust boundary.
