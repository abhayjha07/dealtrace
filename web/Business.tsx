import { Explain } from "./Help";
import { download } from "./Investigation";
import { growth, csvCell, comparable, quarterDelta } from "./numbers.ts";
import { useEffect, useMemo, useRef, useState } from "react";
import { api, stamp, useData } from "./api";
import { Plot, Sparkline } from "./Visual";
import { Saved } from "./Saved";
import { SlideDrawer } from "./Analysis";
import { compactCurrency, exactINR, formatPct, formatDays } from "./format";
import {
  RotateCcw,
  SlidersHorizontal,
  ArrowUpRight,
  Columns3,
  Download,
  Search,
  AlertCircle,
  TrendingUp,
  Clock,
  Activity,
  CheckSquare,
} from "lucide-react";
import { Assistant } from "./Assistant";

export const INDIA =
    "d225d7f77358f30899dafbdf40b2ed5f50d3d64d533fb0912c970017352ce8bd",
  DEMO = "70bb0338bf012791539360b5368a66b81498c615a71109894757b23d59e61105";

export type Sources = {
  history: {
    id: string;
    imported_at: string;
    is_demo: boolean;
    events: number;
    deals: number;
  }[];
  quality: Record<
    string,
    {
      license: string;
      rows: number;
      duplicates: number;
      sha: string;
      missing: Record<string, number>;
    }
  >;
};

export function label(id: string) {
  return id === INDIA
    ? "India · Generated"
    : id === DEMO
      ? "Original · Fictional"
      : "Import · " + id.slice(0, 8);
}

