import { Peer, Waterfall } from "./Investigation";
import type { Timeline } from "./api";
import { useState, useRef, useEffect } from "react";
import {
  ChartNoAxesColumn,
  Sparkles,
  ArrowUpRight,
  ArrowRight,
  X,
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

export function PeersPanel({
  id,
  at,
  own,
}: {
  id: string;
  at: string;
  own: Timeline;
}) {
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

  if (!c) return status;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <p className="muted">
        Comparable opportunities in the same import batch within ±10% of the
        visible INR amount at <span className="tnum">{stamp(at)}</span>.
      </p>

      <div className="row-between">
        <div>
          <strong className="tnum" style={{ fontSize: 18 }}>
            {c.size} comparable peer{c.size === 1 ? "" : "s"}
          </strong>
          <div className="muted tnum">
            {c.wins} {c.wins === 1 ? "win" : "wins"} / {c.known} known outcomes
            · {c.size - c.known} unresolved
          </div>
        </div>
        <span className={"pill " + (c.rate !== null ? "accent" : "")}>
          {c.rate === null
            ? "Insufficient evidence (< 2 closures)"
            : `${Math.round(c.rate * 100)}% peer win rate`}
        </span>
      </div>

      {c.size > 0 && (
        <div
          style={{
            display: "flex",
            height: 10,
            gap: 2,
            borderRadius: 999,
            overflow: "hidden",
            background: "var(--surface-hover)",
          }}
        >
          {c.wins > 0 && (
            <div
              style={{ flex: c.wins, background: "var(--positive)" }}
              title={`${c.wins} wins`}
            />
          )}
          {c.known - c.wins > 0 && (
            <div
              style={{ flex: c.known - c.wins, background: "var(--negative)" }}
              title={`${c.known - c.wins} losses`}
            />
          )}
          {c.size - c.known > 0 && (
            <div
              style={{
                flex: c.size - c.known,
                background: "var(--line-strong)",
              }}
              title={`${c.size - c.known} unresolved`}
            />
          )}
        </div>
      )}

      {c.size > 0 && (
        <>
          <div className="row-between">
            <label className="row-inline" style={{ flex: 1 }}>
              <span className="muted">Side-by-side compare:</span>
              <select
                aria-label="Compare deal"
                value={peer}
                onChange={(e) => pick(e.target.value)}
                style={{ flex: 1 }}
              >
                <option value="">Select peer opportunity…</option>
                {c.members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.outcome ? m.outcome.toUpperCase() : "OPEN"} ·{" "}
                    {m.name ?? m.id} ({money(m.amount_inr)})
                  </option>
                ))}
              </select>
            </label>
          </div>
          {peer && <Peer own={own} at={at} id={peer} />}
        </>
      )}

      <div className="table-wrap" style={{ maxHeight: 340 }}>
        <table className="data-grid">
          <thead>
            <tr>
              <th>Opportunity</th>
              <th>Amount</th>
              <th>Stage</th>
              <th>Outcome</th>
              <th>Compare</th>
            </tr>
          </thead>
          <tbody>
            {!c.members.length ? (
              <tr>
                <td colSpan={5} className="muted">
                  No peers with matching recorded amounts at this cutoff.
                </td>
              </tr>
            ) : (
              c.members.map((m) => (
                <tr key={m.id} className={peer === m.id ? "row-selected" : ""}>
                  <td>
                    <span className="mono">{m.id}</span>{" "}
                    <span>{m.name || m.id}</span>
                  </td>
                  <td className="tnum">
                    {money(m.amount_inr)}{" "}
                    <span className="muted mono">({m.amount_source})</span>
                  </td>
                  <td>{m.stage || "—"}</td>
                  <td>
                    <span className={"pill " + (m.outcome || "")}>
                      {m.outcome || "Unavailable"}
                    </span>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="chip-btn"
                      aria-pressed={peer === m.id}
                      onClick={() => pick(peer === m.id ? "" : m.id)}
                    >
                      {peer === m.id ? "Selected" : "Compare"}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {c.size > 25 && (
        <div className="row-between">
          <button
            type="button"
            disabled={page === 1}
            onClick={() => {
              turn(page - 1);
              pick("");
            }}
          >
            Previous peers
          </button>
          <span className="muted tnum">
            Page {page} of {Math.ceil(c.size / 25)}
          </span>
          <button
            type="button"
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
    </div>
  );
}

export function DealAnalystPanel({
  id,
  at,
  jump,
  onShowPeers,
}: Context & { onShowPeers: () => void }) {
  const [focus, set] = useState("warnings");
  const [busy, spin] = useState(false);
  const [answer, show] = useState<Answer>();
  const [error, fail] = useState("");
  const task = useRef<AbortController | null>(null);
  const path = "/opportunities/" + id;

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

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <section className="card">
        <div className="card-header">
          <div>
            <h2>
              <Sparkles /> Evidence-Linked Deal Analyst
            </h2>
            <p className="muted">
              Grounded strictly in observations recorded on or before{" "}
              {stamp(at)}
            </p>
          </div>
        </div>
        <div className="row-inline" style={{ marginBottom: 12 }}>
          <select
            aria-label="Analyst question"
            value={focus}
            onChange={(e) => {
              set(e.target.value);
              show(undefined);
              fail("");
            }}
            disabled={busy}
            style={{ flex: 1 }}
          >
            <option value="warnings">Which warning signs were visible?</option>
            <option value="changes">What changed in this deal?</option>
            <option value="prediction">Explain this prediction</option>
            <option value="peers">Which similar deals succeeded?</option>
            <option value="before">What was known before proposal?</option>
            <option value="comparison">How do similar deals compare?</option>
          </select>
          <button
            type="button"
            className="primary"
            disabled={busy}
            onClick={ask}
          >
            {busy ? "Checking…" : error ? "Retry" : "Ask analyst"}
            <ArrowRight />
          </button>
          {busy && (
            <button type="button" onClick={() => task.current?.abort()}>
              Cancel
            </button>
          )}
        </div>

        {error && (
          <div className="alert-banner" role="alert">
            {error}
          </div>
        )}

        {answer && (
          <div
            aria-live="polite"
            style={{ display: "flex", flexDirection: "column", gap: 8 }}
          >
            <div className="row-between">
              <span className="pill accent">{answer.mode} summary</span>
              <span className="muted tnum">{stamp(answer.as_of)}</span>
            </div>
            {answer.missing && <p className="muted">{answer.missing}</p>}
            {answer.findings.map((f, i) => (
              <div
                key={i}
                style={{
                  padding: "10px 12px",
                  borderRadius: "var(--r-md)",
                  border: "1px solid var(--line)",
                  background: "var(--surface-subtle)",
                }}
              >
                <div className="row-between" style={{ marginBottom: 4 }}>
                  <strong style={{ fontSize: 13 }}>{f.fact}</strong>
                  <button
                    type="button"
                    className="chip-btn"
                    onClick={() =>
                      f.type === "comparison" ? onShowPeers() : jump(f.source)
                    }
                  >
                    {f.source} <ArrowUpRight />
                  </button>
                </div>
                <p className="muted">{f.interpretation}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      <Waterfall id={id} at={at} jump={jump} />
    </div>
  );
}

export function SlideDrawer({
  open,
  title,
  wide = false,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  wide?: boolean;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    else if (!open && el.open) el.close();
  }, [open]);

  if (!open) return null;
  return (
    <dialog
      ref={ref}
      aria-label={title}
      className={"slide-drawer " + (wide ? "wide-drawer" : "")}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className="drawer-header">
        <h2>{title}</h2>
        <button type="button" onClick={onClose} aria-label="Close drawer">
          <X /> Close
        </button>
      </div>
      {children}
    </dialog>
  );
}

export default function Analysis({
  id,
  at,
  jump,
  own,
}: Context & { own: Timeline }) {
  const [drawer, setDrawer] = useState<"peers" | "analyst" | null>(null);
  const { data: c } = useData<Summary>(
    "/opportunities/" +
      id +
      "/comparison?size=5&page=1&as_of=" +
      encodeURIComponent(at),
  );
  const { data: pred } = useData<{
    probability?: number;
    unavailable?: string;
  }>("/opportunities/" + id + "/prediction?as_of=" + encodeURIComponent(at));

  return (
    <>
      {/* Compact Intelligence Summary Strip (keeps workspace spacious!) */}
      <div
        className="card"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 12,
          padding: "12px 16px",
        }}
      >
        <div className="row-inline">
          <ChartNoAxesColumn />
          <span className="tnum">
            <strong>{c ? `${c.size} peers (±10%)` : "Loading peers…"}</strong>
            {c &&
              (c.rate !== null
                ? ` · ${Math.round(c.rate * 100)}% peer win rate (${c.wins}/${c.known})`
                : " · Insufficient peer outcomes")}
          </span>
          {pred?.probability !== undefined && (
            <span className="pill accent tnum">
              Day-14 score: {(100 * pred.probability).toFixed(1)}%
            </span>
          )}
        </div>
        <div className="row-inline">
          <button type="button" onClick={() => setDrawer("peers")}>
            <ChartNoAxesColumn /> Peer Comparison Drawer
          </button>
          <button type="button" onClick={() => setDrawer("analyst")}>
            <Sparkles /> Deal Analyst & Model Replay
          </button>
        </div>
      </div>

      <SlideDrawer
        open={drawer === "peers"}
        wide
        title={`Comparable Deals & Side-by-Side Comparison · ${id}`}
        onClose={() => setDrawer(null)}
      >
        <PeersPanel id={id} at={at} own={own} />
      </SlideDrawer>

      <SlideDrawer
        open={drawer === "analyst"}
        wide
        title={`Deal Analyst & Model Replay · ${id}`}
        onClose={() => setDrawer(null)}
      >
        <DealAnalystPanel
          id={id}
          at={at}
          jump={(evId) => {
            setDrawer(null);
            requestAnimationFrame(() => jump(evId));
          }}
          onShowPeers={() => setDrawer("peers")}
        />
      </SlideDrawer>
    </>
  );
}
