import { useState } from "react";
import { useData } from "./api";
import { Plot } from "./Visual";
import { download } from "./Investigation";
import { Download, FileText } from "lucide-react";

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

const LIMITATIONS: Record<string, string> = {
  India:
    "Synthetic chronological replay (day-14 snapshot). Independent outcome noise limits ranking skill (AUC 0.591). Calibration does not imply high discrimination. Never use for real customer decisions.",
  Maven:
    "Fictional CRM benchmark without event recording timestamps. The constant prior outperformed higher-capacity learners on validation log loss; its 0.777 F1 reflects class prevalence with 0.500 ranking skill.",
  Salvirt:
    "448 retrospective B2B records with 83 exact duplicate feature rows kept grouped across folds. No event timestamps or independent temporal holdout.",
};

import { Explain, type Topic } from "./Help";
export function Lab() {
  const { data, status } = useData<Report[]>("/models");
  const [index, pick] = useState(0);
  if (!data) return status;
  const d = data[index];
  if (!d)
    return (
      <div className="card">
        <h2>No saved model evaluations</h2>
        <p className="muted" style={{ marginTop: 6 }}>
          Run <code>python -m app.training</code> locally to generate offline
          evaluations.
        </p>
      </div>
    );

  const m = d.metrics.Selected;
  const s = d.splits[0];
  const [[tn, fp], [fn, tp]] = m.matrix;
  const totalPred = Math.max(1, tn + fp + fn + tp);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="page-header">
        <div>
          <h1>Model Lab · Offline Evaluation</h1>
          <p className="muted">
            Frozen temporal and grouped partitions · fixed 0.50 classification
            threshold · no live retraining
          </p>
        </div>
        <div className="row-inline">
          <button
            type="button"
            onClick={() =>
              download(d.name + ".json", JSON.stringify(d, null, 2))
            }
          >
            <Download /> Download JSON
          </button>
          <a
            className="primary"
            href={__DEMO__ ? "./models.pdf" : "/api/models.pdf"}
            download
          >
            <FileText /> All evaluations PDF
          </a>
        </div>
      </div>

      {/* Dataset Tabs */}
      <div className="seg-tabs" role="tablist" aria-label="Evaluation datasets">
        {data.map((v, i) => (
          <button
            key={v.name}
            type="button"
            role="tab"
            aria-selected={index === i}
            onClick={() => pick(i)}
          >
            {v.name}
          </button>
        ))}
      </div>

      {/* Summary & Limitations */}
      <section className="card">
        <div className="row-between" style={{ marginBottom: 10 }}>
          <div>
            <span className="muted">
              {
                [
                  "Synthetic replay · chronological holdout",
                  "Fictional · account & time holdout",
                  "Anonymized · grouped cross-validation",
                ][["India", "Maven", "Salvirt"].indexOf(d.name)]
              }
            </span>
            <h2 style={{ fontSize: 20, marginTop: 2 }}>
              {d.model} · {m.auc.toFixed(3)} ROC-AUC
              {d.auc_interval && (
                <span
                  className="muted tnum"
                  style={{ fontSize: 13, fontWeight: 500 }}
                >
                  (95% CI: {d.auc_interval.map((v) => v.toFixed(3)).join("–")})
                </span>
              )}
            </h2>
          </div>
          <div className="row-inline">
            <span className="pill tnum">{d.rows.toLocaleString()} rows</span>
            <span className="pill tnum">{s.train} train</span>
            <span className="pill tnum">{s.validation} val</span>
            <span className="pill tnum">
              {s.test} test{d.name === "Salvirt" ? " (fold 1)" : ""}
            </span>
            <span className="pill tnum">
              {(100 * d.coverage).toFixed(1)}% evaluated
            </span>
            <span className="pill tnum">
              {(d.prevalence * 100).toFixed(1)}% positive
            </span>
          </div>
        </div>

        <p className="muted" style={{ marginBottom: 10 }}>
          {d.method}
        </p>

        <div className="info-banner" style={{ marginBottom: 14 }}>
          <span>
            <strong>Methodological limitation:</strong>{" "}
            {LIMITATIONS[d.name] ?? "Offline retrospective benchmark only."}
          </span>
        </div>

        <div className="table-wrap">
          <table className="data-grid">
            <thead>
              <tr>
                {[
                  "Classifier",
                  "ROC-AUC",
                  "PR-AUC",
                  "Avg Prec.",
                  "Precision",
                  "Recall",
                  "F1",
                  "Balanced",
                  "Brier",
                  "Log Loss",
                  "ECE",
                ].map((k) => (
                  <th scope="col" key={k}>
                    {k}
                    {["ROC-AUC", "Precision", "Recall", "F1", "Brier"].includes(
                      k,
                    ) && (
                      <Explain
                        topic={
                          (k === "F1"
                            ? "F1 score"
                            : k === "Brier"
                              ? "Brier score"
                              : k) as Topic
                        }
                        value={
                          "Selected · " +
                          (
                            {
                              "ROC-AUC": m.auc,
                              Precision: m.precision,
                              Recall: m.recall,
                              F1: m.f1,
                              Brier: m.brier,
                            } as Record<string, number>
                          )[k].toFixed(3)
                        }
                      />
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Object.entries(d.metrics).map(([k, r]) => (
                <tr key={k} className={k === "Selected" ? "row-selected" : ""}>
                  <td>
                    <strong>{k}</strong>
                  </td>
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
                    <td key={i} className="tnum">
                      {v.toFixed(3)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="plots-grid">
        <div className="row-inline">
          Calibration <Explain topic="Calibration" /> Model eligibility{" "}
          <Explain topic="Model eligibility" />
        </div>
        <Plot
          title="Calibration Curve · Selected Model"
          subtitle={`Weighted ECE ${m.ece.toFixed(3)} · Brier ${m.brier.toFixed(3)} (dot size reflects bin sample count)`}
          kind="calibration"
          labels={m.bins.map((b) => b[0].toFixed(2))}
          calibrationBins={m.bins}
          series={{
            Observed: m.bins.map((b) => b[1]),
            Reference: m.bins.map((b) => b[0]),
          }}
        />

        {/* Interactive Accessible 2x2 Confusion Matrix */}
        <section
          className="card"
          aria-label="Confusion matrix at 0.5 threshold"
        >
          <div className="card-header">
            <div>
              <h2>Confusion Matrix · Threshold 0.50</h2>
              <p className="muted">
                {d.name === "Salvirt"
                  ? "Pooled across 3×5 grouped CV folds"
                  : "Held-out evaluation partition"}{" "}
                ({totalPred.toLocaleString()} predictions)
              </p>
            </div>
            <span className="pill tnum">
              Bal. Acc. {(m.balanced * 100).toFixed(1)}%
            </span>
          </div>

          <div className="cm-grid">
            <div />
            <div
              className="muted"
              style={{ textAlign: "center", fontWeight: 620 }}
            >
              Predicted Lost (0)
            </div>
            <div
              className="muted"
              style={{ textAlign: "center", fontWeight: 620 }}
            >
              Predicted Won (1)
            </div>

            <div
              className="muted"
              style={{
                display: "flex",
                alignItems: "center",
                fontWeight: 620,
              }}
            >
              Actual Lost
            </div>
            <div
              className="cm-cell"
              style={{
                background: "var(--positive-soft)",
                borderColor: "var(--positive-border)",
              }}
            >
              <span className="muted">True Negative (TN)</span>
              <strong>{tn.toLocaleString()}</strong>
              <span className="muted">
                {((100 * tn) / totalPred).toFixed(1)}%
              </span>
            </div>
            <div
              className="cm-cell"
              style={{
                background: "var(--negative-soft)",
                borderColor: "var(--negative-border)",
              }}
            >
              <span className="muted">False Positive (FP)</span>
              <strong>{fp.toLocaleString()}</strong>
              <span className="muted">
                {((100 * fp) / totalPred).toFixed(1)}%
              </span>
            </div>

            <div
              className="muted"
              style={{
                display: "flex",
                alignItems: "center",
                fontWeight: 620,
              }}
            >
              Actual Won
            </div>
            <div
              className="cm-cell"
              style={{
                background: "var(--negative-soft)",
                borderColor: "var(--negative-border)",
              }}
            >
              <span className="muted">False Negative (FN)</span>
              <strong>{fn.toLocaleString()}</strong>
              <span className="muted">
                {((100 * fn) / totalPred).toFixed(1)}%
              </span>
            </div>
            <div
              className="cm-cell"
              style={{
                background: "var(--positive-soft)",
                borderColor: "var(--positive-border)",
              }}
            >
              <span className="muted">True Positive (TP)</span>
              <strong>{tp.toLocaleString()}</strong>
              <span className="muted">
                {((100 * tp) / totalPred).toFixed(1)}%
              </span>
            </div>
          </div>
        </section>

        <Plot
          title="Permutation Importance · Δ Log Loss"
          subtitle="Seeded single-pass feature shuffle on test set"
          kind="hbar"
          labels={Object.keys(d.importance)}
          series={{ "Δ Log Loss": Object.values(d.importance) }}
        />

        <Plot
          title="Segment Brier Score"
          subtitle="Lower values indicate closer probability calibration"
          labels={Object.keys(d.segments)}
          series={{ Brier: Object.values(d.segments).map((v) => v.brier) }}
        />
      </div>

      {/* Provenance & High-Error Examples */}
      <section className="card">
        <div className="card-header">
          <h2>Provenance & Training Record · {d.version}</h2>
          <span className="muted tnum">{d.trained}</span>
        </div>
        <p className="muted" style={{ marginBottom: 8 }}>
          <strong>Encoded Features:</strong> {d.features.join(", ")}
        </p>
        <p className="muted" style={{ marginBottom: 12 }}>
          One-hot encoding fitted strictly within training folds. Day-14 value
          band is floor(log₂ INR), contacts count visible records, and recency
          counts four-day intervals since last interaction.
        </p>
        {d.errors.length > 0 && (
          <div style={{ marginBottom: 12 }}>
            <h3 style={{ marginBottom: 6 }}>
              Representative High-Error Predictions
            </h3>
            <div className="row-inline">
              {d.errors.map((e) => (
                <span key={e.row} className="pill tnum">
                  Row {e.row} · score {e.score.toFixed(3)} · observed{" "}
                  {e.observed}
                </span>
              ))}
            </div>
          </div>
        )}
        <div
          className="mono muted"
          style={{ fontSize: 11.5, display: "grid", gap: 4 }}
        >
          <div>Data SHA-256: {d.data}</div>
          <div>Artifact SHA-256: {d.sha}</div>
        </div>
      </section>
    </div>
  );
}
