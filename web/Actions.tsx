import { useState, useEffect, useRef } from "react";
import { api, useData, money, stamp } from "./api";
import { Saved } from "./Saved";
import { computePriorityReasons } from "./format";
import { ArrowUpRight, RotateCcw, Search, X } from "lucide-react";

type Review = {
  id: number;
  created_at: string;
  status: string;
  note: string;
  due: string | null;
  snooze: string | null;
};

type Item = Omit<Review, "id"> & {
  id: string;
  name: string;
  touched: string;
  stage: string;
  idle: number;
  authority: string | null;
  missing: boolean;
  amount: number | null;
  priority: number;
  total: number;
  rep: string;
  today: string;
  reviewed_at?: string | null;
};

const SECTIONS = [
  { key: "Ready", label: "Ready", demo: true },
  { key: "Overdue", label: "Overdue", demo: false },
  { key: "DueToday", label: "Due today", demo: false },
  { key: "Upcoming", label: "Upcoming (7d)", demo: false },
  { key: "Stalled", label: "Stalled", demo: true },
  { key: "Proposal", label: "Proposal", demo: true },
  { key: "Missing", label: "Incomplete", demo: true },
  { key: "Changes", label: "Stage changes", demo: true },
  { key: "Recent", label: "Recently reviewed", demo: false },
  { key: "Snoozed", label: "Snoozed", demo: false },
  { key: "Complete", label: "Complete", demo: false },
  { key: "All", label: "All open", demo: true },
] as const;

const initial = { view: "Ready", order: "Priority", days: 14, q: "" };

