# Phase 4 release review · 15 December 2026

**Decision**　Ready for a single-user demonstration on this Mac. The score is unsuitable for consequential decisions. Shared hosting would require the controls in [Engineering](../ENGINEERING.md).

## What changed

|Observed problem|Change and evidence|
|---|---|
|A full comparison for IN00003 returned 118,793 bytes for 632 peers.|The browser now asks for 25 at a time. Window counts preserve whole-cohort totals. Pages remain ordered by known wins and ID. Out-of-range pages preserve totals. The legacy route still returns all rows without size. [Second page](peers.png)|
|Historical search repeatedly rebuilt a snapshot for totals and facets.|The query now shares the snapshot. See the measurements below.|
|The original interface had one saved view, little guidance and JSON-only investigations.|Named, batch-specific views, a skippable fictional tour, keyboard palette, historical playback preview, separate report formats and scoped review history. [Before](before.png) · [After](overview.png) · [Dark](dark.png) · [Earlier investigation](before-autopsy.png) · [Rewind](autopsy.png)|
|Keyboard Enter could activate the old navigation button on dialog dismissal. A hidden chart could attempt a zero-sized Sankey transform.|Prevent the extra default activation and ignore hidden or unchanged resize events. Reran the original navigation suite and keyboard test.|
|Action retry could change a historical cutoff. New notes could disappear after navigating back to a stale workspace time.|Retry reuses the original scope. Successful writes refresh the shell. The server assigns record time. A disposable restore verified creation, reload, completion and historical exclusion. [Queue](actions.png) · [Review](review.png) · [Phone](actions-mobile.png)|
|Opening cohorts alone could not explain pipeline change or booking timing.|Compare the open set at two boundaries, review changed IDs, replay monthly forecasts and inspect individual recorded wins. [Forecast](forecast.png) · [Phone](forecast-mobile.png) · [Scenarios](scenarios.png) · [Phone](scenarios-mobile.png)|
|The analyst's fixed threshold missed explicit time windows. Its provider state was unclear.|Bounded follow-ups, date and region filters, requested idle days, closed-cycle comparisons and inspectable sources. Provider checks use a synthetic question. [Conversation](analyst.png) · [Provider](provider.png) · [Mobile conversation](analyst-mobile.png)|
|Exports could require manual assembly or present current data at a historical cutoff.|Reuse selected snapshots. Escape literal PDF content and neutralize spreadsheet formula prefixes. [Filtered records](records.png) · [Lab](lab.png) · [Investigation](D101.pdf) · [Scored deal](IN00003.pdf) · [Forecast](forecast.pdf) · [Evaluation](models.pdf)|

## Prediction study

The [saved experiment](horizons.json) contains ROC-AUC, average precision, PR area, precision, recall, F1, balanced accuracy, calibration bins and error, Brier, log loss, confusion matrices, validation thresholds, bootstrap intervals and industry Brier scores. The [existing evaluation](../EVALUATION.md) remains the reference. No acquisition, training or generator run was repeated during recovery.

Each horizon starts at the recorded opening. Both event clocks must pass by that horizon. A visible closure removes eligibility. Development labels require a subsequent close recorded by the end of the snapshot year. This also excludes later-entered outcomes that actually happened by the snapshot. That last rule is for scoring only. Never use it to filter an online queue. A snapshot can move into a different year as the horizon increases, so the samples differ. These are eventual known outcomes among selected resolved deals, not probabilities of winning within N days.

|Day|Visible closures excluded|Additional late closures excluded|Unresolved by year end|Train / tune / assess|Original LR AUC|Extended LR AUC (95% interval)|Balanced LR|Boost|
|---:|---:|---:|---:|---|---:|---|---:|---:|
|7|0|0|1,703|1,948 / 1,938 / 1,948|.580|.576 (.549–.601)|.576|.575|
|14|3|0|1,569|1,947 / 1,978 / 1,995|.595|.586 (.560–.612)|.586|.585|
|30|146|29|1,231|1,895 / 2,029 / 2,044|.614|.613 (.587–.639)|.613|.611|

2023 training, 2024 candidate calibration and balanced-accuracy threshold selection, 2025 exploratory assessment. The study excluded 2026 from SQL. The 2025 observations had previously informed the incumbent. They are development evidence only. All prior AUCs were .500. Main classification metrics use 0.5. The adjusted balanced accuracy uses the 2024 threshold. Each interval resamples 2025 predictions 200 times and excludes retraining uncertainty.

Extension features include contact density at a fixed horizon, coarse gaps, recency, half-window momentum, current stage and elapsed stage weeks, distinct activity descriptions, revision and late-entry counts, rep identity and missingness. Unknown categories have an explicit level. A missing gap uses a sentinel. One-hot encoding is fitted on training only. Directional customer response times cannot be reconstructed from undirected activity. Repeated-account conversion is unsupported. Rep identity is not historical conversion. Cohort-relative amounts, stage-duration normalization and timed rep priors remain untested. These need a sufficiently supported past-only risk set. The generator uses an unobserved fit and an independent Gaussian shock of scale 1.8 at close. A higher-capacity learner cannot observe this draw. Day-30 extended log loss improved .669 to .664, with overlapping ranking intervals. No additional boosting dependency or classifier promotion was justified.

The retained India logistic model (987d82aa69b0) has AUC .591 (.566–.616), F1 .332, balanced accuracy .544 and ECE .016. Calibration does not confer strong discrimination. Maven selected a prior with .500 AUC. Salvirt's .795 AUC and .745 balanced accuracy use repeated grouped validation with no independent temporal holdout. Neither benchmark supplies dated activity suitable for replay.

