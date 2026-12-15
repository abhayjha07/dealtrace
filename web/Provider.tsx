import { useState } from "react";
import { api, useData, stamp } from "./api";
import { Plug, CheckCircle2 } from "lucide-react";

type Info = {
  provider: string;
  configured: boolean;
  verified: string | null;
  model: string | null;
  fallback: boolean;
};

export default function Provider() {
  const { data, status } = useData<Info>("/provider");
  const [result, set] = useState<Info>();
  const [error, fail] = useState("");
  const [busy, spin] = useState(false);

  const v = result || data;
  if (!v) return status;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="page-header">
        <div>
          <h1>AI Provider Settings</h1>
          <p className="muted">
            Optional server-side query routing and evidence ranking
            configuration
          </p>
        </div>
      </div>

      <section className="card">
        <div className="card-header">
          <h2>
            <Plug /> {v.provider}
          </h2>
          <span
            className={
              "pill " +
              (error
                ? "negative"
                : v.verified
                  ? "positive"
                  : v.configured
                    ? "warning"
                    : "")
            }
          >
            {error
              ? "Verification failed"
              : v.verified
                ? "Routing verified"
                : v.configured
                  ? "Configured (unverified)"
                  : "Rules-based mode active"}
          </span>
        </div>

        <dl
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
            gap: 12,
            margin: "0 0 14px",
          }}
        >
          <div>
            <dt className="muted">Configured Model</dt>
            <dd style={{ margin: "2px 0 0", fontWeight: 600 }}>
              {v.model || "No external model configured"}
            </dd>
          </div>
          <div>
            <dt className="muted">Last Routing Check</dt>
            <dd className="tnum" style={{ margin: "2px 0 0", fontWeight: 600 }}>
              {v.verified ? stamp(v.verified) : "None this session"}
            </dd>
          </div>
        </dl>

        <p className="muted" style={{ marginBottom: 8 }}>
          Local deterministic rules power analytics queries, evidence citations,
          and replay without credentials. Configured OpenAI-compatible or local
          endpoints (such as Ollama) route questions and rank observations while
          the server enforces strict tool allowlists and SQL groundings.
        </p>
        <p className="muted" style={{ marginBottom: 14 }}>
          Configure <code>ANALYST_URL</code>, <code>ANALYST_MODEL</code>, and{" "}
          <code>ANALYST_KEY</code> in the server environment and restart
          FastAPI. Credentials stay strictly server-side.
        </p>

        {v.configured && (
          <button
            type="button"
            className="primary"
            disabled={busy}
            onClick={async () => {
              spin(true);
              fail("");
              try {
                set(await api("/provider/verify", { method: "POST" }));
              } catch (e) {
                fail((e as Error).message);
              } finally {
                spin(false);
              }
            }}
          >
            <CheckCircle2 />
            {busy ? "Verifying…" : "Verify with synthetic question"}
          </button>
        )}

        {error && (
          <div className="alert-banner" role="alert" style={{ marginTop: 12 }}>
            {error}
          </div>
        )}
      </section>
    </div>
  );
}