export default function Actions({
  batch,
  at,
  historical,
  refresh,
  inspect,
}: {
  batch: string;
  at: string;
  historical: boolean;
  refresh: (t: string) => void;
  inspect: (s: string) => void;
}) {
  const [filter, setFilter] = useState(initial);
  const [daysDraft, setDaysDraft] = useState(String(initial.days));
  const [page, setPage] = useState(1);
  const [selected, select] = useState<Item>();
  const [attempt, retry] = useState(0);
  const [error, fail] = useState("");
  const [results, receive] = useState<{ key: string; rows: Item[] }>();

  const version = at;
  const body = JSON.stringify({ ...filter, batch, page, as_of: version });

  useEffect(() => {
    const c = new AbortController();
    fail("");
    const timer = setTimeout(
      () =>
        api("/actions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: c.signal,
          body,
        })
          .then((rows) => {
            if (!c.signal.aborted) receive({ key: body, rows });
          })
          .catch((e) => {
            if (!c.signal.aborted) fail(e.message);
          }),
      filter.q ? 150 : 0,
    );
    return () => {
      clearTimeout(timer);
      c.abort();
    };
  }, [body, attempt, filter.q]);

  function apply(v: typeof initial) {
    setFilter(v);
    setDaysDraft(String(v.days));
    setPage(1);
  }

  const rows = results?.key === body ? results.rows : null;
  const total = rows?.[0]?.total ?? 0;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="page-header">
        <div>
          <h1>Action Center</h1>
          <p className="muted">
            Prioritized unresolved opportunities with transparent scoring
            factors · Snapshot {stamp(version)}
          </p>
        </div>
        <span className="pill">
          {historical || __DEMO__
            ? "Read-only history"
            : "Personal review workspace"}
        </span>
      </div>

      {/* Section Tabs */}
      <div
        className="seg-tabs"
        role="tablist"
        aria-label="Action Center sections"
      >
        {SECTIONS.filter((s) => !__DEMO__ || s.demo).map((s) => (
          <button
            key={s.key}
            type="button"
            role="tab"
            aria-selected={filter.view === s.key}
            onClick={() => apply({ ...filter, view: s.key })}
          >
            {s.label}
          </button>
        ))}
      </div>

      {/* Filter Toolbar */}
      <div className="toolbar">
        <div className="toolbar-group">
          <label className="field-inline" style={{ minWidth: 210 }}>
            <Search style={{ width: 14, height: 14 }} />
            <input
              type="search"
              aria-label="Search queue"
              placeholder="Company or deal ID…"
              value={filter.q}
              onChange={(e) => apply({ ...filter, q: e.target.value })}
              style={{ width: "100%" }}
            />
          </label>

          <label className="field-inline">
            <span>Inactive threshold (days)</span>
            <input
              type="number"
              min={1}
              max={3650}
              value={daysDraft}
              style={{ width: 64 }}
              onChange={(e) => {
                const raw = e.target.value;
                setDaysDraft(raw);
                if (raw !== "" && !Number.isNaN(Number(raw))) {
                  const clamped = Math.max(
                    1,
                    Math.min(3650, Math.round(Number(raw))),
                  );
                  setFilter((prev) => ({ ...prev, days: clamped }));
                  setPage(1);
                }
              }}
              onBlur={() => setDaysDraft(String(filter.days))}
            />
          </label>

          <select
            aria-label="Queue order"
            className="select-compact"
            value={filter.order}
            onChange={(e) => apply({ ...filter, order: e.target.value })}
          >
            {["Priority", "Value", "Inactivity", "Due"]
              .filter((k) => !__DEMO__ || k !== "Due")
              .map((k) => (
                <option key={k}>{k}</option>
              ))}
          </select>
        </div>

        <div className="toolbar-group">
          {!historical && (
            <Saved storage={"review-" + batch} value={filter} apply={apply} />
          )}
          <button type="button" onClick={() => apply(initial)}>
            <RotateCcw /> Reset
          </button>
        </div>
      </div>

      {/* Queue List */}
      <section className="card">
        <div className="card-header">
          <div className="row-inline">
            <h2>
              {SECTIONS.find((s) => s.key === filter.view)?.label ??
                filter.view}
            </h2>
            <span className="pill tnum">{total.toLocaleString()} deals</span>
          </div>
          <span className="muted" style={{ fontSize: 12 }}>
            Click a deal to inspect review history or log personal follow-up
            notes
          </span>
        </div>

        {error ? (
          <div className="alert-banner" role="alert">
            <span>{error}</span>
            <button type="button" onClick={() => retry((x) => x + 1)}>
              Retry
            </button>
          </div>
        ) : !rows ? (
          <p className="muted" role="status">
            Loading prioritized queue…
          </p>
        ) : !rows.length ? (
          <p className="muted">
            No unresolved opportunities match this section.
          </p>
        ) : (
          <div className="queue-list">
            {rows.map((r) => {
              const reasons = computePriorityReasons(r, filter.days);
              return (
                <button
                  type="button"
                  className="queue-row"
                  key={r.id}
                  onClick={() => select(r)}
                >
                  <span
                    className={
                      "priority-box " +
                      (r.priority >= 100
                        ? "high"
                        : r.priority >= 30
                          ? "med"
                          : "")
                    }
                    title={`Priority score ${r.priority}`}
                  >
                    {r.priority}
                  </span>

                  <span>
                    <strong style={{ fontSize: 13.5 }}>{r.name || r.id}</strong>
                    <span
                      className="muted"
                      style={{ display: "block", fontSize: 12 }}
                    >
                      <span className="mono">{r.id}</span> ·{" "}
                      {r.stage || "Stage unavailable"} · {r.rep || "Unassigned"}
                    </span>
                  </span>

                  <span>
                    <strong className="tnum" style={{ fontSize: 13 }}>
                      {r.idle}d idle
                    </strong>
                    <span
                      className="muted tnum"
                      style={{ display: "block", fontSize: 11.5 }}
                    >
                      Last activity {stamp(r.touched).slice(0, 10)}
                    </span>
                  </span>

                  <span className="row-inline">
                    {reasons.length ? (
                      reasons.map((reason) => (
                        <span
                          key={reason.label}
                          className={
                            "pill " +
                            (reason.tone === "danger"
                              ? "negative"
                              : reason.tone === "warn"
                                ? "warning"
                                : "")
                          }
                          style={{ fontSize: 11 }}
                        >
                          {reason.label}
                        </span>
                      ))
                    ) : (
                      <span className="pill" style={{ fontSize: 11 }}>
                        {r.status || "Open review"}
                      </span>
                    )}
                  </span>

                  <strong
                    className="tnum"
                    style={{ textAlign: "right", fontSize: 13.5 }}
                  >
                    {money(r.amount == null ? null : String(r.amount))}
                  </strong>
                </button>
              );
            })}
          </div>
        )}

        <div className="row-between" style={{ marginTop: 14 }}>
          <button
            type="button"
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
          >
            Previous
          </button>
          <span className="muted tnum">
            Page {page} of {Math.max(1, Math.ceil(total / 25))}
          </span>
          <button
            type="button"
            disabled={page * 25 >= total}
            onClick={() => setPage(page + 1)}
          >
            Next
          </button>
        </div>
      </section>

      {selected && (
        <Editor
          item={selected}
          at={version}
          batch={batch}
          historical={historical || __DEMO__}
          inspect={inspect}
          close={() => select(undefined)}
          done={() => {
            select(undefined);
            setPage(1);
            refresh(new Date().toISOString());
          }}
        />
      )}
    </div>
  );
}