Additional screening found the [Olist marketing funnel](https://www.kaggle.com/datasets/olistbr/marketing-funnel-olist) with 8,000 leads, initial contact and won-deal information, CC BY-NC-SA 4.0. It lacks a complete timestamped won/lost activity ledger and the noncommercial terms limit reuse. [SourceX sales histories](https://sourcex.si/datasets/sales-crm-histories) required access arrangements. No verified reusable event-time and recording-time dataset was added.

## Revenue replay

[Recorded results](forecast.json) cover 35 rolling origins from January 2024 through November 2026 after twelve months of history. All amounts below are INR crore. Each method uses the same months, including zeros. MAE averages absolute errors. RMSE takes the square root of mean squared error. WAPE divides summed absolute errors by total actual value and is unavailable for zero total actuals.

|Method|MAE|RMSE|WAPE|
|---|---:|---:|---:|
|Previous month|1.955|2.434|12.82%|
|Three-month mean|2.106|2.548|13.81%|
|Same month last year|3.154|4.580|20.68%|
|Weighted opening pipeline|1.656|2.021|10.86%|
|Fixed equal blend|1.814|2.174|11.90%|

The weighted method led this retrospective sample. The workspace retains the fixed blend to avoid selecting and evaluating the best historical method on the same observations. December's fictional projection is ₹15.57 Cr from ₹16.39 Cr weighted and ₹14.75 Cr moving average. The empirical range is ₹12.82–18.43 Cr. No December actual is available. See [formulas](../ENGINEERING.md).

## Performance

Local Uvicorn, private PostgreSQL and HTTPX over loopback. One warm-up then 30 timed calls per route using a reused client. Four workers issued 56 mixed requests over the original seven routes only. Inclusive interpolated percentiles, milliseconds. Fixed snapshot 2026-12-15 UTC except D101 on January 10. [Baseline](baseline.json) · [After](after.json) · [Navigation](navigation.json)

|Workload|Before median / p95|After median / p95|
|---|---:|---:|
|Search|5.35 / 6.52|4.36 / 4.86|
|D101 timeline|0.84 / 1.14|0.75 / 0.94|
|Warm inference|4.16 / 4.88|3.13 / 3.52|
|Analytics|133.62 / 135.86|132.27 / 134.98|
|Historical list|68.41 / 70.22|49.99 / 51.16|
|Full comparisons|55.69 / 57.30|54.88 / 56.98|
|Filtered page|53.27 / 54.13|52.29 / 53.66|
|Four workers|56.79 / 144.35|52.60 / 143.21|
|25 peers|—|49.48 / 51.72|
|Forecast|—|50.43 / 63.02|
|Action Center|—|66.52 / 68.44|

The new peer page was 4,757 bytes, down 96%. Aggregation still dominates latency. Stable paging bounds the DOM without virtualization. Existing batch and deal history indexes remain. The review lookup adds an opportunity/time/ID index. No cross-cutoff cache was added. The model loader retains two checksum-keyed entries. Small timing changes may be local noise. The initial JavaScript entry changed from 894.5 kB (294.51 gzip) to 279.23 kB (88.61 gzip). Charts load separately at 623.11 kB (209.29 gzip) and are needed on Overview. Total chart-page code did not shrink.

Chromium with Vite, fresh 1440 × 970 page, first visible KPIs 477.5 ms before and 372.3 ms after, first canvas 651.3 ms after. Single observations include startup and exclude final paint. Across 35 D101 / generated Overview round trips, discard five warmups. Investigation to visible comparison took 59.6 / 63.1 ms and return including dataset selection to KPIs and canvas took 207.0 / 220.1 ms. Forced-GC JS heap after cycles 5, 15, 25 and 35 was 13.85, 14.76, 14.93 and 15.00 MB. This is a short retention check. It cannot establish absence of leaks or predict RSS.

## V2 independent release review

The preceding benchmarks and gallery describe earlier checkpoints. [Current walkthroughs](../TOUR.md) show the release interface.

| Check | Earlier observation | V2 review |
| --- | ---: | ---: |
| Search median | 5.35 ms | 4.71 ms |
| Historical list median | 68.41 ms | 53.63 ms |
| Timeline median | 0.84 ms | 0.93 ms |
| Analytics median | 133.62 ms | 152.55 ms |
| Full peer response | 118,793 bytes | 118,793 bytes |
| Browser peer page | Full response | 4,757 bytes |

[Baseline](baseline.json) and [current readings](v2-load.json) are local observations under different loads. The API check makes 30 warm requests per route. The larger metrics response includes separate open and closed stage totals. The [navigation run](navigation.json) observed 497 ms to first KPIs including dismissal, 786 ms to first canvas and 17.5 to 18.6 MB of forced-GC heap over cycles 5–35. These figures are descriptive.

The review removed a stale snapshot fallback during rewind. A held response now leaves the evidence area empty and the UTC control usable. Tests check visible records, keyboard focus on E02, historical exports, asynchronous races, failed imports and the recording boundary. The browser checks also read rendered canvas labels and test the accessible table.

Local verification covered 46 Python tests, 20 frontend tests, PostgreSQL migrations, production and static builds, and both tours across nine widths in three browser engines. The regular workspace sweeps include an additional 1366px check. The release retains the existing classifier and forecast ledger. No new holdout or causal estimate was produced.
