# Model training and evaluation

The Selected row follows validation log loss. India includes sigmoid calibration. Salvirt combines out-of-fold predictions from three runs. Interpret these separately. See [eligibility and feature definitions](ENGINEERING.md#evaluation-contract) for exclusions, uncertainty and feature definitions.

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

The fitted model applies sigmoid calibration to the logistic score. The Brier score measures the mean squared probability error.

```math
z=\beta_0+\beta^\top x,\qquad p=\frac{1}{1+\exp(-(az+b))},\qquad
\mathrm{Brier}=\frac{1}{n}\sum_{i=1}^{n}(p_i-y_i)^2
```

## India · 987d82aa69b0

Unique fictional accounts. Day 14 after opening entry. Fit labels through 2024, validate and calibrate on 2025 snapshots closed by year end, evaluate 2026 closed snapshots.

Evaluated coverage 18.68% of 10,000 rows. Positive share 44.16%.

|Model|ROC-AUC|PR-AUC|Avg precision|Precision|Recall|F1|Balanced|Brier|Log loss|ECE|
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
|Prior|0.5000|0.7208|0.4416|0.0000|0.0000|0.0000|0.5000|0.2466|0.6864|0.0040|
|Logistic|0.5914|0.5128|0.5139|0.5298|0.3879|0.4479|0.5578|0.2413|0.6755|0.0226|
|Forest|0.5716|0.4923|0.4934|0.5065|0.3285|0.3985|0.5377|0.2437|0.6806|0.0179|
|Boost|0.5891|0.5088|0.5099|0.5458|0.3467|0.4240|0.5592|0.2414|0.6758|0.0190|
|Selected|0.5914|0.5128|0.5139|0.5587|0.2364|0.3322|0.5444|0.2408|0.6744|0.0163|

Selected confusion matrix by actual row and predicted column, negatives first, is `[[889, 154], [630, 195]]`.

Artifact SHA-256 `5418baa8e7506a6d3aabd777cfe6946cb754756c60d660e225081c0c29f70858`.

India bootstrap 95% ROC-AUC interval 0.5658–0.6161.

|Segment|Evaluated predictions|Brier|
|---|---:|---:|
|Energy|318|0.2497|
|Healthcare|325|0.2354|
|Logistics|299|0.2489|
|Manufacturing|282|0.2307|
|Retail|324|0.2407|
|Technology|320|0.2388|

## Maven · 21126ef29a89

Fictional account hash groups 0–2 closed before May 2017, group 3 engaged May–August and closed before September, group 4 engaged September onward. Retrospective attributes lack recording times.

Evaluated coverage 3.83% of 8,800 rows. Positive share 63.50%.

|Model|ROC-AUC|PR-AUC|Avg precision|Precision|Recall|F1|Balanced|Brier|Log loss|ECE|
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
|Prior|0.5000|0.8175|0.6350|0.6350|1.0000|0.7768|0.5000|0.2319|0.6565|0.0102|
|Logistic|0.5074|0.6451|0.6497|0.6347|0.9907|0.7737|0.4994|0.2354|0.6640|0.0497|
|Forest|0.5135|0.6595|0.6640|0.6350|1.0000|0.7768|0.5000|0.2321|0.6566|0.0635|
|Boost|0.4771|0.6332|0.6339|0.6266|0.9252|0.7472|0.4829|0.2420|0.6803|0.0822|
|Selected|0.5000|0.8175|0.6350|0.6350|1.0000|0.7768|0.5000|0.2319|0.6565|0.0102|

Selected confusion matrix by actual row and predicted column, negatives first, is `[[0, 123], [0, 214]]`.

Artifact SHA-256 `1f207c71c7199b71fa8625811827583cae559a831e1e6e0dbb4815dc9c8e8310`.

|Segment|Evaluated predictions|Brier|
|---|---:|---:|
|GTK 500|1|0.4163|
|GTX Basic|70|0.2420|
|GTX Plus Basic|55|0.2368|
|GTX Plus Pro|45|0.2227|
|GTX Pro|57|0.2431|
|MG Advanced|58|0.2210|
|MG Special|51|0.2170|

## Salvirt · c54fed17d35f

Retrospective only. Three repeated five-fold grouped runs, three folds fit, one validation, one test. Identical input profiles grouped. No account ID, chronology or independent holdout.

Evaluated coverage 100.00% of 448 rows. Positive share 50.67%.

|Model|ROC-AUC|PR-AUC|Avg precision|Precision|Recall|F1|Balanced|Brier|Log loss|ECE|
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
|Prior|0.4986|0.6049|0.5060|0.5067|1.0000|0.6726|0.5000|0.2500|0.6931|0.0000|
|Logistic|0.8039|0.7612|0.7613|0.7204|0.8209|0.7673|0.7468|0.1763|0.5318|0.0392|
|Forest|0.8018|0.7507|0.7508|0.7203|0.8473|0.7787|0.7547|0.1812|0.5455|0.0789|
|Boost|0.7999|0.7613|0.7610|0.7189|0.8223|0.7671|0.7460|0.1776|0.5342|0.0336|
|Selected|0.7949|0.7503|0.7504|0.7168|0.8253|0.7672|0.7452|0.1796|0.5407|0.0445|

Selected confusion matrix by actual row and predicted column, negatives first, is `[[441, 222], [119, 562]]`.

Artifact SHA-256 `7035a164c33854c707173a7494fccb43dac677551e2a65d339ea0c32dd0bae23`.

|Segment|Evaluated predictions|Brier|
|---|---:|---:|
|Product A|201|0.1643|
|Product B|366|0.2151|
|Product C|108|0.2221|
|Product D|423|0.1588|
|Product E|36|0.2059|
|Product F|66|0.2171|
|Product G|9|0.2169|
|Product H|66|0.1214|
|Product I|21|0.1742|
|Product J|12|0.0406|
|Product K|6|0.0672|
|Product L|3|0.0520|
|Product N|24|0.0835|
|Product P|3|0.0372|

## Exploratory horizon comparison

The [saved experiment](release/horizons.json) contains ROC-AUC, average precision, PR area, precision, recall, F1, balanced accuracy, calibration bins and error, Brier, log loss, confusion matrices, validation thresholds, bootstrap intervals and industry Brier scores.

Each horizon starts at the recorded opening. Both event clocks must pass by that horizon. A visible closure removes eligibility. Development labels require a subsequent close recorded by the end of the snapshot year. This also excludes later-entered outcomes that actually happened by the snapshot. That last rule is for scoring only. Never use it to filter an online queue. A snapshot can move into a different year as the horizon increases, so the samples differ. The target is eventual win among deals with known outcomes in the evaluation population.

|Day|Visible closures excluded|Additional late closures excluded|Unresolved by year end|Train / tune / assess|Original LR AUC|Extended LR AUC (95% interval)|Balanced LR|Boost|
|---:|---:|---:|---:|---|---:|---|---:|---:|
|7|0|0|1,703|1,948 / 1,938 / 1,948|.580|.576 (.549–.601)|.576|.575|
|14|3|0|1,569|1,947 / 1,978 / 1,995|.595|.586 (.560–.612)|.586|.585|
|30|146|29|1,231|1,895 / 2,029 / 2,044|.614|.613 (.587–.639)|.613|.611|

2023 training, 2024 candidate calibration and balanced-accuracy threshold selection, 2025 exploratory assessment. The study excluded 2026 from SQL. The 2025 observations had previously informed the incumbent. They are development evidence only. All prior AUCs were .500. Main classification metrics use 0.5. The adjusted balanced accuracy uses the 2024 threshold. Each interval resamples 2025 predictions 200 times and excludes retraining uncertainty.

Extension features include contact density at a fixed horizon, coarse gaps, recency, half-window momentum, current stage and elapsed stage weeks, distinct activity descriptions, revision and late-entry counts, rep identity and missingness. Unknown categories have an explicit level. A missing gap uses a sentinel. One-hot encoding is fitted on training only. Directional customer response times cannot be reconstructed from undirected activity. Repeated-account conversion is unsupported. Rep identity is not historical conversion. Cohort-relative amounts, stage-duration normalization and timed rep priors remain untested. These need a sufficiently supported past-only risk set. The generator uses an unobserved fit and an independent Gaussian shock of scale 1.8 at close. A higher-capacity learner cannot observe this draw. Day-30 extended log loss improved .669 to .664, with overlapping ranking intervals. No additional boosting dependency or classifier promotion was justified.

The retained India logistic model (987d82aa69b0) has AUC .591 (.566–.616), F1 .332, balanced accuracy .544 and ECE .016. Calibration does not confer strong discrimination. Maven selected a prior with .500 AUC. Salvirt's .795 AUC and .745 balanced accuracy use repeated grouped validation with no independent temporal holdout. Neither benchmark supplies dated activity suitable for replay.