function Editor({
  item: r,
  at,
  batch,
  historical,
  inspect,
  close,
  done,
}: {
  item: Item;
  at: string;
  batch: string;
  historical: boolean;
  inspect: (s: string) => void;
  close: () => void;
  done: () => void;
}) {
  const drawer = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    drawer.current?.showModal();
  }, []);

  const path = "/opportunities/" + r.id + "/reviews";
  const { data, status } = useData<Review[]>(
    path + "?as_of=" + encodeURIComponent(at),
  );
  const [action, setAction] = useState("Review");
  const [busy, spin] = useState(false);
  const [error, fail] = useState("");

  return (
    <dialog
      className="slide-drawer"
      ref={drawer}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className="drawer-header">
        <div>
          <span className="mono muted">{r.id}</span>
          <h2>{r.name || r.id}</h2>
        </div>
        <button type="button" onClick={close}>
          <X /> Close
        </button>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <div className="row-between">
          <span className="muted tnum">
            {r.stage || "Unknown stage"} · {r.idle} days since{" "}
            {stamp(r.touched)}
          </span>
          <button type="button" onClick={() => inspect(r.id)}>
            Inspect source timeline <ArrowUpRight />
          </button>
        </div>

        {!historical ? (
          <form
            className="card"
            style={{
              background: "var(--surface-subtle)",
              display: "flex",
              flexDirection: "column",
              gap: 10,
            }}
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              spin(true);
              fail("");
              try {
                await api(path, {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    batch,
                    note: f.get("note"),
                    status: action,
                    due: f.get("due") || null,
                    snooze: f.get("snooze") || null,
                  }),
                });
                done();
              } catch (err) {
                fail((err as Error).message);
                spin(false);
              }
            }}
          >
            <p className="muted" style={{ fontSize: 12 }}>
              Personal review notes use server clock timestamps and never
              overwrite imported CRM evidence.
            </p>
            <textarea
              name="note"
              aria-label="Personal note"
              placeholder="Document next step, blocker, or review decision…"
              maxLength={2000}
              rows={3}
            />
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 10,
              }}
            >
              <label
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 4,
                  fontSize: 12,
                }}
              >
                <span className="muted">Follow-up due date</span>
                <input type="date" name="due" defaultValue={r.due || ""} />
              </label>
              <label
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 4,
                  fontSize: 12,
                }}
              >
                <span className="muted">Review status</span>
                <select
                  aria-label="Review status"
                  value={action}
                  onChange={(e) => setAction(e.target.value)}
                >
                  <option>Review</option>
                  <option>Snoozed</option>
                  <option>Complete</option>
                </select>
              </label>
            </div>
            {action === "Snoozed" && (
              <label
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 4,
                  fontSize: 12,
                }}
              >
                <span className="muted">Wake on (UTC date)</span>
                <input type="date" name="snooze" required />
              </label>
            )}
            <button type="submit" disabled={busy} className="primary">
              {busy ? "Saving…" : "Save review"}
            </button>
            {error && (
              <div className="alert-banner" role="alert">
                {error}
              </div>
            )}
          </form>
        ) : (
          <div className="info-banner">
            {__DEMO__
              ? "Public demonstration is read-only. Run DealTrace locally to append personal review notes."
              : "Historical cutoff active. Return to latest view to record new review annotations."}
          </div>
        )}

        <div>
          <h3 style={{ marginBottom: 8 }}>Review History</h3>
          {!data ? (
            status
          ) : !data.length ? (
            <p className="muted">
              No personal reviews recorded at this cutoff.
            </p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {data.map((v) => (
                <div
                  key={v.id}
                  className="card"
                  style={{ padding: "10px 12px" }}
                >
                  <div className="row-between">
                    <span className="pill">{v.status}</span>
                    <span className="muted tnum" style={{ fontSize: 11.5 }}>
                      {stamp(v.created_at)}
                    </span>
                  </div>
                  {v.note && <p style={{ marginTop: 6 }}>{v.note}</p>}
                  {(v.due || v.snooze) && (
                    <div
                      className="muted tnum"
                      style={{ marginTop: 4, fontSize: 11.5 }}
                    >
                      {v.due ? `Due ${v.due}` : ""}{" "}
                      {v.snooze ? `Snoozed until ${v.snooze}` : ""}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
