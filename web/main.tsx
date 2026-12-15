import Analysis from "./Analysis";
import { useState, useEffect, useRef, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import {
  Layers,
  Search,
  ChevronLeft,
  ChevronRight,
  Upload,
  Database,
  History,
  Rewind,
  ArrowRight,
  Clock3,
  X,
  Download,
  Filter,
  MessageSquare,
  Flag,
  GitBranch,
  RefreshCw,
} from "lucide-react";
import "@fontsource-variable/inter/index.css";
import "./style.css";

export type Deal = {
  id: string;
  name: string | null;
  stage: string | null;
  outcome: string | null;
  amount_inr: string | null;
  is_demo: boolean;
};
type EventRow = Deal & {
  kind: string;
  occurred_at: string;
  recorded_at: string;
  detail: string;
};
type Timeline = {
  state: Deal;
  events: EventRow[];
  is_demo: boolean;
  supporting_event_ids: Record<string, string>;
};
type Listing = { items: Deal[]; total: number; stages: string[] };
export const money = (n: string | null) =>
  n === null
    ? "Unavailable"
    : "₹" + Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const title = (name: string | null, demo: boolean) =>
  demo ? name?.replace(/^Demo /, "") : name;
export const stamp = (iso: string) =>
  new Date(iso).toISOString().slice(0, 19).replace("T", " ") + " UTC";
const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
export async function api(path: string, options?: RequestInit) {
  const res = await fetch("/api" + path, { cache: "no-store", ...options });
  if (!res.ok) {
    const d = (await res.json().catch(() => null))?.detail;
    throw Error(
      d?.file
        ? d.file + " · Row " + d.row + " · " + d.message
        : typeof d === "string"
          ? d
          : "Request failed. Check the API and try again.",
    );
  }
  return res.json();
}
export function useData<T>(path: string) {
  const [value, set] = useState<{ path: string; data?: T; error?: string }>();
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    set(undefined);
    api(path, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) set({ path, data });
      })
      .catch((e) => {
        if (!controller.signal.aborted) set({ path, error: e.message });
      });
    return () => controller.abort();
  }, [path, attempt]);
  const active = value?.path === path ? value : undefined;
  return {
    data: active?.data,
    status: active?.error ? (
      <div role="alert">
        {active.error} <button onClick={() => retry(attempt + 1)}>Retry</button>
      </div>
    ) : (
      <p role="status">Loading…</p>
    ),
  };
}
function Importer({
  close,
  done,
}: {
  close: () => void;
  done: (s: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  const [busy, set] = useState(false),
    [error, fail] = useState("");
  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const body = new FormData(e.currentTarget);
    if (!(body.get("events") as File).name) body.delete("events");
    set(true);
    fail("");
    try {
      const r = await api("/import", { method: "POST", body });
      done(
        (r.duplicate ? "Already imported" : "Imported") +
          " · " +
          r.opportunities +
          " deals · " +
          r.events +
          " events",
      );
    } catch (e) {
      fail((e as Error).message);
      set(false);
    }
  }
  return (
    <dialog ref={ref} onCancel={(e) => (busy ? e.preventDefault() : close())}>
      <form onSubmit={send}>
        <div className="row">
          <h2>Import CRM data</h2>
          <button
            type="button"
            disabled={busy}
            aria-label="Close"
            onClick={close}
          >
            <X />
          </button>
        </div>
        <p>
          UTF-8 CSV with headers. Use unique IDs and plain INR amounts. All rows
          are checked before saving.
        </p>
        {["opportunities", "events"].map((file, i) => (
          <section key={file}>
            <label>
              {file}.csv {i ? "(optional)" : "(required)"}
              <input type="file" accept=".csv" name={file} required={!i} />
            </label>
            <p>
              {i
                ? "id, opportunity_id, occurred_at, recorded_at, kind, detail. Match opportunity IDs and use zoned ISO times. Include name, amount_inr and stage when observed."
                : "id, name, amount_inr, stage, outcome (open, won or lost)."}
            </p>
            <a download href={"/api/samples/" + file + ".csv"}>
              <Download /> Download fictional sample
            </a>
          </section>
        ))}
        <p>
          Without events, deals appear only in the latest pipeline. Rewind and
          comparisons need recorded history. Existing IDs cannot be updated.
        </p>
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={busy}>
          {busy ? "Uploading and validating…" : "Import files"}
        </button>
      </form>
    </dialog>
  );
}
type Choose = (id: string) => void;
function Pipeline({
  cut,
  id,
  choose,
  load,
}: {
  cut: string;
  id: string;
  choose: Choose;
  load: () => void;
}) {
  const [q, search] = useState(""),
    [stage, filter] = useState(""),
    [page, go] = useState(1);
  const { data, status } = useData<Listing>(
    "/opportunities?" +
      new URLSearchParams({
        q,
        stage,
        page: String(page),
        size: "6",
        ...(cut ? { as_of: cut } : {}),
      }),
  );
  useEffect(() => {
    if (!id && data?.items.length) choose(data.items[0].id);
  }, [data, id]);
  return (
    <aside>
      <div className="row">
        <h2>Pipeline {data && <small>{data.total}</small>}</h2>
      </div>
      <p>{cut ? stamp(cut) : "Latest CRM values"}</p>
      <label className="control">
        <Search />
        <input
          aria-label="Search deals"
          placeholder="Search deals…"
          value={q}
          onChange={(e) => {
            search(e.target.value);
            go(1);
          }}
        />
      </label>
      <label className="control">
        <Filter />
        <select
          aria-label="Filter stage"
          value={stage}
          onChange={(e) => {
            filter(e.target.value);
            go(1);
          }}
        >
          <option value="">All stages</option>
          {data?.stages.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
      {!data ? (
        status
      ) : (
        <>
          {data.items.map((d) => (
            <button
              className="deal"
              key={d.id}
              aria-pressed={id === d.id}
              onClick={() => choose(d.id)}
            >
              <span className="row">
                <b>{title(d.name, d.is_demo) || d.id}</b>
                {d.is_demo && <small>Demo</small>}
              </span>
              <span className="row">
                <span>{money(d.amount_inr)}</span>
                <span className={"badge " + d.outcome}>
                  {d.stage || "Unavailable"}
                </span>
              </span>
            </button>
          ))}
          {!data.items.length && (
            <p>
              {cut
                ? "No matching evidence at this cutoff."
                : "No matching deals."}
            </p>
          )}
          <div className="row pages">
            <button
              aria-label="Previous page"
              disabled={page === 1}
              onClick={() => go(page - 1)}
            >
              <ChevronLeft />
            </button>
            Page {page} of {Math.max(1, Math.ceil(data.total / 6))}
            <button
              aria-label="Next page"
              disabled={page * 6 >= data.total}
              onClick={() => go(page + 1)}
            >
              <ChevronRight />
            </button>
          </div>
        </>
      )}
      {!cut && (
        <button className="load" onClick={load}>
          <Database /> Load demo
        </button>
      )}
    </aside>
  );
}
export type Context = { id: string; at: string; jump: Choose };
function Review({
  id,
  cut,
  at,
  change,
}: {
  id: string;
  cut: string;
  at: string;
  change: Choose;
}) {
  const { data, status } = useData<Timeline>(
    "/opportunities/" + id + "/timeline?as_of=" + encodeURIComponent(at),
  );
  const [selected, select] = useState("");
  function jump(key: string) {
    select(key);
    const el = document.getElementById("source-" + key);
    el?.focus({ preventScroll: true });
    el?.scrollIntoView({ block: "center" });
  }
  const state = data?.state;
  return (
    <>
      <main id="review">
        <div className="row">
          <span className="kicker">Deal review　/　{id}</span>
          {data?.is_demo && <small>Fictional demo</small>}
        </div>
        <h1>
          {data
            ? title(state?.name ?? null, data.is_demo) || "Name unavailable"
            : "Loading deal…"}
        </h1>
        <section className="rewind">
          <div className="row">
            <h2>
              <History /> Deal rewind
            </h2>
            <button disabled={!cut} onClick={() => change("")}>
              <RefreshCw /> {cut ? "Return to latest" : "Latest"}
            </button>
          </div>
          <form
            className="time"
            onSubmit={(e) => {
              e.preventDefault();
              const v = String(new FormData(e.currentTarget).get("time"));
              change(new Date(v + "Z").toISOString());
            }}
          >
            <input
              aria-label="Cutoff UTC"
              name="time"
              type="datetime-local"
              required
              step="1"
              defaultValue={at.slice(0, 19)}
            />{" "}
            UTC{" "}
            <button className="primary">
              <Rewind /> Rewind
            </button>
          </form>
          {!!data?.events.length && (
            <div className="rail">
              {[...data.events]
                .sort(
                  (a, b) =>
                    Date.parse(a.recorded_at) - Date.parse(b.recorded_at),
                )
                .map((e) => (
                  <button
                    title={"Rewind to " + stamp(e.recorded_at)}
                    key={e.id}
                    onClick={() =>
                      change(new Date(e.recorded_at).toISOString())
                    }
                  >
                    <i />
                    {day(e.recorded_at)}
                  </button>
                ))}
            </div>
          )}
          {data?.is_demo && id === "D101" && (
            <div className="presets">
              Try{" "}
              <button onClick={() => change("2026-01-10T00:00:00Z")}>
                10 Jan 2026
              </button>
              <ArrowRight />
              <button onClick={() => change("2026-01-19T09:00:00Z")}>
                19 Jan · 09:00
              </button>
            </div>
          )}
        </section>
        {!data ? (
          status
        ) : (
          <>
            <div className="snapshot">
              <Clock3 />
              {cut ? "As of " : "Latest · "}
              {stamp(at)}
            </div>
            <div className="metrics">
              {(["amount_inr", "stage", "outcome"] as const).map((k, i) => (
                <div key={k}>
                  {["Amount", "Stage", "Outcome"][i]}
                  <strong>
                    {i === 0
                      ? money(data.state.amount_inr)
                      : data.state[k] || "Unavailable"}
                  </strong>
                  {data.supporting_event_ids[k] && (
                    <button
                      className="cite"
                      onClick={() => jump(data.supporting_event_ids[k])}
                    >
                      {data.supporting_event_ids[k]}
                    </button>
                  )}
                </div>
              ))}
            </div>
            <h2>
              Evidence timeline <small>{data.events.length}</small>
            </h2>
            {!data.events.length && (
              <p>
                No recorded evidence at this cutoff. Snapshot fields are
                unavailable.
              </p>
            )}
            {data.events.map((e) => (
              <article
                tabIndex={-1}
                key={e.id}
                id={"source-" + e.id}
                className={selected === e.id ? "selected" : ""}
              >
                <span className="icon">
                  {e.kind === "activity" ? (
                    <MessageSquare />
                  ) : e.kind === "stage" ? (
                    <GitBranch />
                  ) : (
                    <Flag />
                  )}
                </span>
                <div>
                  <div className="kicker">
                    {e.id} · {e.kind} · {stamp(e.occurred_at)}
                  </div>
                  <b>{e.detail}</b>
                  <p>
                    Recorded {stamp(e.recorded_at)}
                    {e.stage ? " · " + e.stage : ""}
                    {e.amount_inr ? " · " + money(e.amount_inr) : ""}
                  </p>
                </div>
              </article>
            ))}
          </>
        )}
      </main>
      {data && <Analysis id={id} at={at} jump={jump} />}
    </>
  );
}
function App() {
  const [id, choose] = useState(""),
    [cut, setCut] = useState(""),
    [now, refresh] = useState(new Date().toISOString()),
    [modal, open] = useState(false),
    [notice, tell] = useState(""),
    [busy, set] = useState(false);
  function change(v: string) {
    setCut(v);
    refresh(new Date().toISOString());
    tell("");
    open(false);
  }
  async function load() {
    set(true);
    try {
      const r = await api("/demo", { method: "POST" });
      change("");
      choose("D101");
      tell(
        r.duplicate ? "Fictional demo already loaded" : "Fictional demo loaded",
      );
    } catch (e) {
      tell((e as Error).message);
    } finally {
      set(false);
    }
  }
  return (
    <>
      <header>
        <div className="brand">
          <Layers />
          DealTrace
        </div>
        <span>Sales operations</span>
        {!cut ? (
          <button className="primary" onClick={() => open(true)}>
            <Upload /> Import CSV
          </button>
        ) : (
          <button onClick={() => change("")}>Return to latest</button>
        )}
      </header>
      {(notice || busy) && (
        <div role="status">{busy ? "Loading demo…" : notice}</div>
      )}
      <div className="workspace">
        <Pipeline
          key={now + cut}
          cut={cut}
          id={id}
          choose={(v) => {
            choose(v);
            if (id && innerWidth < 800)
              requestAnimationFrame(() =>
                document.getElementById("review")?.scrollIntoView(),
              );
          }}
          load={load}
        />
        {id ? (
          <Review
            key={id + now + cut}
            id={id}
            cut={cut}
            at={cut || now}
            change={change}
          />
        ) : (
          <main>
            <h1>Review a deal</h1>
            <p>Load the fictional demo or import CRM records to get started.</p>
            <button className="primary" onClick={load}>
              Load demo
            </button>
          </main>
        )}
      </div>
      {modal && (
        <Importer
          close={() => open(false)}
          done={(s) => {
            change("");
            choose("");
            tell(s);
          }}
        />
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
