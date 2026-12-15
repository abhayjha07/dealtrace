import { useState } from "react";
import { Plot, compact } from "./Visual";
import { useData } from "./api";
import { download } from "./Investigation";
import {
  knobs,
  initial,
  simulate,
  quarter,
  read,
  type Inputs,
} from "./assumptions";
import { Saved } from "./Saved";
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
const cash = (n: number) => "₹" + compact(n);
const exact = (n: number) => "₹" + Math.round(n).toLocaleString("en-IN");
const names: Record<string, string> = {
  naive: "Prior month",
  moving: "Three-month mean",
  seasonal: "Last year",
  weighted: "Weighted pipeline",
  expected: "Equal blend",
};
export default function Planning({
  batch,
  at,
  historical,
  scenario,
  inspect,
}: {
  batch: string;
  at: string;
  scenario: boolean;
  historical: boolean;
  inspect: (id: string) => void;
}) {
  const { data, status } = useData<Ledger>(
    "/forecast?batch=" + batch + "&as_of=" + encodeURIComponent(at),
  );
  const [selected, select] = useState("");
  if (!data) return status;
  if (data.unavailable) return <div className="tile">{data.unavailable}</div>;
  const f = data.forecast;
  if (scenario)
    return (
      <Scenarios
        historical={historical}
        f={f}
        storage={"scenarios-" + batch + "-" + f.month}
      />
    );
  const rows = data.history.filter((r) => r.expected !== undefined);
  const chosen = rows.find((r) => r.month === selected) ?? rows.at(-1);
  const quarters: Record<string, number> = {};
  data.history.forEach((r) => {
    const k = quarter(r.month);
    quarters[k] = (quarters[k] || 0) + r.actual;
  });
  const interval =
    f.low == null
      ? "Less than six errors"
      : cash(f.low) + " – " + cash(f.high!);
  return (
    <>
      <div className="heroBand">
        <div>
          <div className="eyebrow">Generated India · {f.month} replay</div>
          <h1>{f.expected == null ? "Unavailable" : cash(f.expected)}</h1>
          <div>Expected monthly won value</div>
        </div>
        <div>
          <div className="eyebrow">Empirical downside – upside</div>
          <h2>{interval}</h2>
          <p>10th and 90th residual ranks · up to 18 past errors</p>
        </div>
        <button
          onClick={() =>
            download(
              "forecast-" + f.month + ".json",
              JSON.stringify(data, null, 2),
            )
          }
        >
          Download ledger
        </button>
        {(!__DEMO__ || Date.parse(at) >= Date.parse("2026-12-15")) && (
          <a
            className="pdf"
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
            Forecast PDF
          </a>
        )}
      </div>
      <div className="kpis">
        {[
          ["Opening pipeline", cash(f.pipeline), f.open_count + " unresolved"],
          [
            "Realization",
            (100 * f.weight).toFixed(2) + "%",
            "Prior six months",
          ],
          ["Pipeline method", cash(f.weighted), "Value × realization"],
          ["Recent pace", cash(f.moving), "Three-month mean"],
        ].map(([k, v, n]) => (
          <div key={k}>
            <span>{k}</span>
            <strong key={v}>{v}</strong>
            <span>{n}</span>
          </div>
        ))}
      </div>
      <p>
        Fixed 50/50 blend of pipeline and recent pace. Only complete recording
        months before {f.month} are used. The generated history ends in November
        2026. Apply a past UTC date to replay that month. Estimates are
        illustrative.
      </p>
      <div className="plots">
        <Plot
          wide
          title="Recorded wins vs forecast · INR"
          labels={rows.map((r) => r.month)}
          kind="line"
          pick={select}
          series={{
            Actual: rows.map((r) => r.actual),
            Blend: rows.map((r) => r.expected),
            Pipeline: rows.map((r) => r.weighted),
          }}
        />
      </div>
      {chosen && (
        <div className="tile">
          <div className="row wrap">
            <h2>Replay evidence</h2>
            <select
              aria-label="Replay month"
              value={chosen.month}
              onChange={(e) => select(e.target.value)}
            >
              {rows.map((r) => (
                <option key={r.month}>{r.month}</option>
              ))}
            </select>
          </div>
          <p>
            {exact(chosen.expected)} forecast · {exact(chosen.actual)} recorded
            · {chosen.sources.length} closures supporting realized revenue
          </p>
          <details>
            <summary>Inspect closing events</summary>
            <div className="tools">
              {chosen.sources.map((s) => (
                <button key={s} onClick={() => inspect(s.split("-")[0])}>
                  {s}
                </button>
              ))}
            </div>
          </details>
        </div>
      )}
      <div className="plots">
        <Plot
          title="Monthly recorded wins · INR"
          labels={data.history.map((r) => r.month)}
          series={{ Revenue: data.history.map((r) => r.actual) }}
        />
        <Plot
          title="Calendar quarters · last may be partial"
          labels={Object.keys(quarters)}
          series={{ Revenue: Object.values(quarters) }}
        />
      </div>
      <div className="tile">
        <h2>Rolling backtest · {data.evaluated} months</h2>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Method</th>
                <th>MAE</th>
                <th>RMSE</th>
                <th>WAPE</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(data.metrics).map(
                ([k, m]) =>
                  m && (
                    <tr key={k}>
                      <td>{names[k]}</td>
                      <td>{exact(m.mae)}</td>
                      <td>{exact(m.rmse)}</td>
                      <td>
                        {m.wape == null ? "—" : (100 * m.wape).toFixed(2) + "%"}
                      </td>
                    </tr>
                  ),
              )}
            </tbody>
          </table>
        </div>
        <p>
          Weighted absolute percentage error divides total absolute error by
          total observed revenue. No percentage is shown for zero total revenue.
        </p>
      </div>
    </>
  );
}
function Scenarios({
  f,
  storage,
  historical,
}: {
  f: Month;
  storage: string;
  historical: boolean;
}) {
  const [inputs, set] = useState(initial),
    [saved, list] = useState(() => (historical ? [] : read<Inputs>(storage)));
  const r = simulate(f.expected, inputs);
  const values = [
    { name: "Baseline", value: initial },
    { name: "Working case", value: inputs },
    ...saved,
  ].map((o) => ({ ...o, ...simulate(f.expected, o.value) }));
  return (
    <>
      <div className="row wrap">
        <div className="kicker">Hypothetical · India · {f.month}</div>
        <div className="tools">
          {!historical && (
            <Saved
              storage={storage}
              apply={set}
              value={inputs}
              onChange={list}
            />
          )}
          <button onClick={() => set(initial)}>Reset</button>
          <button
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
            Export
          </button>
        </div>
      </div>
      <div className="kpis">
        {[
          ["Baseline", cash(f.expected)],
          ["Scenario", cash(r.revenue)],
          ["Revenue change", cash(r.difference)],
          [
            "Relative change",
            r.percent == null ? "—" : r.percent.toFixed(1) + "%",
          ],
        ].map(([k, v]) => (
          <div key={k}>
            <span>{k}</span>
            <strong key={v}>{v}</strong>
          </div>
        ))}
      </div>
      <div className="plots">
        <div className="tile">
          <h2>Adjust assumptions</h2>
          {knobs.map(([k, label, min, max, unit]) => (
            <label key={k} className="knob">
              {label} ({unit})
              <input
                aria-label={label + " slider"}
                type="range"
                min={min}
                max={max}
                value={inputs[k]}
                onChange={(e) => set({ ...inputs, [k]: +e.target.value })}
              />
              <input
                aria-label={label}
                type="number"
                value={inputs[k]}
                min={min}
                max={max}
                onChange={(e) =>
                  set({
                    ...inputs,
                    [k]: Math.min(
                      max,
                      Math.max(min, Math.round(+e.target.value)),
                    ),
                  })
                }
              />
            </label>
          ))}
        </div>
        <Plot
          title="One change at a time · Δ INR"
          labels={[
            "Rate",
            "Size",
            "Volume",
            "Discount",
            "Cycle",
            "Delay",
            "Reps",
          ]}
          series={{
            Difference: knobs
              .slice(0, 7)
              .map(
                ([k]) =>
                  simulate(f.expected, { ...initial, [k]: inputs[k] })
                    .difference,
              ),
          }}
        />
      </div>
      <div className="tile">
        <h2>Compare cases</h2>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Case</th>
                <th>Revenue</th>
                <th>Difference</th>
                <th>New monthly costs</th>
              </tr>
            </thead>
            <tbody>
              {values.map((v, i) => (
                <tr key={i}>
                  <td>{v.name}</td>
                  <td>{exact(v.revenue)}</td>
                  <td>{exact(v.difference)}</td>
                  <td>
                    {v.cost === null ? "Supply cost per rep" : exact(v.cost)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          Revenue = baseline × relative conversion × relative contract size × (1
          − discount) × throughput. Throughput = min(relative leads, 1 + extra
          reps / 12) ÷ (1 − cycle reduction) ÷ (1 − 0.1 × delay reduction).
          Follow-up is assumed to consume 10% of the cycle. Only incremental rep
          costs are estimated. Assumptions are hypothetical and are not causal
          model outputs.
        </p>
      </div>
    </>
  );
}
