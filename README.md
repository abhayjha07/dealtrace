# DealTrace

DealTrace helps sales operations teams investigate lost deals. Rewind an opportunity to a specific time and inspect the CRM evidence the team could have seen then.

[**Live demo**](https://abhayjha07.github.io/dealtrace/) · [Run locally](#start-locally) · [Walkthroughs](docs/TOUR.md) · [Engineering guide](docs/ENGINEERING.md)

![Guided investigation of the ₹12 lakh Lotus Logistics deal](docs/media/investigation.gif)

The browser demo includes 10,004 fictional opportunities and 77,322 events. Choose **Investigate a ₹12 lakh deal** to replay Lotus Logistics, or open the Help Center to start the product tour. The local edition adds CSV imports, saved follow-up reviews, live model inference and custom reports.

## Historical evidence

Lotus Logistics raised payment terms on January 9, 2026. The CRM entry arrived January 14. A January 10 review shows only the discovery call and proposal. The January 18 loss becomes visible when its closing entry arrives January 19 at 09:00 UTC.

```math
V(t)=\lbrace e\mid t_{\mathrm{occurred}}(e)\le t \land t_{\mathrm{recorded}}(e)\le t\rbrace
```

The last visible nonblank observation supplies each field and its supporting event ID. The outcome stays unavailable until a closing event is visible. Peer comparisons use the same batch and a visible amount within ±10%.

[January 10 evidence PDF](docs/release/D101.pdf) · [Historical rewind recording](docs/media/rewind.gif) · [API examples and CSV contract](docs/ENGINEERING.md#try-the-api)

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

FastAPI and PostgreSQL reconstruct historical state and calculate metrics. The React client displays that state in ECharts, Deal Autopsy and forecast workspaces. The static edition performs replay in the browser using a downloadable fictional fixture. It is read-only and includes fixed sample PDFs and one saved prediction. The local edition assumes a single trusted operator.

[Storage and schema](docs/ENGINEERING.md#architecture-and-storage) · [Public build](docs/ENGINEERING.md#public-edition) · [Interactive analytics](docs/media/analytics.gif)

## Evaluation and forecasting

The India model uses observations visible at day 14 for unresolved generated opportunities. Training, validation and calibration precede the evaluated 2026 outcomes. The selected logistic model reached **0.591 ROC-AUC** on that synthetic test set. Maven's selected constant prior scored **0.500**, and Salvirt scored **0.795** under repeated grouped validation without a temporal holdout. These studies measure different populations.

The forecast assigns wins to their first visible month. Across 35 rolling months from January 2024 through November 2026, the weighted opening pipeline achieved **10.86% WAPE** and ₹1.656 Cr MAE. The displayed fixed blend achieved **11.90% WAPE** and ₹1.814 Cr MAE. Its empirical error band has no guaranteed coverage. Scenarios show the arithmetic consequences of chosen assumptions.

In the local API benchmark, historical search took 53.63 ms at the median and a 25-peer response was 4,757 bytes. See the [workload and baseline](docs/ENGINEERING.md#performance-and-regression-checks).

[Model methods and results](docs/EVALUATION.md) · [Forecast formulas](docs/ENGINEERING.md#planning-and-review-rules) · [Forecast replay](docs/media/forecast.gif) · [Scenario recording](docs/media/scenarios.gif)

## Start locally

Use Python 3.14, Node.js 26 with npm and PostgreSQL 16 tools on PATH. Run as an ordinary user. On macOS with Homebrew, add `$(brew --prefix postgresql@16)/bin` to PATH.

```sh
git clone https://github.com/abhayjha07/dealtrace.git
cd dealtrace
python3.14 -m venv .venv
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

CI adds PostgreSQL-backed browser tests for imports, delayed evidence and the public desktop and mobile flows. Two model tests require prepared local artifacts. See [browser checks and benchmarks](docs/ENGINEERING.md#performance-and-regression-checks) and [CI](.github/workflows/checks.yml).

## License and attribution

The author has not selected a software license. Public visibility alone grants no general redistribution license. Third-party materials retain their own terms.

[Maven Analytics](https://mavenanalytics.io/data-playground/crm-sales-opportunities) labels its fictional CRM dataset Public Domain. [Marko Bohanec / Salvirt, B2B Sales data](https://huggingface.co/datasets/markobo/B2B_Sales_data) is licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Offline preparation normalizes missing values and delimiters. This repository includes aggregate findings, with no raw benchmark rows or trained estimators. See [provenance](docs/ENGINEERING.md#sources-and-rights), [font license](docs/bitstream-vera-license.txt) and [browser dependency notices](https://abhayjha07.github.io/dealtrace/notices.txt).
