import { useState } from "react";
import { Explain } from "./Help";
import { Plot } from "./Visual";
import { useData, stamp } from "./api";
import { download } from "./Investigation";
import { compactCurrency, exactINR } from "./format";
import {
  knobs,
  initial,
  simulate,
  quarter,
  read,
  type Inputs,
} from "./assumptions";
import { Saved } from "./Saved";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  RotateCcw,
} from "lucide-react";

type Month = {
  month: string;
  actual: number;
  pipeline: number;
  open_count: number;
  weight: number;
  weighted: number;
  expected: number;
  moving: number;
  low?: number;
  high?: number;
  sources: string[];
};

type Ledger = {
  forecast: Month;
  history: Month[];
  evaluated: number;
  unavailable?: string;
  metrics: Record<
    string,
    { mae: number; rmse: number; wape: number | null } | null
  >;
};

const names: Record<string, string> = {
  naive: "Prior month",
  moving: "Three-month mean",
  seasonal: "Same month last year",
  weighted: "Weighted opening pipeline",
  expected: "Fixed 50/50 blend (displayed)",
};

export default function Planning({
  batch,
  at,
  historical,
  scenario,
  uplift = 0,
  inspect,
}: {
  batch: string;
  at: string;
  uplift?: number;
  scenario: boolean;
  historical: boolean;
  inspect: (id: string) => void;
}) {
  const { data, status } = useData<Ledger>(
    "/forecast?batch=" + batch + "&as_of=" + encodeURIComponent(at),
  );
  const [selected, select] = useState("");
  const [granularity, setGranularity] = useState<"monthly" | "quarterly">(
    "monthly",
  );

  if (!data) return status;
  if (data.unavailable)
    return (
      <div className="card">
        <h2>Forecast unavailable for this selection</h2>
        <p className="muted" style={{ marginTop: 6 }}>
          {data.unavailable}
        </p>
      </div>
    );

  const f = data.forecast;
  if (scenario) {
    return (
      <Scenarios
        uplift={uplift}
        historical={historical}
        f={f}
        storage={"scenarios-" + batch + "-" + f.month}
      />
    );
  }

  const rows = data.history.filter((r) => r.expected !== undefined);
  const chosen = rows.find((r) => r.month === selected) ?? rows.at(-1);
  const chosenIdx = chosen
    ? rows.findIndex((r) => r.month === chosen.month)
    : -1;

  const totals = new Map<
    string,
    { actual: number; expected: number; months: number }
  >();
  for (const r of rows) {
    const k = quarter(r.month);
    const q = totals.get(k) ?? { actual: 0, expected: 0, months: 0 };
    q.months++;
    q.actual += r.actual;
    q.expected += r.expected;
    totals.set(k, q);
  }
  const quarters = Object.fromEntries(
    [...totals].filter(([, q]) => q.months === 3),
  );
  const interval =
    f.low == null
      ? "Requires 6+ prior residuals"
      : `${compactCurrency(f.low)} – ${compactCurrency(f.high!)}`;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="page-header">
        <div>
          <h1>Revenue Forecast · {f.month}</h1>
          <p className="muted">
            Recognition-month replay · strictly uses events recorded before{" "}
            {f.month}-01 UTC (Cutoff: {stamp(at)})
          </p>
        </div>
        <div className="row-inline">
          <button
            type="button"
            onClick={() =>
              download(
                "forecast-" + f.month + ".json",
                JSON.stringify(data, null, 2),
              )
            }
          >
            <Download /> Download ledger
          </button>
          {(!__DEMO__ || Date.parse(at) >= Date.parse("2026-12-15")) && (
            <a
              className="primary"
              download
              href={
                __DEMO__
                  ? "./forecast.pdf"
                  : "/api/forecast.pdf?batch=" +
                    encodeURIComponent(batch) +
                    "&as_of=" +
                    encodeURIComponent(at)
              }
            >
              <FileText /> Forecast PDF
            </a>
          )}
        </div>
      </div>

      {/* Primary KPI Strip */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-top">
            <span>Expected Won Value</span>
            <Explain
              topic="Forecast blend"
              value={
                "(" +
                compactCurrency(f.weighted) +
                " + " +
                compactCurrency(f.moving) +
                ") ÷ 2 ≈ " +
                compactCurrency(f.expected)
              }
            />
            <span className="pill accent">50/50</span>
          </div>
          <div className="kpi-value">
            {f.expected == null ? "Unavailable" : compactCurrency(f.expected)}
          </div>
          <div className="kpi-sub">
            <span>
              Empirical 10–90% range: {interval}
              <Explain topic="Forecast uncertainty" value={interval} />
            </span>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-top">
            <span>Opening Pipeline</span>
          </div>
          <div className="kpi-value">{compactCurrency(f.pipeline)}</div>
          <div className="kpi-sub">
            <span className="tnum">
              {f.open_count.toLocaleString()} unresolved
            </span>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-top">
            <span>Trailing Realization</span>
            <Explain
              topic="Pipeline realization"
              value={(100 * f.weight).toFixed(2) + "%"}
            />
          </div>
          <div className="kpi-value tnum">
            {f.weight == null ? "—" : (100 * f.weight).toFixed(2) + "%"}
          </div>
          <div className="kpi-sub">
            <span>Trailing 6-month open conversion</span>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-top">
            <span>Pipeline Method</span>
          </div>
          <div className="kpi-value">{compactCurrency(f.weighted)}</div>
          <div className="kpi-sub">
            <span>Opening pipeline × realization</span>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-top">
            <span>Recent Pace</span>
          </div>
          <div className="kpi-value">{compactCurrency(f.moving)}</div>
          <div className="kpi-sub">
            <span>
              Prior 3-month actual mean <Explain topic="Realized month" />
            </span>
          </div>
        </div>
      </div>

      {/* Interactive Chart: Monthly vs Quarterly with Uncertainty Band */}
      {granularity === "monthly" ? (
        <Plot
          wide
          tall
          title="Recorded Wins vs Rolling Blend Forecast · ₹"
          subtitle="Shaded band shows empirical 10th–90th percentile of trailing 18 signed forecast errors (no nominal coverage guarantee)"
          labels={rows.map((r) => r.month)}
          kind="line"
          unit="currency"
          zoomable
          bandLow={rows.map((r) => r.low ?? null)}
          bandHigh={rows.map((r) => r.high ?? null)}
          pick={select}
          series={{
            Actual: rows.map((r) => r.actual),
            "50/50 Blend": rows.map((r) => r.expected),
            "Weighted Pipeline": rows.map((r) => r.weighted),
          }}
          controls={
            <div className="seg-tabs" role="tablist" aria-label="Granularity">
              <button
                type="button"
                role="tab"
                aria-selected={true}
                onClick={() => setGranularity("monthly")}
              >
                Monthly
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={false}
                onClick={() => setGranularity("quarterly")}
              >
                Quarterly
              </button>
            </div>
          }
        />
      ) : (
        <Plot
          wide
          tall
          title="Complete quarters · Three recorded months and three forecasts"
          labels={Object.keys(quarters)}
          kind="bar"
          unit="currency"
          series={{
            "Actual Revenue": Object.values(quarters).map((q) => q.actual),
            "Summed Monthly Forecasts": Object.values(quarters).map(
              (q) => q.expected,
            ),
          }}
          controls={
            <div className="seg-tabs" role="tablist" aria-label="Granularity">
              <button
                type="button"
                role="tab"
                aria-selected={false}
                onClick={() => setGranularity("monthly")}
              >
                Monthly
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={true}
                onClick={() => setGranularity("quarterly")}
              >
                Quarterly
              </button>
            </div>
          }
        />
      )}

      <div className="plots-grid">
        {/* Interactive Replay Evidence Navigator */}
        {chosen && (
          <section className="card">
            <div className="card-header">
              <div>
                <h2>Replay Evidence · {chosen.month}</h2>
                <p className="muted">
                  Inspect closures supporting realized monthly revenue
                </p>
              </div>
              <div className="row-inline">
                <button
                  type="button"
                  aria-label="Previous replay month"
                  disabled={chosenIdx <= 0}
                  onClick={() => select(rows[chosenIdx - 1].month)}
                >
                  <ChevronLeft />
                </button>
                <select
                  aria-label="Replay month"
                  className="select-compact"
                  value={chosen.month}
                  onChange={(e) => select(e.target.value)}
                >
                  {rows.map((r) => (
                    <option key={r.month}>{r.month}</option>
                  ))}
                </select>
                <button
                  type="button"
                  aria-label="Next replay month"
                  disabled={chosenIdx >= rows.length - 1}
                  onClick={() => select(rows[chosenIdx + 1].month)}
                >
                  <ChevronRight />
                </button>
              </div>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(3, 1fr)",
                gap: 10,
                marginBottom: 12,
              }}
            >
              <div>
                <div className="muted">Forecast</div>
                <strong className="tnum">{exactINR(chosen.expected)}</strong>
              </div>
              <div>
                <div className="muted">Recorded Actual</div>
                <strong className="tnum">{exactINR(chosen.actual)}</strong>
              </div>
              <div>
                <div className="muted">Signed Error</div>
                <strong
                  className="tnum"
                  style={{
                    color:
                      chosen.actual - chosen.expected >= 0
                        ? "var(--positive)"
                        : "var(--negative)",
                  }}
                >
                  {exactINR(chosen.actual - chosen.expected)}
                </strong>
              </div>
            </div>

            <details open>
              <summary>
                {chosen.sources.length} realized closing event
                {chosen.sources.length === 1 ? "" : "s"}
              </summary>
              <div
                className="chips-row"
                style={{ marginTop: 10, maxHeight: 160, overflowY: "auto" }}
              >
                {chosen.sources.map((s) => (
                  <button
                    type="button"
                    key={s}
                    className="chip-btn"
                    onClick={() => inspect(s.split("-")[0])}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </details>
          </section>
        )}

        {/* Signed Historical Error Breakdown */}
        <Plot
          title="Monthly Signed Forecast Error · (Actual − Blend)"
          subtitle="Positive bars indicate upside surprise; negative bars indicate shortfall"
          labels={rows.map((r) => r.month)}
          kind="diverging"
          unit="currency"
          pick={select}
          series={{
            "Signed Error": rows.map((r) => r.actual - r.expected),
          }}
        />
      </div>

      {/* Backtest Comparison Table + Assumptions */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2>Rolling Out-of-Sample Backtest · {data.evaluated} Months</h2>
            <p className="muted">
              Freezes each forecast before adding actual wins; zero months
              remain in denominator
            </p>
          </div>
        </div>
        <div className="table-wrap">
          <table className="data-grid">
            <thead>
              <tr>
                <th>Forecasting Method</th>
                <th>MAE</th>
                <th>RMSE</th>
                <th>WAPE</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(data.metrics).map(
                ([k, m]) =>
                  m && (
                    <tr
                      key={k}
                      className={k === "expected" ? "row-selected" : ""}
                    >
                      <td>
                        <strong>{names[k]}</strong>
                      </td>
                      <td className="tnum">{exactINR(m.mae)}</td>
                      <td className="tnum">{exactINR(m.rmse)}</td>
                      <td className="tnum">
                        {m.wape == null ? "—" : (100 * m.wape).toFixed(2) + "%"}
                      </td>
                    </tr>
                  ),
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function Scenarios({
  uplift,
  f,
  storage,
  historical,
}: {
  uplift: number;
  f: Month;
  storage: string;
  historical: boolean;
}) {
  const [inputs, setInputs] = useState({ ...initial, conversion: uplift });
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [saved, list] = useState(() =>
    historical ? [] : read<Inputs>(storage),
  );

  const r = simulate(f.expected, inputs);
  const values = [
    { name: "Baseline", value: initial },
    { name: "Working case", value: inputs },
    ...saved,
  ].map((o) => ({ ...o, ...simulate(f.expected, o.value) }));

  const sensitivityVals = knobs
    .slice(0, 7)
    .map(([k]) =>
      Math.round(
        simulate(f.expected, { ...initial, [k]: inputs[k] }).difference,
      ),
    );
  const hasSensitivityChange = sensitivityVals.some((v) => v !== 0);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="page-header">
        <div>
          <h1>Scenario Modeling · {f.month}</h1>
          <p className="muted">
            Hypothetical sensitivity levers applied to {f.month} baseline
            projection ({compactCurrency(f.expected)})
          </p>
        </div>
        <div className="row-inline">
          {!historical && (
            <Saved
              storage={storage}
              apply={(v) => {
                setInputs(v);
                setDrafts({});
              }}
              value={inputs}
              onChange={list}
            />
          )}
          <button
            type="button"
            onClick={() => {
              setInputs(initial);
              setDrafts({});
            }}
          >
            <RotateCcw /> Reset
          </button>
          <button
            type="button"
            onClick={() =>
              download(
                "scenarios.json",
                JSON.stringify(
                  { month: f.month, baseline: f.expected, values },
                  null,
                  2,
                ),
              )
            }
          >
            <Download /> Export
          </button>
        </div>
      </div>

      {/* KPI Summary */}
      <div
        className="kpi-grid"
        style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))" }}
      >
        <div className="kpi-card">
          <div className="kpi-top">
            <span>Baseline Projection</span>
          </div>
          <div className="kpi-value">
            {compactCurrency(f.expected)}
            <Explain
              topic="Conversion rate"
              value={inputs.conversion + "% relative uplift"}
            />
          </div>
          <div className="kpi-sub">
            <span>{f.month} 50/50 blend</span>
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-top">
            <span>Scenario Revenue</span>
          </div>
          <div className="kpi-value">{compactCurrency(r.revenue)}</div>
          <div className="kpi-sub">
            <span>Compounded throughput</span>
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-top">
            <span>Revenue Delta</span>
          </div>
          <div
            className="kpi-value"
            style={{
              color:
                r.difference > 0
                  ? "var(--positive)"
                  : r.difference < 0
                    ? "var(--negative)"
                    : "var(--ink)",
            }}
          >
            {r.difference > 0 ? "+" : ""}
            {compactCurrency(r.difference)}
          </div>
          <div className="kpi-sub">
            <span>
              {r.percent == null
                ? "—"
                : `${r.percent >= 0 ? "+" : ""}${r.percent.toFixed(1)}% vs baseline`}
            </span>
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-top">
            <span>Incremental Rep Cost</span>
          </div>
          <div className="kpi-value">
            {r.cost === null ? "Set cost/rep" : compactCurrency(r.cost)}
          </div>
          <div className="kpi-sub">
            <span className="tnum">{inputs.reps} added seats</span>
          </div>
        </div>
      </div>

      <div className="plots-grid">
        {/* Controls Panel */}
        <section className="card">
          <div className="card-header">
            <h2>Operating Assumptions</h2>
            <span className="muted" style={{ fontSize: 12 }}>
              Sliders & direct numeric input
            </span>
          </div>
          {knobs.map(([k, label, min, max, unit]) => (
            <label key={k} className="knob-row">
              <span>
                {label} <span className="muted">({unit})</span>
              </span>
              <input
                aria-label={label + " slider"}
                type="range"
                min={min}
                max={max}
                step={k === "cost" ? 5000 : 1}
                value={inputs[k]}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setInputs((prev) => ({ ...prev, [k]: val }));
                  setDrafts((d) => ({ ...d, [k]: String(val) }));
                }}
              />
              <input
                aria-label={label}
                type="number"
                value={drafts[k] !== undefined ? drafts[k] : String(inputs[k])}
                min={min}
                max={max}
                onChange={(e) => {
                  const raw = e.target.value;
                  setDrafts((d) => ({ ...d, [k]: raw }));
                  if (raw !== "" && raw !== "-" && !Number.isNaN(Number(raw))) {
                    const clamped = Math.min(
                      max,
                      Math.max(min, Math.round(Number(raw))),
                    );
                    setInputs((prev) => ({ ...prev, [k]: clamped }));
                  }
                }}
                onBlur={() =>
                  setDrafts((d) => {
                    const next = { ...d };
                    delete next[k];
                    return next;
                  })
                }
              />
            </label>
          ))}
        </section>

        {/* Sensitivity Analysis */}
        {hasSensitivityChange ? (
          <Plot
            title="One-Lever Sensitivity · Δ INR vs Baseline"
            subtitle="Isolates each lever independently while holding others at zero"
            kind="diverging"
            unit="currency"
            labels={[
              "Conversion",
              "Contract size",
              "Lead volume",
              "Discount",
              "Cycle time",
              "Follow-up lag",
              "Extra reps",
            ]}
            series={{
              "Revenue Δ": sensitivityVals,
            }}
          />
        ) : (
          <section
            className="card"
            style={{
              display: "grid",
              placeItems: "center",
              textAlign: "center",
            }}
          >
            <div>
              <h2>One-Lever Sensitivity Analysis</h2>
              <p className="muted" style={{ marginTop: 8, maxWidth: 340 }}>
                Adjust any operating assumption on the left to visualize
                individual revenue sensitivity relative to the{" "}
                {compactCurrency(f.expected)} baseline.
              </p>
            </div>
          </section>
        )}
      </div>

      {/* Side-by-Side Cases Comparison */}
      <section className="card">
        <div className="card-header">
          <h2>Compare Saved Scenarios</h2>
          <span className="pill tnum">{values.length} cases</span>
        </div>
        <div className="table-wrap">
          <table className="data-grid">
            <thead>
              <tr>
                <th>Scenario Case</th>
                <th>Projected Revenue</th>
                <th>Delta vs Baseline</th>
                <th>Monthly Incremental Rep Cost</th>
              </tr>
            </thead>
            <tbody>
              {values.map((v, i) => (
                <tr key={i} className={i === 1 ? "row-selected" : ""}>
                  <td>
                    <strong>{v.name}</strong>
                  </td>
                  <td className="tnum">{exactINR(v.revenue)}</td>
                  <td
                    className="tnum"
                    style={{
                      color:
                        v.difference > 0
                          ? "var(--positive)"
                          : v.difference < 0
                            ? "var(--negative)"
                            : "var(--muted)",
                    }}
                  >
                    {v.difference > 0 ? "+" : ""}
                    {exactINR(v.difference)}
                  </td>
                  <td className="tnum">
                    {v.cost === null ? "Supply cost per rep" : exactINR(v.cost)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="muted" style={{ marginTop: 10, fontSize: 12 }}>
          Model identity: Revenue = baseline × (1 + conversion) × (1 + contract
          size) × (1 − discount) × min(1 + leads, 1 + reps/12) ÷ (1 − cycle
          reduction) ÷ (1 − 0.1 × follow-up reduction). Hypothetical sensitivity
          only; not causal.
        </p>
      </section>
    </div>
  );
}
