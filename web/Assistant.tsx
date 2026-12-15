import { useRef, useEffect, useState } from "react";
import { api, stamp } from "./api";
import {
  ArrowUpRight,
  Send,
  RotateCcw,
  Download,
  Sparkles,
} from "lucide-react";
import { download } from "./Investigation";
import { Plot } from "./Visual";
import type { Scope } from "./Business";

type AnswerRow = {
  id?: string;
  field: string;
  value: string;
  metric?: number;
  fact: string;
};

type Answer = {
  question: string;
  context: string;
  mode: string;
  tool?: string;
  note: string;
  cutoff: string;
  applied: Scope;
  rows: AnswerRow[];
};

const SUGGESTED_QUESTIONS = [
  "Inactive for 21 days",
  "Show open pipeline and win rate",
  "Compare the last two completed quarters",
  "Which industry had the largest conversion decline?",
  "Which reps have long sales cycles?",
  "What changed in the pipeline since last month?",
  "What are the top deals?",
  "Which channels have the strongest conversion?",
  "Where are deals being lost?",
  "How long is our sales cycle?",
  "Explain the forecast assumptions",
  "Show incomplete records",
];

export function Assistant({
  guided = false,
  body,
  inspect,
  drill,
  go,
}: {
  guided?: boolean;
  body: string;
  inspect: (id: string) => void;
  drill: (scope: Scope) => void;
  go: (page: string) => void;
}) {
  const [q, set] = useState(
    "Which opportunities have been inactive for 14 days?",
  );
  const [history, save] = useState<Answer[]>([]);
  const [busy, spin] = useState(false);
  const [error, fail] = useState("");
  const task = useRef<AbortController | null>(null);
  const latest = history.at(-1);
  const parsedBody = JSON.parse(body);

  useEffect(() => () => task.current?.abort(), []);

  useEffect(() => {
    if (guided) void ask(SUGGESTED_QUESTIONS[0]);
  }, [guided]);
  function cancel() {
    task.current?.abort();
    spin(false);
  }

  function reset() {
    cancel();
    save([]);
    set("");
    fail("");
  }

  async function ask(question: string) {
    const trimmed = question.trim();
    if (trimmed.length < 2) return;
    cancel();
    const t = new AbortController();
    task.current = t;
    set(trimmed);
    spin(true);
    fail("");
    try {
      const r = await api("/ask", {
        signal: t.signal,
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          local_only: guided,
          filters: parsedBody,
          question: trimmed,
          previous: latest?.context ?? "",
        }),
      });
      if (!t.signal.aborted) {
        save((h) => [...h, { ...r, question: trimmed }]);
        set("");
      }
    } catch (e) {
      if (!t.signal.aborted) fail((e as Error).message);
    } finally {
      if (task.current === t) spin(false);
    }
  }

  function openRow(answer: Answer, r: AnswerRow) {
    if (r.id) {
      inspect(r.id);
      return;
    }
    if (r.field === "forecast") {
      go("Forecast");
      return;
    }
    const baseScope = Object.fromEntries(
      Object.entries(answer.applied).filter(
        ([key, v]) =>
          ![
            "as_of",
            "batch",
            "page",
            "page_size",
            "sort",
            "descending",
            "days",
          ].includes(key) && v,
      ),
    );
    if (r.field === "stalled") {
      drill({ ...baseScope, stalled: true });
      return;
    }
    drill({ ...baseScope, [r.field]: r.value });
  }

  const followUps = latest
    ? [
        "Which records support this conclusion?",
        "What about the South region?",
        "What about the North region?",
        ...SUGGESTED_QUESTIONS.slice(0, 3),
      ]
    : SUGGESTED_QUESTIONS;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Prompt & Controls Card */}
      <section className="card">
        <div className="card-header">
          <div className="row-inline">
            <h2>
              <Sparkles /> Analytical Query Bar
            </h2>
            <span className="pill">
              {__DEMO__
                ? "Deterministic browser rules · Fictional data"
                : "Backend-verified parameterized SQL"}
            </span>
          </div>
          <div className="row-inline">
            <button
              type="button"
              onClick={reset}
              disabled={!history.length && !q}
            >
              <RotateCcw /> Clear thread
            </button>
            <button
              type="button"
              disabled={!history.length}
              onClick={() =>
                download(
                  "dealtrace-analyst-session.json",
                  JSON.stringify(history, null, 2),
                )
              }
            >
              <Download /> Export session
            </button>
          </div>
        </div>

        <form
          className="row-inline"
          onSubmit={(e) => {
            e.preventDefault();
            ask(q);
          }}
        >
          <input
            className="prompt"
            style={{
              flex: 1,
              minWidth: 220,
              padding: "10px 12px",
              fontSize: 14,
            }}
            aria-label="Business question"
            placeholder="Ask about pipeline health, conversion trends, sales cycles, or follow-ups like 'What about South?'…"
            value={q}
            maxLength={400}
            onChange={(e) => {
              cancel();
              set(e.target.value);
            }}
          />
          <button
            type="submit"
            className="primary"
            disabled={q.trim().length < 2 || busy}
            style={{ padding: "10px 18px" }}
          >
            <Send /> {busy ? "Querying…" : "Ask"}
          </button>
          {busy && (
            <button type="button" onClick={cancel}>
              Cancel
            </button>
          )}
        </form>

        <div className="chips-row" style={{ marginTop: 12 }}>
          <span className="muted" style={{ fontSize: 12 }}>
            {latest ? "Follow-ups:" : "Suggested:"}
          </span>
          {followUps.map((s) => (
            <button
              type="button"
              key={s}
              className="chip-btn"
              onClick={() => ask(s)}
            >
              {s}
            </button>
          ))}
        </div>

        {error && (
          <div className="alert-banner" role="alert" style={{ marginTop: 12 }}>
            <span>{error}</span>
            <button type="button" onClick={() => ask(q)}>
              Retry
            </button>
          </div>
        )}
      </section>

      {/* Conversation History */}
      {!history.length ? (
        <section className="card">
          <p className="muted">
            Select a prompt above or enter a question to inspect verified
            records as of{" "}
            <strong className="tnum">{stamp(parsedBody.as_of)}</strong>.
          </p>
        </section>
      ) : (
        <div className="analyst-thread">
          {history
            .slice()
            .reverse()
            .map((ans, revIdx) => {
              const chartable =
                ans.rows.length >= 2 &&
                ans.rows.every((r) => typeof r.metric === "number") &&
                !ans.rows.some((r) => r.field === "id");
              return (
                <article key={history.length - revIdx} className="analyst-card">
                  <div className="row-between">
                    <strong style={{ fontSize: 15 }}>{ans.question}</strong>
                    <div className="row-inline">
                      <span className="pill accent">{ans.mode}</span>
                      <span className="muted tnum" style={{ fontSize: 12 }}>
                        {stamp(ans.cutoff)}
                      </span>
                    </div>
                  </div>

                  <p style={{ fontSize: 13.5, fontWeight: 540 }}>{ans.note}</p>

                  {!ans.rows.length ? (
                    <div
                      style={{
                        padding: "12px 14px",
                        borderRadius: "var(--r-md)",
                        background: "var(--surface-subtle)",
                        border: "1px solid var(--line)",
                      }}
                    >
                      <p className="muted" style={{ marginBottom: 8 }}>
                        Try one of these supported queries for this cutoff:
                      </p>
                      <div className="chips-row">
                        {SUGGESTED_QUESTIONS.slice(0, 5).map((s) => (
                          <button
                            type="button"
                            key={s}
                            className="chip-btn"
                            onClick={() => ask(s)}
                          >
                            {s}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <>
                      {chartable && (
                        <Plot
                          title={`Result Breakdown · ${ans.question}`}
                          kind="hbar"
                          labels={ans.rows.map((r) => r.value)}
                          series={{
                            Value: ans.rows.map((r) => Number(r.metric ?? 0)),
                          }}
                          pick={(val) => {
                            const hit = ans.rows.find((r) => r.value === val);
                            if (hit) openRow(ans, hit);
                          }}
                        />
                      )}

                      <div className="table-wrap" style={{ maxHeight: 340 }}>
                        <table className="data-grid">
                          <thead>
                            <tr>
                              <th>Evidence / Finding</th>
                              <th>Source Target</th>
                            </tr>
                          </thead>
                          <tbody>
                            {ans.rows.map((r, j) => (
                              <tr key={j}>
                                <td style={{ whiteSpace: "normal" }}>
                                  {r.fact}
                                </td>
                                <td>
                                  <button
                                    type="button"
                                    className="chip-btn"
                                    onClick={() => openRow(ans, r)}
                                  >
                                    {r.id ? `Inspect ${r.id}` : "View records"}{" "}
                                    <ArrowUpRight />
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </article>
              );
            })}
        </div>
      )}
    </div>
  );
}
