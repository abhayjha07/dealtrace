![DealTrace — Revenue intelligence and historical deal analysis](docs/media/banner.svg)

# DealTrace

**What did the sales team know before the deal was lost?** DealTrace lets revenue operations teams rewind an opportunity to a specific instant, inspect the records available then and compare it with similarly priced deals.

[**Live demo**](https://abhayjha07.github.io/dealtrace/) · [Run locally](#start-locally) · [Ten recorded workflows](docs/TOUR.md) · [Engineering notes](docs/ENGINEERING.md) · [![Checks](https://github.com/abhayjha07/dealtrace/actions/workflows/checks.yml/badge.svg)](https://github.com/abhayjha07/dealtrace/actions/workflows/checks.yml)

![Investigate the ₹12 lakh Lotus Logistics deal, from first call to the evidence report](docs/media/investigation.gif)

The demo runs entirely in your browser with **10,004 fictional opportunities and 77,322 events**. Choose **Investigate a ₹12 lakh deal** to follow the case above or [preview the product tour](docs/media/tour.gif). Replay either walkthrough from the question mark in the toolbar. Use the local edition for CSV imports, persistent reviews, the full analyst and custom reports.

[Deal Autopsy](#deal-autopsy) · [Analytics](#revenue-analytics) · [Forecasting](#forecasting-and-scenarios) · [Models](#model-evaluation) · [Architecture](#architecture) · [Testing](#testing)

## Deal Autopsy

Lotus Logistics was considering a ₹12 lakh purchase. The buyer raised payment terms on January 9. Someone entered that conversation on January 14. A January 10 review must exclude it. The workspace pairs a compact deal selector, dual-clock interactive timeline (distinguishing occurrence and recording dates), playback/zoom controls, chronological evidence feed, inspector panel, and comparison/analyst drawers.

| Cutoff in January 2026, UTC | Visible evidence | What the reviewer sees |
|---|---|---|
| 10th at 00:00 | E01, E02 | Discovery call, then Proposal. Outcome unavailable. |
| 14th at 08:00 | E01–E03 | The January 9 request for revised payment terms appears. |
| 19th at 09:00 | E01–E04 | The January 18 loss becomes visible. |

For event $e$ and cutoff $t$, both clocks must pass.

```math
V(t)=\lbrace e\mid t_{\mathrm{occurred}}(e)\le t \land t_{\mathrm{recorded}}(e)\le t\rbrace
```

```mermaid
flowchart LR
  A[Event occurred] --> C{Both times at or before cutoff?}
  B[Entry recorded] --> C
  C -->|Yes| D[Replay visible observations]
  C -->|No| E[Exclude event]
  D --> F[State and supporting event IDs]
  F --> G[Timeline and report]
```

Each field keeps its last visible nonblank value. Only a visible closing event resolves the outcome. Missing evidence stays unavailable. Peers come from the same import batch within ±10% of the visible amount. Their win rate requires at least two known closures.

[Side-by-side review](docs/media/comparison.png) · [January 10 investigation PDF](docs/release/D101.pdf) · [Scored example PDF](docs/release/IN00003.pdf)

## Revenue analytics

Start with a cohort, select a chart segment and inspect the underlying opportunities. The dashboard groups by first observation. Action Center ranks unresolved deals by follow-up date, inactivity, proposal status and missing information. Local notes have their own server timestamps and never overwrite CRM events.

![Revenue overview, chart inspection and pipeline filtering](docs/media/overview.gif)

With wins $W$, losses $L$, visible unresolved value $P$ and mean closed cycle in days $D$, the dashboard computes win rate and daily velocity.

```math
r=\frac{W}{W+L},\qquad v=\frac{P r}{D}
```

Velocity is an observed INR-per-day indicator. A missing denominator means the metric is unavailable.

### Evidence-linked analyst

Ask **Which opportunities have been inactive for 21 days?** Then ask **What about the South region?** Select a result to inspect its timeline. Local rules work without credentials. The full application accepts bounded analytical operations and runs parameterized SQL. An optional provider can classify a question or rank evidence. The server validates references and supplies numerical facts.

[Analyst recording](docs/media/analyst.gif) · [Action Center recording](docs/media/actions.gif) · [Interactive charts](docs/media/analytics.gif)

## Forecasting and scenarios

[Forecast](https://abhayjha07.github.io/dealtrace/#forecast) uses the month a win first becomes visible. It replays each forecast before adding that month's actual. After twelve months of initial history, the synthetic series supports **35 rolling forecasts** from January 2024 through November 2026.

| Method | MAE, ₹ Cr | RMSE, ₹ Cr | WAPE |
|---|---:|---:|---:|
| Previous month | 1.955 | 2.434 | 12.82% |
| Three-month mean | 2.106 | 2.548 | 13.81% |
| Same month last year | 3.154 | 4.580 | 20.68% |
| Weighted opening pipeline | 1.656 | 2.021 | **10.86%** |
| Fixed equal blend | 1.814 | 2.174 | 11.90% |

The weighted method led this replay. The displayed forecast keeps the predefined equal blend of weighted pipeline and recent average to avoid choosing a winner on the same months used to assess it.

### Forecast formulas and uncertainty

Let $P_t$ be opening pipeline and $B_t$ the value won during month $t$ from its opening deals. The weight is the trailing realization ratio for opening deals.

```math
\widehat R_t=P_t\frac{\sum_{i=1}^{6}B_{t-i}}{\sum_{i=1}^{6}P_{t-i}}
```

For signed errors $e_t$ and actuals $y_t$ across $n$ months, the errors are measured as follows.

```math
\mathrm{MAE}=\frac{\sum_t |e_t|}{n},\quad
\mathrm{RMSE}=\sqrt{\frac{\sum_t e_t^2}{n}},\quad
\mathrm{WAPE}=\frac{\sum_t |e_t|}{\sum_t y_t}
```

Zero months stay in the evaluation. WAPE is unavailable when total revenue is zero. The downside and upside use residual ranks from up to 18 prior errors. They carry no coverage guarantee.

[Scenarios](https://abhayjha07.github.io/dealtrace/#scenarios) lets you vary conversion, deal size, capacity, follow-up time, discounts and hiring cost. Compare named cases and export the assumptions. These are hypothetical calculations. The fictional backtest cannot establish commercial accuracy or causal effects.

[Forecast replay](docs/media/forecast.gif) · [Scenario recording](docs/media/scenarios.gif) · [Forecast PDF](docs/release/forecast.pdf)

## Model evaluation

| Dataset | ROC-AUC | Average precision | F1 | Balanced accuracy | Brier | Log loss |
|---|---:|---:|---:|---:|---:|---:|
| Generated India | 0.591 | 0.514 | 0.332 | 0.544 | 0.241 | 0.674 |
| Maven | 0.500 | 0.635 | 0.777 | 0.500 | 0.232 | 0.656 |
| Salvirt | 0.795 | 0.750 | 0.767 | 0.745 | 0.180 | 0.541 |

- **India** provides two clocks and known provenance for testing replay. The logistic model is eligible only for generated opportunities still unresolved at day 14, with that snapshot in 2026. Independent outcome noise limits ranking. Additional engagement features failed to improve discrimination consistently across days 7, 14 and 30. The original classifier stays in place.
- **Maven** is fictional. The constant prior had the best validation log loss. Predicting the common class produces a high F1 here despite zero ranking skill.
- **Salvirt** has 448 retrospective rows. Identical input profiles stayed together across folds. The repeated grouped evaluation lacks an independent temporal holdout. Neither external benchmark has the recording history needed for deal rewind.

```mermaid
flowchart LR
  A[Generated events] --> B[Open at day 14]
  B --> C[Temporal partitions]
  C --> D[Fit encoder on training data]
  D --> E[Compare four classifiers]
  E --> F[Validate and calibrate]
  F --> G[Evaluate known 2026 outcomes]
  F --> H[Checksummed local model]
  H --> I[Eligible replay and contributions]
```

For logistic score $z$ and fitted calibration parameters $a,b$, the served probability and Brier score are

```math
z=\beta_0+\beta^\top x,\qquad p=\frac{1}{1+\exp(-(az+b))},\qquad
\mathrm{Brier}=\frac{1}{n}\sum_{i=1}^{n}(p_i-y_i)^2
```

The public example for **IN00003** shows saved contributions. Live inference requires trusted local artifacts. A stronger evaluation needs real longitudinal CRM records with reliable entry times, repeated accounts, directed interactions and an unseen future cohort.

[Model Lab](https://abhayjha07.github.io/dealtrace/#model-lab) · [Full evaluation](docs/EVALUATION.md) · [Horizon study and benchmarks](docs/release/REPORT.md) · [Model PDF](docs/release/models.pdf)

## Architecture

```mermaid
flowchart LR
  UI[React and TypeScript] --> API[FastAPI]
  UI --> CH[ECharts]
  API --> S[History and analytics]
  API --> M[Local model inference]
  API --> Q[Evidence analyst]
  Q -. Optional ranking .-> L[Compatible LLM]
  Q --> S
  S --> DB[(PostgreSQL)]
  M --> DB
  API --> PDF[ReportLab]
```

The diagram describes the local application. The [public edition](docs/ENGINEERING.md#public-edition) replaces HTTP operations with in-browser calculations over a downloadable fictional fixture. It makes no provider calls and cannot write to a shared database.

```mermaid
erDiagram
    IMPORT_BATCHES ||--o{ OPPORTUNITIES : contains
    IMPORT_BATCHES ||--o{ DEAL_EVENTS : records
    OPPORTUNITIES ||--o{ DEAL_EVENTS : has
    OPPORTUNITIES ||--o| OPENING_PROFILES : describes
    DEAL_EVENTS ||--o{ OPENING_PROFILES : supports
    OPPORTUNITIES ||--o{ REVIEW_LOG : receives
```

- **app/** contains API routes, imports, replay, analytics, forecasting, training and reporting.
- **web/** contains the TypeScript client and public data adapter.
- **migrations/** versions the schema. **samples/** contains the four-deal fixture.
- **demo/** holds public fictional data. **tests/** and **docs/** contain checks, reports and recorded examples.

## Start locally

Use Python 3.14, Node.js 26 with npm and PostgreSQL 16 tools on PATH. Run as an ordinary user. On macOS with Homebrew, add `$(brew --prefix postgresql@16)/bin` to PATH.

```sh
git clone https://github.com/abhayjha07/dealtrace.git
cd dealtrace
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements-dev.txt
npm --prefix web ci
cp .env.example .env
./start.sh
```

Open [localhost:5173](http://localhost:5173) and select **Load demo**. The script starts a private PostgreSQL cluster, applies Alembic migrations and runs FastAPI and Vite. Stop the application with Ctrl-C. Use `./db.sh stop` to stop PostgreSQL.

For the full synthetic workspace, run the following once in a second terminal from the project root, then reload the browser.

```sh
. .venv/bin/activate
python -m app.prepare --fictional-only
```

This skips external downloads. See [optional training and provider setup](docs/ENGINEERING.md), [CSV contract](docs/ENGINEERING.md#csv-contract), [API examples](docs/ENGINEERING.md#try-the-api) and [Docker Compose](docs/ENGINEERING.md#optional-containers). Only configure a provider approved to handle visible CRM evidence.

## Testing

```sh
. .venv/bin/activate
alembic check
ruff check app migrations tests
ruff format --check app migrations tests
python -m pytest -q
python tests/publication.py
(cd web && npm run lint && npm test && npm run build && npm run demo)
```

The prepared workspace runs 46 backend tests and 20 frontend tests. [CI](.github/workflows/checks.yml) exercises a disposable PostgreSQL instance, production and static demo builds, Ruff, Oxlint, Prettier, and Playwright checks in Chromium.

## License and attribution

The author has not selected a software license. Public visibility alone grants no general redistribution license. Third-party materials retain their own terms.

[Maven Analytics](https://mavenanalytics.io/data-playground/crm-sales-opportunities) labels its fictional CRM dataset Public Domain. [Marko Bohanec / Salvirt, B2B Sales data](https://huggingface.co/datasets/markobo/B2B_Sales_data) is licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Offline preparation normalizes missing values and delimiters. This repository includes aggregate findings, with no raw benchmark rows or trained estimators. See [provenance](docs/ENGINEERING.md#sources-and-rights), [font license](docs/bitstream-vera-license.txt) and [browser dependency notices](https://abhayjha07.github.io/dealtrace/notices.txt).
