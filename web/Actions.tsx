import { useState, useEffect, useRef } from "react";
import { api, useData, money, stamp } from "./api";
import { Saved } from "./Saved";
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
  amount: number;
  priority: number;
  total: number;
  rep: string;
  today: string;
};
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
  const [filter, set] = useState(initial),
    [page, go] = useState(1),
    [selected, select] = useState<Item>(),
    version = at,
    [attempt, retry] = useState(0),
    [error, fail] = useState("");
  const [results, receive] = useState<{ key: string; rows: Item[] }>();
  const body = JSON.stringify({ ...filter, batch, page, as_of: version });
  useEffect(() => {
    const c = new AbortController();
    fail("");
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
      });
    return () => c.abort();
  }, [body, attempt]);
  function apply(v: typeof initial) {
    set(v);
    go(1);
  }
  const rows = results?.key === body ? results.rows : null,
    total = rows?.[0]?.total ?? 0;
  return (
    <>
      <div className="tools filters">
        <input
          type="search"
          aria-label="Search queue"
          placeholder="Company or deal ID"
          value={filter.q}
          onChange={(e) => apply({ ...filter, q: e.target.value })}
        />
        <label>
          Inactive days
          <input
            type="number"
            min={1}
            max={3650}
            value={filter.days}
            onChange={(e) =>
              apply({
                ...filter,
                days: Math.max(1, Math.min(3650, Math.round(+e.target.value))),
              })
            }
          />
        </label>
        <select
          aria-label="Queue filter"
          value={filter.view}
          onChange={(e) => apply({ ...filter, view: e.target.value })}
        >
          {[
            "Ready",
            "Overdue",
            "Upcoming",
            "Proposal",
            "Missing",
            "Changes",
            "Snoozed",
            "Complete",
            "All",
          ]
            .filter(
              (k) =>
                !__DEMO__ ||
                !["Upcoming", "Overdue", "Snoozed", "Complete", "Due"].includes(
                  k,
                ),
            )
            .map((k) => (
              <option key={k}>{k}</option>
            ))}
        </select>
        <select
          aria-label="Queue order"
          value={filter.order}
          onChange={(e) => apply({ ...filter, order: e.target.value })}
        >
          {["Priority", "Value", "Inactivity", "Due"]
            .filter(
              (k) =>
                !__DEMO__ ||
                !["Upcoming", "Overdue", "Snoozed", "Complete", "Due"].includes(
                  k,
                ),
            )
            .map((k) => (
              <option key={k}>{k}</option>
            ))}
        </select>
        {!historical && (
          <Saved storage={"review-" + batch} value={filter} apply={apply} />
        )}
        <button onClick={() => apply(initial)}>Reset</button>
      </div>
      <div className="tile">
        <div className="row wrap">
          <h2>
            {filter.view} · {total} unresolved deals
          </h2>
          <small>
            {historical || __DEMO__
              ? "Read-only history"
              : "Personal workspace"}{" "}
            · {stamp(version)}
          </small>
        </div>
        <p>
          Overdue +100, due within seven days +50, inactive +20, inactive
          proposal +10, incomplete profile +5. Changes show stage observations
          from the past week. Due dates come from your notes.
        </p>
        {error ? (
          <button onClick={() => retry((x) => x + 1)}>{error} · Retry</button>
        ) : !rows ? (
          <p role="status">Loading queue…</p>
        ) : !rows.length ? (
          <p>No matching unresolved records.</p>
        ) : (
          rows.map((r) => (
            <button className="task" key={r.id} onClick={() => select(r)}>
              <span className="score">{r.priority}</span>
              <span>
                <b>{r.name || r.id}</b>
                <span className="sub">
                  {r.id} · {r.stage || "Stage unavailable"} ·{" "}
                  {r.rep || "Unassigned"}
                </span>
              </span>
              <span>
                <b>{r.idle} days idle</b>
                <span className="sub">
                  Last activity {stamp(r.touched).slice(0, 10)}
                </span>
              </span>
              <span>
                {r.due && r.due < r.today
                  ? "Overdue · " + r.due
                  : r.due
                    ? "Due " + r.due
                    : r.authority === "No"
                      ? "Authority unconfirmed"
                      : !r.authority
                        ? "Authority unknown"
                        : r.missing
                          ? "Incomplete profile"
                          : "Review activity"}
                <span className="sub">{r.status || "Unreviewed"}</span>
              </span>
              <b>{money(r.amount == null ? null : String(r.amount))} ↗</b>
            </button>
          ))
        )}
        <div className="row pages">
          <button disabled={page === 1} onClick={() => go(page - 1)}>
            Previous
          </button>
          Page {page}
          <button disabled={page * 25 >= total} onClick={() => go(page + 1)}>
            Next
          </button>
        </div>
      </div>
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
            go(1);
            refresh(new Date().toISOString());
          }}
        />
      )}
    </>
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
  const [action, set] = useState("Review"),
    [busy, spin] = useState(false),
    [error, fail] = useState("");
  return (
    <dialog className="drawer" ref={drawer} onCancel={close}>
      <div className="row">
        <h2>{r.name || r.id}</h2>
        <button onClick={close}>Close</button>
      </div>
      <p>
        {r.stage} · {r.idle} days since {stamp(r.touched)}
      </p>
      <button onClick={() => inspect(r.id)}>Inspect source timeline ↗</button>
      {!historical && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            spin(true);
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
            } catch (e) {
              fail((e as Error).message);
              spin(false);
            }
          }}
        >
          <p>Personal notes are separate from imported evidence.</p>
          <textarea
            name="note"
            aria-label="Personal note"
            placeholder="Next step or decision…"
            maxLength={2000}
          />
          <label>
            Follow-up date
            <input type="date" name="due" defaultValue={r.due || ""} />
          </label>
          <label>
            Review status
            <select
              aria-label="Review status"
              value={action}
              onChange={(e) => set(e.target.value)}
            >
              <option>Review</option>
              <option>Snoozed</option>
              <option>Complete</option>
            </select>
          </label>
          {action === "Snoozed" && (
            <label>
              Wake on
              <input type="date" name="snooze" required />
            </label>
          )}
          <button disabled={busy} className="primary">
            Save review
          </button>
          {error && <p role="alert">{error}</p>}
        </form>
      )}
      <h2>Review history</h2>
      {!data ? (
        status
      ) : !data.length ? (
        <p>No reviews at this cutoff.</p>
      ) : (
        data.map((v) => (
          <section key={v.id}>
            <b>
              {v.status} · {stamp(v.created_at)}
            </b>
            <p>{v.note}</p>
            {v.due && "Due " + v.due} {v.snooze && "Wake " + v.snooze}
          </section>
        ))
      )}
    </dialog>
  );
}
