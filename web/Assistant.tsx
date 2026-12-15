import { useRef, useEffect, useState } from "react";
import { api, stamp } from "./api";
import { ArrowUpRight, Send, RotateCcw } from "lucide-react";
import { download } from "./Investigation";
import type { Scope } from "./Business";
type Answer = {
  question: string;
  context: string;
  mode: string;
  note: string;
  cutoff: string;
  applied: Scope;
  rows: { id?: string; field: string; value: string; fact: string }[];
};
const questions = [
  "Inactive for 21 days",
  "Compare the last two completed quarters",
  "Which industry had the largest conversion decline?",
  "Which reps have long sales cycles?",
  "What changed in the pipeline since last month?",
  "Explain the forecast assumptions",
  "Which channels have the strongest conversion?",
  "Where are deals being lost?",
  "Show incomplete records",
];
export function Assistant({
  body,
  inspect,
  drill,
  go,
}: {
  body: string;
  inspect: (id: string) => void;
  drill: (scope: Scope) => void;
  go: (page: string) => void;
}) {
  const [q, set] = useState(
      "Which opportunities have been inactive for 14 days?",
    ),
    [history, save] = useState<Answer[]>([]),
    [busy, spin] = useState(false),
    [error, fail] = useState("");
  const task = useRef<AbortController | null>(null);
  const a = history.at(-1);
  useEffect(() => () => task.current?.abort(), []);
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
    cancel();
    const t = new AbortController();
    task.current = t;
    set(question);
    spin(true);
    fail("");
    try {
      const r = await api("/ask", {
        signal: t.signal,
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filters: JSON.parse(body),
          question,
          previous: a?.context ?? "",
        }),
      });
      if (!t.signal.aborted) {
        save((h) => [...h, { ...r, question }]);
        set("");
      }
    } catch (e) {
      if (!t.signal.aborted) fail((e as Error).message);
    } finally {
      if (task.current === t) spin(false);
    }
  }
  function open(answer: Answer, r: Answer["rows"][number]) {
    if (r.id) {
      inspect(r.id);
      return;
    }
    if (r.field === "forecast") {
      go("Forecast");
      return;
    }
    const scope = Object.fromEntries(
      Object.entries(answer.applied).filter(
        ([key, v]) =>
          !["as_of", "batch", "page", "sort", "descending", "days"].includes(
            key,
          ) && v,
      ),
    );
    drill({ ...scope, [r.field]: r.value });
  }
  return (
    <div className="tile chat">
      <div className="row wrap">
        <h2>Ask about this pipeline</h2>
        <div className="tools">
          <button onClick={reset}>
            <RotateCcw /> Reset context
          </button>
          <button
            disabled={!history.length}
            onClick={() =>
              download("conversation.json", JSON.stringify(history, null, 2))
            }
          >
            Export analysis
          </button>
        </div>
      </div>
      <p>
        {__DEMO__ ? "Local rules · " : ""}Selected dataset ·{" "}
        {stamp(JSON.parse(body).as_of)}. Ask a follow-up with “What about…” or
        specify dates as YYYY-MM-DD. Use Deal Autopsy for comparisons and
        individual predictions.
      </p>
      <form
        className="tools"
        onSubmit={(e) => {
          e.preventDefault();
          ask(q);
        }}
      >
        <input
          className="prompt"
          aria-label="Business question"
          placeholder="Ask a follow-up…"
          value={q}
          maxLength={400}
          onChange={(e) => {
            cancel();
            set(e.target.value);
          }}
        />
        <button className="primary" disabled={q.trim().length < 2}>
          <Send /> Ask
        </button>
      </form>
      <div className="tools hints">
        {(a
          ? [
              "Which records support this conclusion?",
              "What about the South region?",
              ...questions.slice(0, __DEMO__ ? 2 : 3),
            ]
          : __DEMO__
            ? questions.filter((_, i) => ![2, 4].includes(i))
            : questions
        ).map((s) => (
          <button key={s} onClick={() => ask(s)}>
            {s}
          </button>
        ))}
      </div>
      {busy && <button onClick={cancel}>Cancel request</button>}
      {error && (
        <button role="alert" onClick={() => ask(q)}>
          {error} · Retry
        </button>
      )}
      {history
        .slice()
        .reverse()
        .map((ans, i) => (
          <details open={i === 0} key={history.length - i}>
            <summary>{ans.question}</summary>
            <p>
              <small>{ans.mode}</small> {stamp(ans.cutoff)}
            </p>
            <h2>{ans.note}</h2>
            {ans.rows.map((r, j) => (
              <button className="finding" key={j} onClick={() => open(ans, r)}>
                {r.fact} <small>{r.id || "View records"}</small>
                <ArrowUpRight />
              </button>
            ))}
          </details>
        ))}
    </div>
  );
}
