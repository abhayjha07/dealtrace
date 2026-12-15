import { useState } from "react";
import { api, useData, stamp } from "./api";
type Info = {
  provider: string;
  configured: boolean;
  verified: string | null;
  model: string | null;
  fallback: boolean;
};
export default function Provider() {
  const { data, status } = useData<Info>("/provider");
  const [result, set] = useState<Info>(),
    [error, fail] = useState(""),
    [busy, spin] = useState(false);
  const v = result || data;
  if (!v) return status;
  return (
    <div className="tile">
      <div className="row">
        <h2>{v.provider}</h2>
        <small>
          {error
            ? "Verification failed"
            : v.verified
              ? "Routing verified"
              : v.configured
                ? "Not verified"
                : "Rules-based mode active"}
        </small>
      </div>
      <p>
        Model · {v.model || "No model configured"}　/　Last successful routing
        check · {v.verified ? stamp(v.verified) : "None this session"}
      </p>
      <p>
        Local rules support analytics queries, evidence drill-down and model
        replay. Configured providers can classify questions and select
        observations for deal analysis. The server validates tool names and
        evidence references.
      </p>
      <p>
        Set ANALYST_URL, ANALYST_MODEL and ANALYST_KEY in the server environment
        and restart FastAPI. Only configure a trusted endpoint. Deal analysis
        can send visible CRM details. Credentials stay server-side.
      </p>
      {v.configured && (
        <button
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
          Verify with a synthetic question
        </button>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
