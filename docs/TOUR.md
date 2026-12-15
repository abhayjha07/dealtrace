# Recorded walkthroughs

[Live demo](https://abhayjha07.github.io/dealtrace/) · [Installation](../README.md#start-locally) · [Technical review](release/REPORT.md)

These recordings use the local application against an isolated PostgreSQL copy with fictional records. The public edition is read-only.

## Overview and pipeline

Start from opening-vs-realized revenue cohorts with immature recent cohorts marked, toggle open/all/closed stage distributions by count or INR value, and drill into underlying records while preserving filters.

![Overview and stage filter](media/overview.gif)

## Deal Autopsy

D101 starts in Proposal. A late payment-terms note appears before the closing record.

![January 10 through January 19](media/rewind.gif)

[Current view](media/autopsy.png) · [Historical cutoff](media/rewind.png) · [Side by side](media/comparison.png) · [A4 report](release/D101-1.png)

## Analytics

Switch the chart to a table and drill into the selected industry.

![Analysis to underlying evidence](media/analytics.gif)

## Forecast

Select a replay month, inspect realized revenue, then compare the five methods.

![Monthly forecast replay](media/forecast.gif)

## Scenarios

Adjust conversion, deal size and discount. Each sensitivity bar isolates one assumption.

![Changing assumptions](media/scenarios.gif)

## Analyst

Ask about inactivity and narrow the answer to the South region. The result links to the cited deal.

![Rules-based conversation](media/analyst.gif)

## Model Lab

Compare the three studies, then inspect calibration, confusion counts and permutation importance.

![Model evaluation](media/models.gif)

## Action Center

The local edition supports writing and reviewing follow-ups. This recording uses a disposable database.

![Fictional follow-up](media/actions.gif)

## Still images

[Overview](media/overview.png) · [Pipeline](media/pipeline.png) · [Analytics](media/analytics.png) · [Forecast](media/forecast.png) · [Scenario result](media/scenario-result.png) · [Review queue](media/actions.png) · [Review form](media/follow-up.png) · [Conversation](media/analyst.png) · [Model Lab](media/models.png) · [Data sources](media/sources.png) · [Dark theme](media/dark.png) · [Mobile](media/mobile.png)

[Deployed desktop](media/public-1440.png) · [Deployed mobile](media/public-390.png)
