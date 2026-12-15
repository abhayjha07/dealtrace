import { ArrowUpRight } from "lucide-react";
import { stamp } from "./api";
import { label, type Sources } from "./sources";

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