export function Catalog({
  sources,
  load,
  upload,
}: {
  sources: Sources;
  load: () => void;
  upload: () => void;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="row-between">
        <div>
          <h1>Data Sources & Lineage</h1>
          <p className="muted">
            Verified CRM import batches and offline benchmark datasets
          </p>
        </div>
        <div className="row-inline">
          <button type="button" onClick={load}>
            Load demo
          </button>
          <button type="button" className="primary" onClick={upload}>
            Import CSV
          </button>
        </div>
      </div>

      <section className="card">
        <div className="card-header">
          <h2>Import History · INR Ledger</h2>
          <span className="pill tnum">{sources.history.length} batches</span>
        </div>
        <div className="table-wrap">
          <table className="data-grid">
            <thead>
              <tr>
                <th>Batch</th>
                <th>Recorded (UTC)</th>
                <th>Opportunities</th>
                <th>Events</th>
                <th>SHA-256 Fingerprint</th>
              </tr>
            </thead>
            <tbody>
              {sources.history.map((b) => (
                <tr key={b.id}>
                  <td>
                    <strong>{label(b.id)}</strong>{" "}
                    {b.is_demo && <span className="pill">demo</span>}
                  </td>
                  <td className="tnum">{stamp(b.imported_at)}</td>
                  <td className="tnum">{b.deals.toLocaleString()}</td>
                  <td className="tnum">{(b.events ?? 0).toLocaleString()}</td>
                  <td className="mono" title={b.id}>
                    {b.id.slice(0, 16)}…
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div>
        <h2>Prepared Benchmark Datasets</h2>
        <p className="muted" style={{ marginTop: 4 }}>
          Public snapshots remain isolated for Model Lab evaluation and never
          mix with the INR ledger.
        </p>
      </div>

      <div className="plots-grid">
        {Object.entries(sources.quality).map(([k, s]) => (
          <section className="card" key={k}>
            <div className="card-header">
              <h2>
                {k} · {s.rows.toLocaleString()} records
              </h2>
              <span className="pill">{s.duplicates} duplicates</span>
            </div>
            <p className="muted" style={{ marginBottom: 10 }}>
              {s.license}
            </p>
            {k !== "India" && (
              <a
                href={
                  k === "Maven"
                    ? "https://mavenanalytics.io/data-playground/crm-sales-opportunities"
                    : "https://huggingface.co/datasets/markobo/B2B_Sales_data"
                }
                target="_blank"
                rel="noreferrer"
              >
                {k === "Maven" ? "Maven Analytics" : "Marko Bohanec · Salvirt"}{" "}
                <ArrowUpRight />
              </a>
            )}
            <details style={{ marginTop: 12 }}>
              <summary>Quality & SHA-256 Lineage</summary>
              <p
                className="mono"
                style={{ marginTop: 8, wordBreak: "break-all" }}
              >
                SHA-256: {s.sha}
              </p>
              <div style={{ marginTop: 8, display: "grid", gap: 4 }}>
                {Object.entries(s.missing).map(([col, v]) => (
                  <div
                    key={col}
                    className="row-between"
                    style={{ fontSize: 12.5 }}
                  >
                    <span>{col}</span>
                    <span className="muted tnum">{v} missing</span>
                  </div>
                ))}
              </div>
            </details>
          </section>
        ))}
      </div>
    </div>
  );
}

export type Scope = Record<string, string | number | boolean>;

type Group = {
  label: string;
  n: number;
  known: number;
  wins: number;
  closed_value: number | null;
  active: number | null;
  pipeline: number | null;
  revenue: number | null;
  average: number | null;
  median: number | null;
  cycle: number | null;
  median_cycle: number | null;
  stalled: number;
  missing: number;
  biggest: number | null;
  latest: string;
};

type Row = {
  id: string;
  name: string | null;
  amount: number | null;
  stage: string | null;
  industry?: string | null;
  product?: string | null;
  channel?: string | null;
  region?: string | null;
  rep?: string | null;
  idle: number;
  opened: string;
  touched?: string;
  total: number;
  outcome: string | null;
  missing?: boolean;
};

const dims = [
  "industry",
  "product",
  "rep",
  "team",
  "region",
  "channel",
  "stage",
];

type ColKey =
  | "stage"
  | "outcome"
  | "amount"
  | "opened"
  | "idle"
  | "rep"
  | "industry"
  | "channel"
  | "region";

const ALL_COLS: {
  key: ColKey;
  label: string;
  sortKey?: string;
  defaultOn: boolean;
}[] = [
  { key: "stage", label: "Stage", sortKey: "stage", defaultOn: true },
  { key: "outcome", label: "Outcome", defaultOn: true },
  { key: "amount", label: "Amount", sortKey: "amount", defaultOn: true },
  { key: "opened", label: "Opened", sortKey: "opened", defaultOn: true },
  { key: "idle", label: "Idle", sortKey: "idle", defaultOn: true },
  { key: "rep", label: "Owner", defaultOn: true },
  { key: "industry", label: "Industry", defaultOn: false },
  { key: "channel", label: "Channel", defaultOn: false },
  { key: "region", label: "Region", defaultOn: false },
];

export function Business({
  page,
  batch,
  scope,
  update,
  inspect,
  go,
  at,
  historical,
}: {
  page: string;
  batch: string;
  scope: Scope;
  update: (s: Scope) => void;
  inspect: (id: string) => void;
  go: (page: string) => void;
  at: string;
  historical: boolean;
}) {
  const [exportError, setExportError] = useState("");
  const [exporting, setExporting] = useState(false);
  const [moreFilters, setMoreFilters] = useState(false);
  const [refresh, retry] = useState(0);

  // Overview hero chart & pipeline toggle states
  const [revMode, setRevMode] = useState<"cohort" | "realized">("cohort");
  const [mixPop, setMixPop] = useState<"open" | "all" | "closed">("open");
  const [mixMetric, setMixMetric] = useState<"count" | "value">("count");

  // Opportunities grid state
  const [visibleCols, setVisibleCols] = useState<Record<ColKey, boolean>>(
    () =>
      Object.fromEntries(ALL_COLS.map((c) => [c.key, c.defaultOn])) as Record<
        ColKey,
        boolean
      >,
  );
  const [colMenuOpen, setColMenuOpen] = useState(false);
  const [colWidths, setColWidths] = useState<Record<string, number>>({});
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [previewDeal, setPreviewDeal] = useState<Row | null>(null);
  const [focusedRowIdx, setFocusedRowIdx] = useState(-1);

  const rangeInvalid = useMemo(() => {
    if (scope.start && scope.end && String(scope.start) > String(scope.end)) {
      return "Start date must be on or before end date.";
    }
    if (
      scope.minimum &&
      scope.maximum !== undefined &&
      scope.maximum !== "" &&
      Number(scope.maximum) < Number(scope.minimum)
    ) {
      return "Maximum INR amount must be greater than or equal to minimum.";
    }
    return "";
  }, [scope.start, scope.end, scope.minimum, scope.maximum]);

  const body = JSON.stringify({
    ...scope,
    batch,
    as_of: at,
    ...(scope.start && scope.end && String(scope.start) > String(scope.end)
      ? { start: undefined, end: undefined }
      : {}),
  });

  const [response, setResponse] = useState<{
    body: string;
    stats: Record<string, Group[]>;
    rows: Row[];
  }>();
  const [error, setError] = useState("");

  useEffect(() => {
    if (rangeInvalid) return;
    const c = new AbortController();
    const fire = (records: boolean) =>
      api("/metrics?records=" + records, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: c.signal,
        body,
      });
    setError("");
    const timer = setTimeout(
      () =>
        Promise.all([
          fire(false),
          ["Overview", "Opportunities"].includes(page)
            ? fire(true)
            : Promise.resolve([]),
        ])
          .then(([stats, rows]) => {
            if (!c.signal.aborted) setResponse({ body, stats, rows });
          })
          .catch((e) => {
            if (!c.signal.aborted) setError(e.message);
          }),
      scope.q ? 140 : 0,
    );
    return () => {
      clearTimeout(timer);
      c.abort();
    };
  }, [body, refresh, page, rangeInvalid]);

  // Also fetch Forecast summary & Movement for Overview intelligence when on India/Overview
  const { data: forecastData } = useData<{
    forecast?: {
      expected: number;
      low?: number;
      high?: number;
      month: string;
      weight: number;
    };
    history?: { month: string; actual: number; expected?: number }[];
    unavailable?: string;
  }>(
    page === "Overview" &&
      batch === INDIA &&
      !Object.keys(scope).some(
        (k) =>
          !["page", "page_size", "descending", "sort"].includes(k) && scope[k],
      )
      ? `/forecast?batch=${encodeURIComponent(batch)}&as_of=${encodeURIComponent(at)}`
      : "",
  );

  const [movementData, setMovementData] = useState<
    { previous: string; stage: string; n: number }[]
  >([]);
  useEffect(() => {
    if (page !== "Overview" || rangeInvalid) return;
    const c = new AbortController();
    api("/movement", {
      method: "POST",
      signal: c.signal,
      headers: { "Content-Type": "application/json" },
      body,
    })
      .then((res) => {
        if (!c.signal.aborted && Array.isArray(res)) setMovementData(res);
      })
      .catch(() => {});
    return () => c.abort();
  }, [body, page, rangeInvalid]);

  const data = response?.body === body ? response.stats : undefined;
  const rows = data ? response!.rows : [];
  const t = data?.total?.[0];

  function edit(k: string, v: string | number | boolean) {
    const s = { ...scope, page: 1 };
    if (v === "" || v === false) delete (s as Scope)[k];
    else (s as Scope)[k] = v;
    update(s);
  }

  function filterAndDrill(k: string, v: string | boolean) {
    edit(k, v);
    go("Opportunities");
  }

  // Monthly & Quarterly intelligence for Overview KPIs + right-censoring detection
  const monthlyCohorts = useMemo(
    () => (data?.month ?? []).filter((m) => m.label !== "Unknown"),
    [data?.month],
  );
  const incompleteFromIdx = useMemo(() => {
    if (monthlyCohorts.length < 4) return undefined;
    // Detect trailing cohorts where < 80% of deals have resolved (right-censored)
    let firstImmature = -1;
    for (
      let i = Math.max(0, monthlyCohorts.length - 6);
      i < monthlyCohorts.length;
      i++
    ) {
      const m = monthlyCohorts[i];
      if (m.n > 0 && m.known / m.n < 0.8) {
        firstImmature = i;
        break;
      }
    }
    return firstImmature > 0 ? firstImmature : undefined;
  }, [monthlyCohorts]);

  const fullQuarters = comparable(
    data?.quarter ?? [],
    at,
    String(scope.start || ""),
    String(scope.end || ""),
  );
  const quarterComparison = quarterDelta(fullQuarters);
  const activeChipEntries = Object.entries(scope).filter(
    ([k]) =>
      !["sort", "page", "page_size", "descending", "start", "end"].includes(k),
  );
  const activeFilterCount =
    activeChipEntries.length + (scope.start ? 1 : 0) + (scope.end ? 1 : 0);

  // Stage distribution computation for Overview
  const stageRows = useMemo(() => {
    const raw = (data?.stage ?? []).filter((g) => g.label !== "Unknown");
    const chosen = raw
      .map((g) =>
        mixPop === "open"
          ? { ...g, n: g.n - g.known, pipeline: g.active }
          : mixPop === "closed"
            ? { ...g, n: g.known, pipeline: g.closed_value }
            : g,
      )
      .filter((g) => g.n > 0);
    const sorted = [...chosen].sort((a, b) => {
      const av = mixMetric === "count" ? a.n : Number(a.pipeline ?? 0);
      const bv = mixMetric === "count" ? b.n : Number(b.pipeline ?? 0);
      return bv - av;
    });
    const totalVal = sorted.reduce(
      (acc, g) => acc + (mixMetric === "count" ? g.n : Number(g.pipeline ?? 0)),
      0,
    );
    return { items: sorted, totalVal };
  }, [data?.stage, mixPop, mixMetric]);

  const pageSize = Number(scope.page_size || 25);
  const current = Number(scope.page || 1);

  // Drag resize helper for Opportunities table columns
  const resizing = useRef<{
    key: string;
    startX: number;
    startW: number;
  } | null>(null);
  useEffect(() => {
    function onMove(e: MouseEvent) {
      if (!resizing.current) return;
      const diff = e.clientX - resizing.current.startX;
      setColWidths((prev) => ({
        ...prev,
        [resizing.current!.key]: Math.max(80, resizing.current!.startW + diff),
      }));
    }
    function onUp() {
      resizing.current = null;
    }
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, []);

  if (page === "AI Analyst" || page === "Analyst") {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <div className="page-header">
          <div>
            <h1>Revenue Analyst</h1>
            <p className="muted">
              Ask natural-language pipeline questions grounded in deterministic
              SQL & evidence citations
            </p>
          </div>
          <div className="row-inline">
            <span className="pill">{label(batch)}</span>
            <span className="pill tnum">Cutoff {stamp(at)}</span>
          </div>
        </div>
        {activeFilterCount > 0 && (
          <div className="chips-row">
            <span className="muted" style={{ fontSize: 12 }}>
              Scoped filters:
            </span>
            {scope.start && (
              <button
                type="button"
                className="filter-chip"
                onClick={() => edit("start", "")}
                title="Remove filter"
              >
                <span>
                  from: <strong>{String(scope.start)}</strong>
                </span>
                <span>×</span>
              </button>
            )}
            {scope.end && (
              <button
                type="button"
                className="filter-chip"
                onClick={() => edit("end", "")}
                title="Remove filter"
              >
                <span>
                  to: <strong>{String(scope.end)}</strong>
                </span>
                <span>×</span>
              </button>
            )}
            {activeChipEntries.map(([k, v]) => (
              <button
                type="button"
                className="filter-chip"
                key={k}
                onClick={() => edit(k, "")}
                title="Remove filter"
              >
                <span>
                  {k}: <strong>{String(v)}</strong>
                </span>
                <span>×</span>
              </button>
            ))}
            <button
              type="button"
              className="ghost"
              onClick={() => update({})}
              title="Clear all scope filters"
            >
              <RotateCcw /> Clear scope
            </button>
          </div>
        )}
        <Assistant
          key={batch + at}
          body={body}
          inspect={inspect}
          go={go}
          drill={(s) => {
            update(s);
            go("Opportunities");
          }}
        />
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Page Title & Clean Context */}
      <div className="page-header">
        <div>
          <h1>
            {page === "Overview"
              ? "Revenue Overview"
              : page === "Opportunities"
                ? "Opportunities"
                : "Pipeline Analytics"}
          </h1>
          <div className="page-meta">
            <span>
              {t?.latest
                ? `Last observed activity: ${stamp(t.latest)}`
                : "Reading population…"}
            </span>
            <span>·</span>
            <span className="tnum">Snapshot: {stamp(at)}</span>
            {historical && (
              <span className="pill warning">Historical mode</span>
            )}
          </div>
        </div>
        {page === "Overview" && (
          <div className="row-inline">
            <button type="button" onClick={() => go("Action Center")}>
              Review Action Queue <ArrowUpRight />
            </button>
            <button type="button" onClick={() => go("Analytics")}>
              Full Analytics <ArrowUpRight />
            </button>
          </div>
        )}
      </div>

      {/* Consolidated Single Filter Toolbar */}
      <div className="toolbar">
        <div className="toolbar-group">
          <label className="field-inline">
            <span>From</span>
            <input
              aria-label="First observation from"
              type="date"
              value={String(scope.start || "")}
              onChange={(e) => edit("start", e.target.value)}
            />
          </label>
          <label className="field-inline">
            <span>To</span>
            <input
              aria-label="First observation through"
              type="date"
              value={String(scope.end || "")}
              onChange={(e) => edit("end", e.target.value)}
            />
          </label>
          <button
            type="button"
            aria-expanded={moreFilters}
            aria-pressed={moreFilters}
            onClick={() => setMoreFilters(!moreFilters)}
          >
            <SlidersHorizontal />
            Filters
            {activeFilterCount > 0 && (
              <span className="pill accent tnum">{activeFilterCount}</span>
            )}
          </button>

          {page === "Opportunities" && (
            <label className="field-inline" style={{ minWidth: 210 }}>
              <Search style={{ width: 14, height: 14 }} />
              <input
                placeholder="Search opportunity or ID…"
                aria-label="Search records"
                value={String(scope.q || "")}
                onChange={(e) => edit("q", e.target.value)}
                style={{ width: "100%" }}
              />
            </label>
          )}
        </div>

        <div className="toolbar-group">
          {!historical && (
            <Saved
              key={batch}
              storage={"views-" + batch}
              apply={update}
              value={scope}
            />
          )}
          <button
            type="button"
            onClick={() => update({})}
            disabled={!activeFilterCount && !scope.q}
            title="Reset all filters"
          >
            <RotateCcw /> Reset
          </button>
        </div>

        {moreFilters && (
          <div className="filter-grid" style={{ width: "100%" }}>
            {dims.map((k) => (
              <label key={k}>
                {k}
                <select
                  value={String(scope[k] || "")}
                  onChange={(e) => edit(k, e.target.value)}
                >
                  <option value="">All</option>
                  {data?.[k]?.map((g) => (
                    <option key={g.label}>{g.label}</option>
                  ))}
                </select>
              </label>
            ))}
            <label>
              Outcome
              <select
                value={String(scope.outcome || "")}
                onChange={(e) => edit("outcome", e.target.value)}
              >
                <option value="">All</option>
                <option value="open">Open (unresolved)</option>
                <option value="won">Won</option>
                <option value="lost">Lost</option>
              </select>
            </label>
            <label>
              Minimum ₹
              <input
                type="number"
                min="0"
                placeholder="0"
                value={String(scope.minimum || "")}
                onChange={(e) => edit("minimum", e.target.value)}
              />
            </label>
            <label>
              Maximum ₹
              <input
                type="number"
                min="0"
                placeholder="No limit"
                value={String(scope.maximum ?? "")}
                onChange={(e) => edit("maximum", e.target.value)}
              />
            </label>
          </div>
        )}
      </div>

      {/* Active Filter Chips & Quick Facets */}
      {(activeChipEntries.length > 0 || page === "Opportunities") && (
        <div className="chips-row">
          {page === "Opportunities" && (
            <div
              className="seg-tabs"
              role="group"
              aria-label="Quick population filters"
            >
              <button
                type="button"
                aria-pressed={
                  !scope.outcome && !scope.stalled && !scope.incomplete
                }
                onClick={() => {
                  const s: Scope = { ...scope, page: 1 };
                  delete s.outcome;
                  delete s.stalled;
                  delete s.incomplete;
                  update(s);
                }}
              >
                All
              </button>
              <button
                type="button"
                aria-pressed={scope.outcome === "open"}
                onClick={() =>
                  edit("outcome", scope.outcome === "open" ? "" : "open")
                }
              >
                Open
              </button>
              <button
                type="button"
                aria-pressed={scope.outcome === "won"}
                onClick={() =>
                  edit("outcome", scope.outcome === "won" ? "" : "won")
                }
              >
                Won
              </button>
              <button
                type="button"
                aria-pressed={scope.outcome === "lost"}
                onClick={() =>
                  edit("outcome", scope.outcome === "lost" ? "" : "lost")
                }
              >
                Lost
              </button>
              <button
                type="button"
                aria-pressed={Boolean(scope.stalled)}
                onClick={() => edit("stalled", !scope.stalled)}
              >
                Stalled 14d+
              </button>
              <button
                type="button"
                aria-pressed={Boolean(scope.incomplete)}
                onClick={() => edit("incomplete", !scope.incomplete)}
              >
                Incomplete
              </button>
            </div>
          )}

          {activeChipEntries.map(([k, v]) => (
            <button
              type="button"
              className="filter-chip"
              key={k}
              onClick={() => edit(k, "")}
              title="Remove filter"
            >
              <span>
                {k}: <strong>{String(v)}</strong>
              </span>
              <span>×</span>
            </button>
          ))}
        </div>
      )}

      {rangeInvalid && (
        <div className="alert-banner" role="alert">
          <span>
            <AlertCircle style={{ verticalAlign: "middle", marginRight: 6 }} />
            {rangeInvalid}
          </span>
          <button type="button" onClick={() => update({})}>
            Reset filters
          </button>
        </div>
      )}

      {error ? (
        <div className="alert-banner" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => retry(refresh + 1)}>
            Retry
          </button>
        </div>
      ) : !t || !data ? (
        <div className="card" role="status">
          <p className="muted">Loading verified snapshot metrics…</p>
        </div>
      ) : !t.n ? (
        <div className="card">
          <h2>No recorded matches</h2>
          <p className="muted" style={{ marginTop: 6 }}>
            No opportunities match the active date range, cutoff, and dimension
            filters.
          </p>
        </div>
      ) : (
        <>
          {/* KPI Strip (Overview and Analytics) */}
          {page !== "Opportunities" && (
            <div className="kpi-grid">
              <div className="explained">
                <button
                  type="button"
                  className="kpi-card"
                  onClick={() => filterAndDrill("outcome", "open")}
                  title="Drill down to open unresolved opportunities"
                >
                  <div className="kpi-top">
                    <span>Open Pipeline</span>
                    <ArrowUpRight />
                  </div>
                  <div className="kpi-main">
                    <span className="kpi-value">
                      {compactCurrency(
                        t.active === null ? null : Number(t.active),
                      )}
                    </span>
                  </div>
                  <div className="kpi-sub">
                    <span className="tnum">
                      {t.n === t.known
                        ? "All filtered deals are closed"
                        : (t.n - t.known).toLocaleString() + " unresolved"}
                    </span>
                    <span>View open</span>
                  </div>
                </button>
                <Explain
                  topic="Open pipeline"
                  value={
                    compactCurrency(t.active) +
                    " · " +
                    (t.n - t.known) +
                    " unresolved"
                  }
                />
              </div>

              <div className="explained">
                <button
                  type="button"
                  className="kpi-card"
                  onClick={() => filterAndDrill("outcome", "won")}
                  title="Drill down to won opportunities"
                >
                  <div className="kpi-top">
                    <span>Closed Revenue</span>
                    {quarterComparison?.revDelta != null && (
                      <span
                        className={
                          "delta " +
                          (quarterComparison.revDelta >= 0 ? "up" : "down")
                        }
                      >
                        {quarterComparison.revDelta >= 0 ? "+" : ""}
                        {quarterComparison.revDelta.toFixed(1)}%
                      </span>
                    )}
                  </div>
                  <div className="kpi-main">
                    <span className="kpi-value">
                      {compactCurrency(
                        t.revenue === null ? null : Number(t.revenue),
                      )}
                    </span>
                    <Sparkline
                      values={monthlyCohorts
                        .slice(0, incompleteFromIdx ?? monthlyCohorts.length)
                        .slice(-12)
                        .map((m) => Number(m.revenue || 0))}
                      color="var(--positive)"
                      label="Monthly closed won revenue sparkline"
                    />
                  </div>
                  <div className="kpi-sub">
                    <span className="tnum">
                      {t.wins.toLocaleString()} recorded wins
                    </span>
                    {quarterComparison && (
                      <span>
                        {quarterComparison.curr} vs {quarterComparison.prev}
                      </span>
                    )}
                  </div>
                </button>
                <Explain
                  topic="Closed revenue"
                  value={compactCurrency(t.revenue) + " · " + t.wins + " wins"}
                />
              </div>

              <div className="explained">
                <button
                  type="button"
                  className="kpi-card"
                  onClick={() => filterAndDrill("outcome", "closed")}
                  title="Drill down to closed outcomes"
                >
                  <div className="kpi-top">
                    <span>Win Rate</span>
                    {quarterComparison?.wrDelta != null && (
                      <span
                        className={
                          "delta " +
                          (quarterComparison.wrDelta >= 0 ? "up" : "down")
                        }
                      >
                        {quarterComparison.wrDelta >= 0 ? "+" : ""}
                        {quarterComparison.wrDelta.toFixed(1)} pp
                      </span>
                    )}
                  </div>
                  <div className="kpi-main">
                    <span className="kpi-value">
                      {formatPct(t.wins, t.known)}
                    </span>
                    <Sparkline
                      values={monthlyCohorts
                        .filter((m) => m.known >= 5)
                        .slice(-12)
                        .map((m) => (100 * m.wins) / m.known)}
                      color="var(--accent)"
                      label="Monthly win rate trend sparkline"
                    />
                  </div>
                  <div className="kpi-sub">
                    <span className="tnum">
                      {t.known.toLocaleString()} known closures{" "}
                      {quarterComparison && (
                        <span>
                          {quarterComparison.curr} vs {quarterComparison.prev}
                        </span>
                      )}
                    </span>
                  </div>
                </button>
                <Explain
                  topic="Win rate"
                  value={
                    t.wins +
                    " wins ÷ " +
                    t.known +
                    " closures = " +
                    formatPct(t.wins, t.known)
                  }
                />
              </div>

              <div className="explained">
                <button
                  type="button"
                  className="kpi-card"
                  onClick={() => go("Analytics")}
                  title="Inspect sales cycle distributions in Analytics"
                >
                  <div className="kpi-top">
                    <span>Median Sales Cycle</span>
                    <Clock />
                  </div>
                  <div className="kpi-main">
                    <span className="kpi-value">
                      {formatDays(t.median_cycle)}
                    </span>
                  </div>
                  <div className="kpi-sub">
                    <span className="tnum">
                      Mean {formatDays(t.cycle, 1)} · {t.known.toLocaleString()}{" "}
                      closures
                    </span>
                  </div>
                </button>
                <Explain
                  topic="Median sales cycle"
                  value={
                    formatDays(t.median_cycle) +
                    " across " +
                    t.known +
                    " closures"
                  }
                />
              </div>

              <div className="explained">
                <button
                  type="button"
                  className="kpi-card"
                  onClick={() => {
                    if (forecastData?.forecast) go("Forecast");
                    else {
                      edit("stalled", true);
                      go("Opportunities");
                    }
                  }}
                  title={
                    forecastData?.forecast
                      ? "Open monthly Forecast replay"
                      : "Inspect stalled opportunities"
                  }
                >
                  <div className="kpi-top">
                    <span>
                      {forecastData?.forecast
                        ? "Forecast Blend"
                        : "Attention Needed"}
                    </span>
                    <TrendingUp />
                  </div>
                  <div className="kpi-main">
                    <span className="kpi-value">
                      {forecastData?.forecast
                        ? compactCurrency(forecastData.forecast.expected)
                        : `${t.stalled.toLocaleString()} stalled`}
                    </span>
                  </div>
                  <div className="kpi-sub">
                    {forecastData?.forecast ? (
                      <span className="tnum">
                        {forecastData.forecast.month} ·{" "}
                        {(100 * forecastData.forecast.weight).toFixed(1)}%
                        realization
                      </span>
                    ) : (
                      <span className="tnum">
                        {t.missing.toLocaleString()} incomplete profiles
                      </span>
                    )}
                  </div>
                </button>
                <Explain
                  topic={
                    forecastData?.forecast
                      ? "Forecast blend"
                      : "Stalled opportunity"
                  }
                  value={
                    forecastData?.forecast
                      ? compactCurrency(forecastData.forecast.expected) +
                        " · whole generated batch"
                      : t.stalled + " stalled"
                  }
                />
              </div>
            </div>
          )}

          {page === "Overview" && (
            <>
              <div className="row-inline muted scope-help">
                Opening cohort <Explain topic="Opening cohort" /> Maturity{" "}
                <Explain
                  topic="Cohort maturity"
                  value={
                    t.known + " ÷ " + t.n + " = " + formatPct(t.known, t.n)
                  }
                />{" "}
                Average deal {compactCurrency(t.average)}{" "}
                <Explain
                  topic="Average deal size"
                  value={compactCurrency(t.average)}
                />
              </div>
              {/* Hero Visualization Row (Above the Fold!) */}
              <div className="overview-hero">
                {revMode === "realized" && forecastData?.history?.length ? (
                  <Plot
                    title="Realized Monthly Revenue · ₹"
                    subtitle="Recognized by win recording month (excludes opening-cohort censoring)"
                    labels={forecastData.history.map((r) => r.month)}
                    kind="area"
                    unit="currency"
                    zoomable
                    series={{
                      "Realized Wins": forecastData.history.map(
                        (r) => r.actual,
                      ),
                    }}
                    controls={
                      <div
                        className="seg-tabs"
                        role="tablist"
                        aria-label="Revenue view"
                      >
                        <button
                          type="button"
                          role="tab"
                          aria-selected={false}
                          onClick={() => setRevMode("cohort")}
                        >
                          Opening Cohort
                        </button>
                        <button
                          type="button"
                          role="tab"
                          aria-selected={true}
                          onClick={() => setRevMode("realized")}
                        >
                          Realized Month
                        </button>
                      </div>
                    }
                  />
                ) : (
                  <Plot
                    title="Won Value by Opening Month · ₹"
                    subtitle={
                      incompleteFromIdx !== undefined
                        ? `Recent cohorts from ${monthlyCohorts[incompleteFromIdx]?.label} are still maturing (dashed)`
                        : "Grouped by first-observed opening month"
                    }
                    labels={monthlyCohorts.map((m) => m.label)}
                    kind="area"
                    unit="currency"
                    zoomable
                    incompleteFrom={incompleteFromIdx}
                    pick={(v) => filterAndDrill("month", v)}
                    series={{
                      "Won Value": monthlyCohorts.map((m) =>
                        Number(m.revenue ?? 0),
                      ),
                    }}
                    controls={
                      forecastData?.history?.length ? (
                        <div
                          className="seg-tabs"
                          role="tablist"
                          aria-label="Revenue view"
                        >
                          <button
                            type="button"
                            role="tab"
                            aria-selected={true}
                            onClick={() => setRevMode("cohort")}
                          >
                            Opening Cohort
                          </button>
                          <button
                            type="button"
                            role="tab"
                            aria-selected={false}
                            onClick={() => setRevMode("realized")}
                          >
                            Realized Month
                          </button>
                        </div>
                      ) : undefined
                    }
                  />
                )}

                {/* Pipeline Stage Distribution with Open/Closed Switch */}
                <section className="card" aria-label="Pipeline distribution">
                  <div className="card-header">
                    <div>
                      <h2>Pipeline Distribution</h2>
                      <p className="muted tnum">
                        {mixPop === "open"
                          ? "Active unresolved stages"
                          : mixPop === "closed"
                            ? "Resolved outcomes"
                            : "All stage buckets"}{" "}
                        ·{" "}
                        {mixMetric === "count"
                          ? `${stageRows.totalVal.toLocaleString()} deals`
                          : compactCurrency(stageRows.totalVal)}
                      </p>
                    </div>
                    <div
                      className="seg-tabs"
                      role="group"
                      aria-label="Metric toggle"
                    >
                      <button
                        type="button"
                        aria-pressed={mixMetric === "count"}
                        onClick={() => setMixMetric("count")}
                      >
                        Count
                      </button>
                      <button
                        type="button"
                        aria-pressed={mixMetric === "value"}
                        onClick={() => setMixMetric("value")}
                      >
                        ₹ Value
                      </button>
                    </div>
                  </div>

                  <div
                    className="seg-tabs"
                    role="tablist"
                    aria-label="Stage population"
                    style={{ marginBottom: 12 }}
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={mixPop === "open"}
                      onClick={() => setMixPop("open")}
                    >
                      Open ({(t.n - t.known).toLocaleString()})
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={mixPop === "all"}
                      onClick={() => setMixPop("all")}
                    >
                      All ({t.n.toLocaleString()})
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={mixPop === "closed"}
                      onClick={() => setMixPop("closed")}
                    >
                      Closed ({t.known.toLocaleString()})
                    </button>
                  </div>

                  <div className="stage-list">
                    {!stageRows.items.length ? (
                      <p className="muted">No records in this segment.</p>
                    ) : (
                      stageRows.items.slice(0, 7).map((g) => {
                        const val =
                          mixMetric === "count" ? g.n : Number(g.pipeline ?? 0);
                        const share = stageRows.totalVal
                          ? (val / stageRows.totalVal) * 100
                          : 0;
                        const fill = g.label.includes("won")
                          ? "var(--positive)"
                          : g.label.includes("lost")
                            ? "var(--negative)"
                            : "var(--accent)";
                        return (
                          <button
                            type="button"
                            key={g.label}
                            className="stage-row"
                            onClick={() => {
                              const next = {
                                ...scope,
                                stage: g.label,
                                page: 1,
                              };
                              if (mixPop !== "all" && !scope.outcome)
                                Object.assign(next, { outcome: mixPop });
                              update(next);
                              go("Opportunities");
                            }}
                          >
                            <span
                              style={{
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                              }}
                            >
                              {g.label}
                            </span>
                            <span className="stage-track">
                              <span
                                className="stage-fill"
                                style={{
                                  width: `${Math.max(2, share)}%`,
                                  background: fill,
                                  display: "block",
                                }}
                              />
                            </span>
                            <span className="stage-metrics">
                              <strong>
                                {mixMetric === "count"
                                  ? g.n.toLocaleString()
                                  : compactCurrency(val)}
                              </strong>
                              <span className="muted" style={{ fontSize: 11 }}>
                                {share.toFixed(0)}%
                              </span>
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                </section>
              </div>

              {/* Operational Intelligence Row */}
              <div className="intel-row">
                <section className="card">
                  <div className="card-header">
                    <h2>
                      <AlertCircle /> Requiring Attention
                    </h2>
                    <button
                      type="button"
                      className="ghost"
                      onClick={() => go("Action Center")}
                    >
                      Action Center <ArrowUpRight />
                    </button>
                  </div>
                  <div
                    style={{ display: "flex", flexDirection: "column", gap: 8 }}
                  >
                    <button
                      type="button"
                      className="stage-row"
                      style={{ gridTemplateColumns: "1fr auto" }}
                      onClick={() => filterAndDrill("stalled", true)}
                    >
                      <span>Inactive 14+ days (open)</span>
                      <strong className="tnum pill warning">
                        {t.stalled.toLocaleString()} deals
                      </strong>
                    </button>
                    <button
                      type="button"
                      className="stage-row"
                      style={{ gridTemplateColumns: "1fr auto" }}
                      onClick={() => filterAndDrill("incomplete", true)}
                    >
                      <span>Incomplete opening profiles</span>
                      <strong className="tnum pill">
                        {t.missing.toLocaleString()} deals
                      </strong>
                    </button>
                    <div
                      className="muted"
                      style={{ fontSize: 12, paddingTop: 4 }}
                    >
                      {rows
                        .filter((r) => !r.outcome)
                        .slice(0, 2)
                        .map((r) => (
                          <div
                            key={r.id}
                            className="row-between"
                            style={{ padding: "3px 0" }}
                          >
                            <button
                              type="button"
                              className="sort-btn"
                              style={{
                                color: "var(--ink)",
                                textDecoration: "underline",
                              }}
                              onClick={() => inspect(r.id)}
                            >
                              {r.name || r.id}
                            </button>
                            <span className="tnum">{r.idle}d idle</span>
                          </div>
                        ))}
                    </div>
                  </div>
                </section>

                <section className="card">
                  <div className="card-header">
                    <h2>
                      <Activity /> Significant Movements
                    </h2>
                    <button
                      type="button"
                      className="ghost"
                      onClick={() => go("Analytics")}
                    >
                      Stage Flow <ArrowUpRight />
                    </button>
                  </div>
                  <div
                    style={{ display: "flex", flexDirection: "column", gap: 6 }}
                  >
                    {!movementData.length ? (
                      <p className="muted">
                        No stage transitions observed through this cutoff.
                      </p>
                    ) : (
                      [...movementData]
                        .sort((a, b) => b.n - a.n)
                        .slice(0, 4)
                        .map((m) => (
                          <div
                            key={m.previous + m.stage}
                            className="row-between"
                            style={{
                              padding: "6px 8px",
                              borderRadius: "var(--r-sm)",
                              background: "var(--surface-subtle)",
                              fontSize: 12.5,
                            }}
                          >
                            <span>
                              {m.previous} → <strong>{m.stage}</strong>
                            </span>
                            <span className="pill tnum">
                              {m.n.toLocaleString()}
                            </span>
                          </div>
                        ))
                    )}
                  </div>
                </section>

                <section className="card">
                  <div className="card-header">
                    <h2>
                      <TrendingUp /> Forecast & Pace
                    </h2>
                    <button
                      type="button"
                      className="ghost"
                      onClick={() => go("Forecast")}
                    >
                      Forecast <ArrowUpRight />
                    </button>
                  </div>
                  {forecastData?.forecast ? (
                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        gap: 8,
                      }}
                    >
                      <div className="row-between">
                        <span className="muted">
                          {forecastData.forecast.month} Blend
                        </span>
                        <strong className="tnum" style={{ fontSize: 18 }}>
                          {compactCurrency(forecastData.forecast.expected)}
                        </strong>
                      </div>
                      {forecastData.forecast.low != null && (
                        <div className="row-between muted tnum">
                          <span>Empirical 10–90% range</span>
                          <span>
                            {compactCurrency(forecastData.forecast.low)} –{" "}
                            {compactCurrency(forecastData.forecast.high!)}
                          </span>
                        </div>
                      )}
                      <div className="row-between muted tnum">
                        <span>
                          Observed velocity{" "}
                          <Explain
                            topic="Sales velocity"
                            value={
                              compactCurrency(t.active) +
                              " × " +
                              formatPct(t.wins, t.known) +
                              " ÷ " +
                              formatDays(t.cycle, 1)
                            }
                          />
                        </span>
                        <span>
                          {t.known && Number(t.cycle) > 0 && t.active !== null
                            ? `${compactCurrency((Number(t.active) * t.wins) / t.known / Number(t.cycle))}/day`
                            : "—"}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        gap: 8,
                      }}
                    >
                      <div className="row-between muted tnum">
                        <span>Total pipeline value</span>
                        <strong>{compactCurrency(t.pipeline)}</strong>
                      </div>
                      <div className="row-between muted tnum">
                        <span>Mean / Median deal</span>
                        <span>
                          {compactCurrency(t.average)} /{" "}
                          {compactCurrency(t.median)}
                        </span>
                      </div>
                      <div className="row-between muted tnum">
                        <span>Profile completeness</span>
                        <span>{formatPct(t.n - t.missing, t.n)}</span>
                      </div>
                    </div>
                  )}
                </section>
              </div>
            </>
          )}

          {page === "Analytics" && (
            <>
              <div className="card" style={{ padding: "12px 16px" }}>
                <div className="row-inline" style={{ gap: 20 }}>
                  {[
                    ["Total Pipeline", compactCurrency(t.pipeline)],
                    ["Mean Deal", compactCurrency(t.average)],
                    ["Median Deal", compactCurrency(t.median)],
                    [
                      "Largest Win Share",
                      formatPct(Number(t.biggest ?? 0), Number(t.revenue ?? 0)),
                    ],
                    ["Mean Cycle", formatDays(t.cycle, 1)],
                    ["Completeness", formatPct(t.n - t.missing, t.n)],
                    [
                      "Velocity",
                      t.known && Number(t.cycle) > 0 && t.active !== null
                        ? `${compactCurrency((Number(t.active) * t.wins) / t.known / Number(t.cycle))}/day`
                        : "—",
                    ],
                  ].map(([k, v]) => (
                    <div key={String(k)}>
                      <div className="muted" style={{ fontSize: 11.5 }}>
                        {k}
                      </div>
                      <strong className="tnum" style={{ fontSize: 14 }}>
                        {v}
                      </strong>
                    </div>
                  ))}
                </div>
              </div>

              <div className="plots-grid">
                <Movement key={body} body={body} />

                <Plot
                  title="Outcome Funnel · Conversion & Drop-Off"
                  labels={["Observed Deals", "Closed Outcomes", "Won Deals"]}
                  kind="funnel"
                  series={{ Count: [t.n, t.known, t.wins] }}
                />

                {(() => {
                  const activeAging = (data.aging ?? []).filter(
                    (r) =>
                      !r.label.endsWith(" · Closed") &&
                      !r.label.endsWith(" · Unknown"),
                  );
                  const stages = [
                    ...new Set(activeAging.map((r) => r.label.split(" · ")[0])),
                  ];
                  const lookup = new Map(
                    activeAging.map((r) => [r.label, r.n]),
                  );
                  return (
                    <Plot
                      title="Stage Aging · Unresolved Deals"
                      subtitle="Days elapsed since last documented stage transition"
                      kind="stacked"
                      labels={stages}
                      series={{
                        "00–13d": stages.map(
                          (s) => lookup.get(`${s} · 00–13d`) ?? 0,
                        ),
                        "14–29d": stages.map(
                          (s) => lookup.get(`${s} · 14–29d`) ?? 0,
                        ),
                        "30d+": stages.map(
                          (s) => lookup.get(`${s} · 30d+`) ?? 0,
                        ),
                      }}
                      pick={(labelStr) => {
                        const parts = labelStr.split(" · ");
                        if (parts.length === 2) {
                          update({
                            ...scope,
                            page: 1,
                            stage: parts[0],
                            age: parts[1],
                          });
                        } else {
                          edit("stage", labelStr);
                        }
                        go("Opportunities");
                      }}
                    />
                  );
                })()}

                <Plot
                  title="Sales Cycle Distribution · Closed Deals"
                  labels={(data.cycle_bucket ?? [])
                    .filter((g) => g.label !== "Unknown")
                    .map((g) => g.label)}
                  series={{
                    Closures: (data.cycle_bucket ?? [])
                      .filter((g) => g.label !== "Unknown")
                      .map((g) => g.n),
                    Wins: (data.cycle_bucket ?? [])
                      .filter((g) => g.label !== "Unknown")
                      .map((g) => g.wins),
                  }}
                  pick={(v) => filterAndDrill("cycle_bucket", v)}
                />

                <Plot
                  title="Deal Size Distribution · Records"
                  labels={(data.band ?? [])
                    .filter((g) => g.label !== "Unknown")
                    .map((g) => g.label)}
                  series={{
                    Deals: (data.band ?? [])
                      .filter((g) => g.label !== "Unknown")
                      .map((g) => g.n),
                  }}
                  pick={(v) => filterAndDrill("band", v)}
                />

                <Plot
                  title="Monthly Win Rate Trend · %"
                  subtitle="Excludes months with fewer than 5 known outcomes"
                  kind="line"
                  unit="percent"
                  labels={monthlyCohorts
                    .filter((m) => m.known >= 5)
                    .map((m) => m.label)}
                  series={{
                    "Win Rate": monthlyCohorts
                      .filter((m) => m.known >= 5)
                      .map((m) => +((100 * m.wins) / m.known).toFixed(1)),
                  }}
                  pick={(v) => filterAndDrill("month", v)}
                />

                <Plot
                  title="Calendar Opening Cohorts · Conversion %"
                  kind="heatmap"
                  unit="percent"
                  labels={monthlyCohorts
                    .filter((g) => g.known)
                    .map((g) => g.label)}
                  series={{
                    Percent: monthlyCohorts
                      .filter((g) => g.known)
                      .map((g) => +((100 * g.wins) / g.known).toFixed(1)),
                  }}
                  pick={(v) => filterAndDrill("month", v)}
                />

                <Plot
                  title="Quarterly Cohorts · Won ₹"
                  kind="area"
                  unit="currency"
                  labels={(data.quarter ?? [])
                    .filter((g) => g.label !== "Unknown")
                    .map((g) => g.label)}
                  series={{
                    Revenue: (data.quarter ?? [])
                      .filter((g) => g.label !== "Unknown")
                      .map((g) => Number(g.revenue ?? 0)),
                  }}
                  pick={(v) => filterAndDrill("quarter", v)}
                />

                <Plot
                  title="Quarterly Cohort Growth · %"
                  subtitle="Against the preceding quarter. Both opening quarters must be complete with at least 80% resolved."
                  kind="diverging"
                  unit="percent"
                  labels={growth(fullQuarters).map((r) => r.label)}
                  series={{ Change: growth(fullQuarters).map((r) => r.change) }}
                  pick={(v) => filterAndDrill("quarter", v)}
                />

                <Plot
                  title="Industry · Won ₹"
                  kind="hbar"
                  unit="currency"
                  labels={(data.industry ?? []).map((g) => g.label)}
                  series={{
                    Revenue: (data.industry ?? []).map((g) =>
                      Number(g.revenue ?? 0),
                    ),
                  }}
                  pick={(v) => filterAndDrill("industry", v)}
                />

                <Plot
                  title="Product · Won ₹"
                  kind="hbar"
                  unit="currency"
                  labels={(data.product ?? []).map((g) => g.label)}
                  series={{
                    Revenue: (data.product ?? []).map((g) =>
                      Number(g.revenue ?? 0),
                    ),
                  }}
                  pick={(v) => filterAndDrill("product", v)}
                />

                <Plot
                  title="Acquisition Channel · Won ₹"
                  kind="hbar"
                  unit="currency"
                  labels={(data.channel ?? []).map((g) => g.label)}
                  series={{
                    Revenue: (data.channel ?? []).map((g) =>
                      Number(g.revenue ?? 0),
                    ),
                  }}
                  pick={(v) => filterAndDrill("channel", v)}
                />

                <Plot
                  title="Representative · Closed Wins"
                  labels={(data.rep ?? []).map((g) => g.label)}
                  series={{ Wins: (data.rep ?? []).map((g) => g.wins) }}
                  pick={(v) => filterAndDrill("rep", v)}
                />

                <Plot
                  title="Documented Loss Reasons"
                  kind="hbar"
                  labels={(data.reason ?? [])
                    .filter((g) => g.label !== "Unknown")
                    .map((g) => g.label)}
                  series={{
                    Losses: (data.reason ?? [])
                      .filter((g) => g.label !== "Unknown")
                      .map((g) => g.n),
                  }}
                  pick={(v) => filterAndDrill("reason", v)}
                />
              </div>
            </>
          )}

          {/* Opportunities Table (Full Data Grid or Overview Recent Preview) */}
          {page !== "Analytics" && (
            <section className="card">
              <div className="card-header">
                <div className="row-inline">
                  <h2>
                    {page === "Overview"
                      ? "Recent Opportunities"
                      : "Recorded Opportunities"}
                  </h2>
                  <span className="pill tnum">
                    {t.n.toLocaleString()} matching records
                  </span>
                  {selectedIds.size > 0 && page === "Opportunities" && (
                    <span className="pill accent tnum">
                      {selectedIds.size} selected
                    </span>
                  )}
                </div>

                <div className="row-inline">
                  {page === "Overview" ? (
                    <button type="button" onClick={() => go("Opportunities")}>
                      Open full table <ArrowUpRight />
                    </button>
                  ) : (
                    <>
                      {selectedIds.size > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            const picked = rows.filter((r) =>
                              selectedIds.has(r.id),
                            );
                            const csv = [
                              [
                                "id",
                                "name",
                                "stage",
                                "outcome",
                                "amount_inr",
                                "opened",
                                "idle",
                                "rep",
                              ],
                              ...picked.map((r) => [
                                r.id,
                                r.name || "",
                                r.stage || "",
                                r.outcome || "open",
                                r.amount ?? "",
                                r.opened.slice(0, 10),
                                r.idle,
                                r.rep || "",
                              ]),
                            ]
                              .map((row) => row.map(csvCell).join(","))
                              .join("\n");
                            download("selected-opportunities.csv", csv);
                          }}
                        >
                          <CheckSquare /> Export selected ({selectedIds.size})
                        </button>
                      )}
                      {!__DEMO__ && (
                        <button
                          type="button"
                          disabled={exporting || !t.n}
                          onClick={async () => {
                            setExporting(true);
                            setExportError("");
                            try {
                              const res = await fetch(
                                "/api/opportunities/export.csv",
                                {
                                  method: "POST",
                                  body,
                                  headers: {
                                    "Content-Type": "application/json",
                                  },
                                },
                              );
                              if (!res.ok) throw Error();
                              download(
                                "records-" + at.slice(0, 10) + ".csv",
                                await res.text(),
                              );
                            } catch {
                              setExportError("CSV export failed. Try again.");
                            } finally {
                              setExporting(false);
                            }
                          }}
                        >
                          <Download />
                          {exporting ? "Exporting…" : "Export filtered CSV"}
                        </button>
                      )}
                      <div style={{ position: "relative" }}>
                        <button
                          type="button"
                          aria-expanded={colMenuOpen}
                          onClick={() => setColMenuOpen(!colMenuOpen)}
                        >
                          <Columns3 /> Columns
                        </button>
                        {colMenuOpen && (
                          <div className="popover-panel" style={{ width: 220 }}>
                            <strong>Visible columns</strong>
                            {ALL_COLS.map((c) => (
                              <label
                                key={c.key}
                                className="row-inline"
                                style={{ cursor: "pointer", fontSize: 13 }}
                              >
                                <input
                                  type="checkbox"
                                  checked={visibleCols[c.key]}
                                  onChange={(e) =>
                                    setVisibleCols((p) => ({
                                      ...p,
                                      [c.key]: e.target.checked,
                                    }))
                                  }
                                />
                                <span>{c.label}</span>
                              </label>
                            ))}
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>
              </div>

              {exportError && (
                <div
                  className="alert-banner"
                  role="alert"
                  style={{ marginBottom: 10 }}
                >
                  {exportError}
                </div>
              )}

              <div
                className="table-wrap"
                tabIndex={0}
                onKeyDown={(e) => {
                  const slice = rows.slice(
                    0,
                    page === "Overview" ? 6 : pageSize,
                  );
                  if (!slice.length) return;
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setFocusedRowIdx((i) => Math.min(slice.length - 1, i + 1));
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setFocusedRowIdx((i) => Math.max(0, i - 1));
                  } else if (
                    e.key === "Enter" &&
                    focusedRowIdx >= 0 &&
                    slice[focusedRowIdx]
                  ) {
                    e.preventDefault();
                    setPreviewDeal(slice[focusedRowIdx]);
                  }
                }}
              >
                <table className="data-grid">
                  <thead>
                    <tr>
                      {page === "Opportunities" && (
                        <th style={{ width: 36 }}>
                          <input
                            type="checkbox"
                            aria-label="Select all visible rows"
                            checked={
                              rows.length > 0 &&
                              rows.every((r) => selectedIds.has(r.id))
                            }
                            onChange={(e) => {
                              if (e.target.checked)
                                setSelectedIds(new Set(rows.map((r) => r.id)));
                              else setSelectedIds(new Set());
                            }}
                          />
                        </th>
                      )}
                      <th
                        style={{
                          width: colWidths["name"] || undefined,
                          position: "sticky",
                        }}
                      >
                        <button
                          type="button"
                          className="sort-btn"
                          onClick={() =>
                            update({
                              ...scope,
                              sort: "name",
                              descending:
                                scope.sort === "name"
                                  ? !scope.descending
                                  : false,
                              page: 1,
                            })
                          }
                        >
                          Opportunity{" "}
                          {scope.sort === "name"
                            ? scope.descending
                              ? "↓"
                              : "↑"
                            : "↕"}
                        </button>
                        {page === "Opportunities" && (
                          <span
                            className="col-resizer"
                            onMouseDown={(e) => {
                              resizing.current = {
                                key: "name",
                                startX: e.clientX,
                                startW: (
                                  e.currentTarget.parentElement as HTMLElement
                                ).offsetWidth,
                              };
                            }}
                          />
                        )}
                      </th>
                      {ALL_COLS.filter((c) =>
                        page === "Overview" ? c.defaultOn : visibleCols[c.key],
                      ).map((c) => (
                        <th
                          key={c.key}
                          style={{
                            width: colWidths[c.key] || undefined,
                            position: "sticky",
                          }}
                        >
                          {c.sortKey ? (
                            <button
                              type="button"
                              className="sort-btn"
                              onClick={() =>
                                update({
                                  ...scope,
                                  sort: c.sortKey!,
                                  descending:
                                    scope.sort === c.sortKey
                                      ? !scope.descending
                                      : true,
                                  page: 1,
                                })
                              }
                            >
                              {c.label}{" "}
                              {scope.sort === c.sortKey
                                ? scope.descending
                                  ? "↓"
                                  : "↑"
                                : "↕"}
                            </button>
                          ) : (
                            c.label
                          )}
                          {page === "Opportunities" && (
                            <span
                              className="col-resizer"
                              onMouseDown={(e) => {
                                resizing.current = {
                                  key: c.key,
                                  startX: e.clientX,
                                  startW: (
                                    e.currentTarget.parentElement as HTMLElement
                                  ).offsetWidth,
                                };
                              }}
                            />
                          )}
                        </th>
                      ))}
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows
                      .slice(0, page === "Overview" ? 6 : pageSize)
                      .map((r, idx) => (
                        <tr
                          key={r.id}
                          className={
                            selectedIds.has(r.id) || focusedRowIdx === idx
                              ? "row-selected"
                              : ""
                          }
                        >
                          {page === "Opportunities" && (
                            <td>
                              <input
                                type="checkbox"
                                aria-label={`Select ${r.name || r.id}`}
                                checked={selectedIds.has(r.id)}
                                onChange={(e) => {
                                  const next = new Set(selectedIds);
                                  if (e.target.checked) next.add(r.id);
                                  else next.delete(r.id);
                                  setSelectedIds(next);
                                }}
                              />
                            </td>
                          )}
                          <td>
                            <div className="cell-name" title={r.name || r.id}>
                              <button
                                type="button"
                                className="sort-btn"
                                style={{ color: "var(--ink)", fontWeight: 580 }}
                                onClick={() =>
                                  page === "Opportunities"
                                    ? setPreviewDeal(r)
                                    : inspect(r.id)
                                }
                              >
                                <span className="mono muted">{r.id}</span>{" "}
                                {r.name || "Unknown"}
                              </button>
                            </div>
                          </td>
                          {(page === "Overview" || visibleCols.stage) && (
                            <td>{r.stage ?? "—"}</td>
                          )}
                          {(page === "Overview" || visibleCols.outcome) && (
                            <td>
                              <span className={"pill " + (r.outcome || "")}>
                                {r.outcome || "Open"}
                              </span>
                            </td>
                          )}
                          {(page === "Overview" || visibleCols.amount) && (
                            <td className="tnum">
                              {exactINR(
                                r.amount === null ? null : String(r.amount),
                              )}
                            </td>
                          )}
                          {(page === "Overview" || visibleCols.opened) && (
                            <td className="tnum">
                              {stamp(r.opened).slice(0, 10)}
                            </td>
                          )}
                          {(page === "Overview" || visibleCols.idle) && (
                            <td className="tnum">{r.idle}d</td>
                          )}
                          {(page === "Overview" || visibleCols.rep) && (
                            <td>{r.rep || "—"}</td>
                          )}
                          {page === "Opportunities" && visibleCols.industry && (
                            <td>{r.industry || "—"}</td>
                          )}
                          {page === "Opportunities" && visibleCols.channel && (
                            <td>{r.channel || "—"}</td>
                          )}
                          {page === "Opportunities" && visibleCols.region && (
                            <td>{r.region || "—"}</td>
                          )}
                          <td>
                            <button
                              type="button"
                              className="chip-btn"
                              onClick={() => inspect(r.id)}
                            >
                              Autopsy <ArrowUpRight />
                            </button>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>

              {page === "Opportunities" && (
                <div className="row-between" style={{ marginTop: 12 }}>
                  <div className="row-inline">
                    <span className="muted">Rows per page</span>
                    <select
                      aria-label="Rows per page"
                      className="select-compact"
                      value={pageSize}
                      onChange={(e) =>
                        update({
                          ...scope,
                          page_size: Number(e.target.value),
                          page: 1,
                        })
                      }
                    >
                      <option value={25}>25</option>
                      <option value={50}>50</option>
                      <option value={100}>100</option>
                    </select>
                  </div>
                  <div className="row-inline">
                    <button
                      type="button"
                      disabled={current <= 1}
                      onClick={() => update({ ...scope, page: current - 1 })}
                    >
                      Previous
                    </button>
                    <span className="muted tnum">
                      Page {current} of {Math.max(1, Math.ceil(t.n / pageSize))}
                    </span>
                    <button
                      type="button"
                      disabled={current * pageSize >= t.n}
                      onClick={() => update({ ...scope, page: current + 1 })}
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}

          <p className="muted" style={{ fontSize: 12 }}>
            UTC opening cohorts · First recorded activity through {stamp(at)}.
            Unresolved deals exclude undocumented closures. Amounts reflect
            latest visible INR observation.
          </p>
        </>
      )}

      {/* Quick Opportunity Preview Slide-Over */}
      <SlideDrawer
        open={Boolean(previewDeal)}
        title={
          previewDeal
            ? `${previewDeal.id} · ${previewDeal.name || "Unknown"}`
            : ""
        }
        onClose={() => setPreviewDeal(null)}
      >
        {previewDeal && (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div className="row-inline">
              <span className={"pill " + (previewDeal.outcome || "")}>
                {previewDeal.outcome || "Open (unresolved)"}
              </span>
              <span className="pill">
                {previewDeal.stage || "Stage unknown"}
              </span>
              {previewDeal.missing && (
                <span className="pill warning">Incomplete profile</span>
              )}
            </div>
            <dl
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 12,
                margin: 0,
              }}
            >
              <div>
                <dt className="muted">Known Amount</dt>
                <dd
                  className="tnum"
                  style={{ margin: "2px 0 0", fontWeight: 680, fontSize: 18 }}
                >
                  {exactINR(previewDeal.amount)}
                </dd>
              </div>
              <div>
                <dt className="muted">Inactivity</dt>
                <dd
                  className="tnum"
                  style={{ margin: "2px 0 0", fontWeight: 680, fontSize: 18 }}
                >
                  {previewDeal.idle} days
                </dd>
              </div>
              <div>
                <dt className="muted">Opened</dt>
                <dd className="tnum" style={{ margin: "2px 0 0" }}>
                  {stamp(previewDeal.opened).slice(0, 10)}
                </dd>
              </div>
              <div>
                <dt className="muted">Owner</dt>
                <dd style={{ margin: "2px 0 0" }}>{previewDeal.rep || "—"}</dd>
              </div>
              <div>
                <dt className="muted">Industry</dt>
                <dd style={{ margin: "2px 0 0" }}>
                  {previewDeal.industry || "—"}
                </dd>
              </div>
              <div>
                <dt className="muted">Channel / Region</dt>
                <dd style={{ margin: "2px 0 0" }}>
                  {previewDeal.channel || "—"} · {previewDeal.region || "—"}
                </dd>
              </div>
            </dl>
            <div className="row-inline" style={{ marginTop: 8 }}>
              <button
                type="button"
                className="primary"
                onClick={() => {
                  const target = previewDeal.id;
                  setPreviewDeal(null);
                  inspect(target);
                }}
              >
                Open Full Deal Autopsy <ArrowUpRight />
              </button>
            </div>
          </div>
        )}
      </SlideDrawer>
    </div>
  );
}

function Movement({ body }: { body: string }) {
  const [flow, set] =
    useState<{ stage: string; previous: string; n: number }[]>();
  const [error, fail] = useState(false);
  useEffect(() => {
    const c = new AbortController();
    api("/movement", {
      signal: c.signal,
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
    })
      .then((v) => {
        if (!c.signal.aborted) set(v);
      })
      .catch(() => fail(true));
    return () => c.abort();
  }, [body]);
  if (error) return <p className="muted">Stage movement unavailable.</p>;
  return flow ? (
    <Plot
      wide
      tall
      title="Stage Movement · Observed Transitions"
      subtitle="Each visible change counts once. Consecutive repeats are skipped. A deal can contribute several transitions, including returns."
      kind="sankey"
      labels={flow.map((r) => r.previous + " → " + r.stage)}
      series={{ Transitions: flow.map((r) => r.n) }}
    />
  ) : (
    <div className="card wide" role="status">
      <p className="muted">Reading stage transitions…</p>
    </div>
  );
}
