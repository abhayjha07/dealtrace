import { Peer, Waterfall } from "./Investigation";
import type { Timeline } from "./api";
import { useState, useRef, useEffect } from "react";
import {
  ChartNoAxesColumn,
  Sparkles,
  ArrowUpRight,
  ArrowRight,
} from "lucide-react";
import { type Context, type Deal, api, useData, stamp, money } from "./api";
type Member = Deal & { amount_source: string; outcome_source: string };
type Summary = {
  size: number;
  known: number;
  wins: number;
  rate: number | null;
  members: Member[];
};
type Answer = {
  mode: string;
  as_of: string;
  missing: string;
  findings: {
    source: string;
    type: string;
    fact: string;
    interpretation: string;
  }[];
};
export default function Analysis({
  id,
  at,
  jump,
  own,
}: Context & { own: Timeline }) {
  const [peer, pick] = useState("");
  const [page, turn] = useState(1);
  const path = "/opportunities/" + id;
  const { data: c, status } = useData<Summary>(
    path +
      "/comparison?size=25&page=" +
      page +
      "&as_of=" +
      encodeURIComponent(at),
  );
  const details = useRef<HTMLDetailsElement>(null);
  const [focus, set] = useState("warnings"),
    [busy, spin] = useState(false),
    [answer, show] = useState<Answer>(),
    [error, fail] = useState("");
  const task = useRef<AbortController | null>(null);
  useEffect(() => () => task.current?.abort(), []);
  async function ask() {
    task.current = new AbortController();
    spin(true);
    fail("");
    show(undefined);
    try {
      show(
        await api(path + "/analyst", {
          method: "POST",
          signal: task.current.signal,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ focus, as_of: at }),
        }),
      );
    } catch (e) {
      fail((e as Error).message);
    } finally {
      spin(false);
    }
  }
  function reveal() {
    if (details.current) {
      details.current.open = true;
      details.current.focus();
      details.current.scrollIntoView({ block: "center" });
    }
  }
  return (
    <div className="analysis">
      <section>
        <h2>
          <ChartNoAxesColumn /> Similar deals
        </h2>
        <p>
          Within ±10% of the recorded amount, excluding this deal. Demo and live
          data stay separate.
        </p>
        <div className="kicker">{stamp(at)}</div>
        {!c ? (
          status
        ) : (
          <>
            <div className="row rate">
              <b>{c.size} peers</b>
              <span>
                {c.rate === null
                  ? "Insufficient evidence"
                  : Math.round(c.rate * 100) + "% win rate"}
              </span>
            </div>
            {!!c.size && (
              <div className="bar">
                <i style={{ flex: c.wins }} />
                <i style={{ flex: c.known - c.wins }} />
                <i style={{ flex: c.size - c.known }} />
              </div>
            )}
            <p>
              {c.wins} {c.wins === 1 ? "win" : "wins"} / {c.known} known
              outcomes · {c.size - c.known} unknown
            </p>
            {c.rate === null && <p>Requires two known outcomes.</p>}
            {c.size > 0 && (
              <>
                <select
                  aria-label="Compare deal"
                  value={peer}
                  onChange={(e) => pick(e.target.value)}
                >
                  <option value="">Compare side by side…</option>
                  {[...c.members]
                    .sort(
                      (a, b) =>
                        Number(b.outcome === "won") -
                        Number(a.outcome === "won"),
                    )
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.outcome || "Unknown"} · {m.name ?? m.id}
                      </option>
                    ))}
                </select>
                {peer && <Peer own={own} at={at} id={peer} />}
              </>
            )}
            {c.size > 25 && (
              <div className="row pages">
                <button
                  disabled={page === 1}
                  onClick={() => {
                    turn(page - 1);
                    pick("");
                  }}
                >
                  Previous peers
                </button>
                {page}/{Math.ceil(c.size / 25)}
                <button
                  disabled={page * 25 >= c.size}
                  onClick={() => {
                    turn(page + 1);
                    pick("");
                  }}
                >
                  Next peers
                </button>
              </div>
            )}
            <details tabIndex={-1} ref={details}>
              <summary>Comparison breakdown</summary>
              {!c.size && <p>No peers with matching recorded amounts.</p>}
              {c.members.map((m) => (
                <div className="member" key={m.id}>
                  <b>{m.name || m.id}</b>
                  <div>
                    {money(m.amount_inr)} ({m.amount_source}) ·{" "}
                    {m.outcome || "Unavailable"} {m.outcome_source}
                  </div>
                </div>
              ))}
            </details>
          </>
        )}
      </section>
      <section>
        <h2>
          <Sparkles /> Deal analyst
        </h2>
        <p>Ask about the evidence at this cutoff.</p>
        <select
          aria-label="Analyst question"
          value={focus}
          onChange={(e) => {
            set(e.target.value);
            show(undefined);
            fail("");
          }}
          disabled={busy}
        >
          <option value="warnings">Which warning signs were visible?</option>
          <option value="changes">What changed in this deal?</option>
          <option value="prediction">Explain this prediction</option>
          <option value="peers">Which similar deals succeeded?</option>
          <option value="before">What was known before proposal?</option>
          <option value="comparison">How do similar deals compare?</option>
        </select>
        <button className="primary ask" disabled={busy || !c} onClick={ask}>
          {busy
            ? "Checking evidence…"
            : error
              ? "Retry"
              : answer
                ? "Ask again"
                : "Ask analyst"}{" "}
          <ArrowRight />
        </button>
        {busy && <button onClick={() => task.current?.abort()}>Cancel</button>}
        {error && <p role="alert">{error}</p>}
        {answer && (
          <div aria-live="polite">
            <small>{answer.mode} summary</small>
            <p>{stamp(answer.as_of)}</p>
            {answer.missing}
            {answer.findings.map((f, i) => (
              <div className="finding" key={i}>
                <b>Record</b> {f.fact}{" "}
                <button
                  className="cite"
                  onClick={() =>
                    f.type === "comparison" ? reveal() : jump(f.source)
                  }
                >
                  {f.source}
                  <ArrowUpRight />
                </button>
                <p>
                  <b>Interpretation</b> {f.interpretation}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
      <Waterfall id={id} at={at} jump={jump} />
    </div>
  );
}
