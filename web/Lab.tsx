import { useState } from "react";
import { useData } from "./api";
import { Plot } from "./Visual";
import { download } from "./Investigation";
type Metric = {
  auc: number;
  ap: number;
  pr: number;
  precision: number;
  recall: number;
  f1: number;
  balanced: number;
  brier: number;
  loss: number;
  ece: number;
  bins: number[][];
  matrix: number[][];
};
type Report = {
  name: string;
  version: string;
  model: string;
  method: string;
  metrics: Record<string, Metric>;
  features: string[];
  trained: string;
  rows: number;
  eligible: number;
  prevalence: number;
  coverage: number;
  splits: { train: number; validation: number; test: number }[];
  importance: Record<string, number>;
  segments: Record<string, { n: number; brier: number }>;
  errors: { row: number; observed: number; score: number }[];
  data: string;
  sha: string;
  auc_interval: number[];
};
export function Lab() {
  const { data, status } = useData<Report[]>("/models");
  const [index, pick] = useState(0);
  if (!data) return status;
  const d = data[index];
  if (!d) return <p>No saved models. Run python -m app.training.</p>;
  const m = d.metrics.Selected,
    s = d.splits[0];
  return (
    <>
      <div className="row wrap">
        <div className="tools">
          {data.map((v, i) => (
            <button
              key={v.name}
              aria-pressed={index === i}
              onClick={() => pick(i)}
            >
              {v.name}
            </button>
          ))}
        </div>
        <button
          onClick={() => download(d.name + ".json", JSON.stringify(d, null, 2))}
        >
          Download evaluation
        </button>
        <a
          className="pdf"
          href={__DEMO__ ? "./models.pdf" : "/api/models.pdf"}
          download
        >
          All evaluations · PDF
        </a>
      </div>
      <div className="tile">
        <div className="kicker">
          {
            [
              "Synthetic replay · chronological holdout",
              "Fictional · account & time holdout",
              "Anonymized · grouped cross-validation",
            ][["India", "Maven", "Salvirt"].indexOf(d.name)]
          }
        </div>
        <h1>
          {d.model} · {m.auc.toFixed(3)} ROC-AUC
        </h1>
        <p>
          {d.method}{" "}
          {d.auc_interval &&
            "95% bootstrap interval " +
              d.auc_interval.map((v) => v.toFixed(3)).join("–") +
              "."}{" "}
          No production validation. Trapezoidal PR-AUC can overstate tied
          scores. Compare average precision for the constant baseline.
        </p>
        <div className="tools">
          {[
            d.rows + " rows",
            s.train + " train",
            s.validation + " validation",
            s.test + " test" + (d.name === "Salvirt" ? " · first fold" : ""),
            (100 * d.coverage).toFixed(1) + "% evaluated",
            (d.prevalence * 100).toFixed(1) + "% positive",
          ].map((t) => (
            <small key={t}>{t}</small>
          ))}
        </div>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {[
                  "Classifier",
                  "ROC-AUC",
                  "PR-AUC",
                  "Avg precision",
                  "Precision",
                  "Recall",
                  "F1",
                  "Balanced",
                  "Brier",
                  "Log loss",
                  "ECE",
                ].map((k) => (
                  <th key={k}>{k}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Object.entries(d.metrics).map(([k, r]) => (
                <tr key={k}>
                  <td>{k}</td>
                  {[
                    r.auc,
                    r.pr,
                    r.ap,
                    r.precision,
                    r.recall,
                    r.f1,
                    r.balanced,
                    r.brier,
                    r.loss,
                    r.ece,
                  ].map((v, i) => (
                    <td key={i}>{v.toFixed(3)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className="plots">
        <Plot
          title="Calibration · selected"
          kind="line"
          labels={m.bins.map((b) => b[0].toFixed(2))}
          series={{
            Observed: m.bins.map((b) => b[1]),
            Reference: m.bins.map((b) => b[0]),
          }}
        />
        <Plot
          title="Confusion counts · 0.5"
          labels={["Actual negative", "Actual positive"]}
          series={{
            Negative: m.matrix.map((r) => r[0]),
            Positive: m.matrix.map((r) => r[1]),
          }}
        />
        <Plot
          title="Permutation · Δ log loss"
          labels={Object.keys(d.importance)}
          series={{ Change: Object.values(d.importance) }}
        />
        <Plot
          title="Segment Brier score"
          labels={Object.keys(d.segments)}
          series={{ Brier: Object.values(d.segments).map((v) => v.brier) }}
        />
      </div>
      <div className="tile">
        <h2>Model record · {d.version}</h2>
        <p>
          {d.trained} · {d.features.join(", ")}
        </p>
        <p>
          One-hot encoding fitted within training partitions. Day-14 value band
          is floor(log₂ INR), contacts count visible records and recency counts
          four-day intervals since the last observed interaction.
        </p>
        {d.errors.length > 0 && <h2>High-error examples</h2>}
        {d.errors.map((e) => (
          <p key={e.row}>
            Row {e.row} · score {e.score.toFixed(3)} · observed {e.observed}
          </p>
        ))}
        <p>Data SHA-256 {d.data}</p>
        <p>Artifact SHA-256 {d.sha}</p>
      </div>
    </>
  );
}
