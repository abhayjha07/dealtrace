import { useRef, useEffect, useState } from "react";
import { api, stamp } from "./api";
import { ArrowUpRight, Send } from "lucide-react";
type Answer = {
  mode: string;
  note: string;
  cutoff: string;
  rows: { id?: string; field: string; value: string; fact: string }[];
};
const questions = [
  "Which opportunities have been inactive for 14 days?",
  "Which industries have declining conversion?",
  "Compare this quarter with the previous quarter",
  "Where are opportunities being lost?",
  "Which products have the longest sales cycle?",
  "Which channels have the strongest conversion?",
  "Show incomplete records",
  "Summarize pipeline movement",
];
export function Assistant({
  body,
  inspect,
  filter,
}: {
  body: string;
  inspect: (id: string) => void;
  filter: (k: string, v: string) => void;
}) {
  const [q, set] = useState(questions[0]),
    [a, show] = useState<Answer>(),
    [busy, spin] = useState(false),
    [error, fail] = useState("");
  const task = useRef<AbortController | null>(null);
  useEffect(() => () => task.current?.abort(), []);
  async function ask(question: string) {
    task.current?.abort();
    const t = new AbortController();
    task.current = t;
    show(undefined);
    set(question);
    spin(true);
    fail("");
    try {
      const r = await api("/ask", {
        signal: t.signal,
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filters: JSON.parse(body), question }),
      });
      if (!t.signal.aborted) show(r);
    } catch (e) {
      if (!t.signal.aborted) fail((e as Error).message);
    } finally {
      if (task.current === t) spin(false);
    }
  }
  return (
    <div className="tile">
      <h2>Ask about this pipeline</h2>
      <p>
        Answers use the selected population and recorded evidence. For
        deal-specific follow-ups, open Deal Autopsy.
      </p>
      <form
        className="tools"
        onSubmit={(e) => {
          e.preventDefault();
          ask(q);
        }}
      >
        <input
          style={{ flex: 1, minWidth: 200 }}
          aria-label="Business question"
          value={q}
          maxLength={400}
          onChange={(e) => {
            task.current?.abort();
            spin(false);
            show(undefined);
            set(e.target.value);
          }}
        />
        <button className="primary" disabled={q.length < 2}>
          <Send /> Ask
        </button>
      </form>
      <p>Suggested questions</p>
      <div className="tools">
        {questions.map((s) => (
          <button key={s} onClick={() => ask(s)}>
            {s}
          </button>
        ))}
      </div>
      {busy && (
        <button
          onClick={() => {
            task.current?.abort();
            spin(false);
          }}
        >
          Cancel request
        </button>
      )}
      {error && (
        <button role="alert" onClick={() => ask(q)}>
          {error} · Retry
        </button>
      )}
      {a && (
        <section aria-live="polite">
          <p>
            <small>{a.mode}</small> {stamp(a.cutoff)}
          </p>
          <h2>{a.note}</h2>
          {a.rows.map((r, i) => (
            <button
              className="finding"
              key={i}
              onClick={() => (r.id ? inspect(r.id) : filter(r.field, r.value))}
            >
              {r.fact} <small>{r.id || "View records"}</small>
              <ArrowUpRight />
            </button>
          ))}
        </section>
      )}
    </div>
  );
}
