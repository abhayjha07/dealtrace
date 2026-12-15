import { Inspector } from "./Investigation";
import Analysis from "./Analysis";
import {
  lazy,
  Suspense,
  useState,
  useEffect,
  useRef,
  type FormEvent,
} from "react";
import { createRoot } from "react-dom/client";
import {
  PanelLeft,
  ListChecks,
  Sliders,
  Plug,
  ChartSpline,
  Compass,
  Sun,
  Moon,
  LayoutDashboard,
  Table2,
  ChartNoAxesCombined,
  BrainCircuit,
  FlaskConical,
  FolderKanban,
  ScanLine,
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

import {
  api,
  useData,
  type Listing,
  type Timeline,
  title,
  day,
  money,
  stamp,
} from "./api";
function Importer({
  close,
  done,
}: {
  close: () => void;
  done: (s: string, b: string) => void;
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
        r.batch_id,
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
  batch,
  cut,
  id,
  choose,
  load,
}: {
  cut: string;
  batch: string;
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
        batch,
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

function Review({
  id,
  cut,
  at,
  change,
  generated,
}: {
  id: string;
  cut: string;
  at: string;
  change: Choose;
  generated: boolean;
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
          <span className="kicker">Deal Autopsy　/　{id}</span>
          {data?.is_demo && (
            <small>
              {generated ? "Generated · Fictional" : "Fictional demo"}
            </small>
          )}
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
          <p>
            {cut
              ? "Historical review · Only evidence recorded by this time"
              : "Retrospective review · All evidence through now"}
          </p>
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
              defaultValue={new Date(at).toISOString().slice(0, 19)}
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
                    onClick={() => change(e.recorded_at)}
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
          {data && (
            <Inspector
              id={id}
              selected={selected}
              data={data}
              at={at}
              change={change}
            />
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
      {data && <Analysis own={data} id={id} at={at} jump={jump} />}
    </>
  );
}
import {
  Business,
  Catalog,
  INDIA,
  DEMO,
  label,
  type Sources,
  type Scope,
} from "./Business";
const Lab = lazy(() => import("./Lab").then((m) => ({ default: m.Lab })));
const Actions = lazy(() => import("./Actions"));
const Planning = lazy(() => import("./Planning"));
const Provider = lazy(() => import("./Provider"));
import "./shell.css";
const nav = [
  ["Overview", LayoutDashboard],
  ["Action Center", ListChecks],
  ["Opportunities", Table2],
  ["Deal Autopsy", ScanLine],
  ["Analytics", ChartNoAxesCombined],
  ["Forecast", ChartSpline],
  ["Scenarios", Sliders],
  ["AI Analyst", BrainCircuit],
  ["Model Lab", FlaskConical],
  ["Data Sources", FolderKanban],
  ["AI Provider", Plug],
] as const;
const destinations = nav.filter(
  ([name]) => !__DEMO__ || !["AI Provider", "Data Sources"].includes(name),
);
const anchor = (page: string) => "#" + page.toLowerCase().replaceAll(" ", "-");
function publicRoute() {
  return (
    destinations.find(([name]) => anchor(name) === location.hash)?.[0] ??
    "Overview"
  );
}
function App() {
  const { data, status } = useData<Sources>("/sources");
  return data ? <Shell initial={data} /> : status;
}
function preferences(batch: string): Scope {
  try {
    const v = JSON.parse(localStorage.getItem("filters-" + batch) || "{}");
    return v && typeof v === "object" && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
}
function Shell({ initial }: { initial: Sources }) {
  const [sources, replace] = useState(initial);
  const generated = initial.history.some((b) => b.id === INDIA);
  const [page, setPage] = useState<string>(
      __DEMO__ ? publicRoute() : generated ? "Overview" : "Deal Autopsy",
    ),
    [batch, setBatch] = useState(generated ? INDIA : ""),
    [id, choose] = useState(""),
    [cut, setCut] = useState(""),
    [now, refresh] = useState(
      __DEMO__ ? "2026-12-15T00:00:00Z" : new Date().toISOString(),
    ),
    [modal, open] = useState(false),
    [notice, tell] = useState(""),
    [busy, set] = useState(false);
  const [dark, theme] = useState(localStorage.theme === "dark"),
    [mini, collapse] = useState(localStorage.sidebar === "mini"),
    [query, search] = useState("");
  const [scope, setScope] = useState<Scope>(() => preferences(batch));
  const [tour, guide] = useState(generated && !localStorage.tour);
  function dismiss() {
    localStorage.tour = "seen";
    guide(false);
  }
  const palette = useRef<HTMLDialogElement>(null);
  function command() {
    search("");
    palette.current?.showModal();
  }
  useEffect(() => {
    const listener = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        command();
      }
    };
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    localStorage.theme = dark ? "dark" : "light";
  }, [dark]);
  function update(v: Scope) {
    setScope(v);
    if (!cut) localStorage.setItem("filters-" + batch, JSON.stringify(v));
  }
  function change(v: string) {
    dismiss();
    setCut(v);
    setScope({});
    search("");
    refresh(__DEMO__ ? "2026-12-15T00:00:00Z" : new Date().toISOString());
    tell("");
    open(false);
  }
  function switchBatch(b: string) {
    setBatch(b);
    choose("");
    change("");
    setScope(preferences(b));
  }
  function go(p: string) {
    if (
      cut &&
      (page === "Deal Autopsy" ||
        ["Model Lab", "Data Sources", "AI Provider"].includes(p))
    )
      return;
    dismiss();
    setPage(p);
    if (__DEMO__) history.replaceState(null, "", anchor(p));
    tell("");
    window.scrollTo(0, 0);
    palette.current?.close();
  }
  function inspect(key: string) {
    choose(key);
    go("Deal Autopsy");
  }
  async function finish(message: string, b: string) {
    switchBatch(b);
    go("Deal Autopsy");
    tell(message);
    replace(await api("/sources"));
  }
  async function load() {
    set(true);
    try {
      const r = await api("/demo", { method: "POST" });
      await finish(
        r.duplicate ? "Fictional demo already loaded" : "Fictional demo loaded",
        generated ? DEMO : "",
      );
      choose("D101");
    } catch (e) {
      tell((e as Error).message);
    } finally {
      set(false);
    }
  }
  const source = generated ? batch : batch || sources.history[0]?.id || DEMO;
  const scopePage = !["Data Sources", "Model Lab", "AI Provider"].includes(
    page,
  );
  useEffect(() => {
    if (!__DEMO__) return;
    function navigate() {
      if (cut) {
        history.replaceState(null, "", anchor(page));
        return;
      }
      setPage(publicRoute());
      window.scrollTo(0, 0);
    }
    window.addEventListener("hashchange", navigate);
    return () => window.removeEventListener("hashchange", navigate);
  }, [page, cut]);
  const allowed = destinations.filter(
    ([v]) =>
      !cut ||
      (page === "Deal Autopsy"
        ? v === "Deal Autopsy"
        : !["Model Lab", "Data Sources", "AI Provider"].includes(v)),
  );
  return (
    <div className={"shell " + (mini ? "mini" : "")}>
      <nav>
        <div className="word">
          <svg viewBox="0 0 36 36" aria-label="DealTrace mark">
            <path
              fill="#ff6037"
              d="M3 3h14a15 15 0 0 1 0 30H3l7-9h7a6 6 0 0 0 0-12H3z"
            />
            <path fill="currentColor" d="M3 15h16l-5 6H3z" />
          </svg>
          <b>DealTrace</b>
        </div>
        <div className="navlabel">Workspace</div>
        {allowed.map(([name, Icon]) => (
          <button
            title={name}
            key={name}
            aria-pressed={page === name}
            onClick={() => go(name)}
          >
            <Icon />
            <span>{name}</span>
          </button>
        ))}
        <div className="navfoot">
          <div className="navlabel">Environment</div>
          <span className="local">
            {__DEMO__ ? "Fictional · Read only" : "●　Local workspace"}
          </span>
        </div>
      </nav>
      <div className="surface">
        <header inert={busy}>
          <button
            className="collapse"
            title="Toggle sidebar"
            onClick={() => {
              localStorage.sidebar = mini ? "full" : "mini";
              collapse(!mini);
            }}
          >
            <PanelLeft />
          </button>
          {page !== "Overview" &&
            generated &&
            !(cut && page === "Deal Autopsy") && (
              <button className="crumb" onClick={() => go("Overview")}>
                Overview　/
              </button>
            )}
          <b>{page}</b>
          <button className="command" onClick={command}>
            <Search /> <span>Search　⌘ K</span>
          </button>
          {!cut && generated && (
            <button title="Demo guide" onClick={() => guide(!tour)}>
              <Compass />
            </button>
          )}
          <button title="Toggle theme" onClick={() => theme(!dark)}>
            {dark ? <Sun /> : <Moon />}
          </button>
          {__DEMO__ && !cut ? (
            <a className="pdf" href="https://github.com/abhayjha07/dealtrace">
              Source
            </a>
          ) : !cut ? (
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
        <div className="content" inert={busy}>
          {__DEMO__ && (
            <div className="publicNotice">
              Interactive demo · Fictional data · Read only{" "}
              <span>Browser calculations · No uploads or shared notes</span>
            </div>
          )}
          <div className="row wrap heading">
            <div>
              <div className="kicker">
                DealTrace　/　
                {page === "Deal Autopsy"
                  ? "Investigation"
                  : "Revenue operations"}
              </div>
              {page === "Deal Autopsy" ? (
                <h2>Deal Autopsy</h2>
              ) : (
                <h1>{page === "Overview" ? "Revenue overview" : page}</h1>
              )}
            </div>
            {scopePage && page !== "Deal Autopsy" && (
              <form
                className="tools"
                onSubmit={(e) => {
                  e.preventDefault();
                  change(
                    new Date(
                      String(new FormData(e.currentTarget).get("snapshot")) +
                        "Z",
                    ).toISOString(),
                  );
                }}
              >
                <input
                  type="datetime-local"
                  name="snapshot"
                  aria-label="Analytics cutoff"
                  key={now}
                  required
                  defaultValue={(cut || now).slice(0, 16)}
                />
                <button>Apply UTC</button>
              </form>
            )}
            {scopePage &&
              (cut ? (
                <small>
                  {label(source)} · {stamp(cut)}
                </small>
              ) : (
                <div className="tools">
                  <select
                    aria-label="Dataset"
                    value={batch}
                    onChange={(e) => switchBatch(e.target.value)}
                  >
                    {!generated && <option value="">Local pipeline</option>}
                    {sources.history.map((b) => (
                      <option value={b.id} key={b.id}>
                        {label(b.id)}
                        {b.is_demo && b.id !== INDIA && b.id !== DEMO
                          ? " · demo"
                          : ""}
                      </option>
                    ))}
                  </select>
                  {page !== "Deal Autopsy" && (
                    <button
                      onClick={() => {
                        switchBatch(DEMO);
                        inspect("D101");
                      }}
                    >
                      D101 demo ↗
                    </button>
                  )}
                </div>
              ))}
          </div>
          {!cut && tour && (
            <div className="tour">
              <b>Explore fictional records</b>
              <button
                onClick={() => {
                  switchBatch(DEMO);
                  inspect("D101");
                }}
              >
                1 · Rewind D101
              </button>
              <button
                onClick={() => {
                  switchBatch(INDIA);
                  inspect("IN00003");
                }}
              >
                2 · Explain a score
              </button>
              <button
                onClick={() => {
                  switchBatch(INDIA);
                  go("Forecast");
                }}
              >
                3 · Replay revenue
              </button>
              <button onClick={dismiss}>Skip guide</button>
            </div>
          )}
          <Suspense fallback={<p role="status">Opening workspace…</p>}>
            {page === "Action Center" ? (
              <Actions
                key={source + cut}
                refresh={refresh}
                batch={source}
                at={cut || now}
                historical={!!cut}
                inspect={inspect}
              />
            ) : page === "Forecast" || page === "Scenarios" ? (
              <Planning
                historical={!!cut}
                key={page + source + cut}
                scenario={page === "Scenarios"}
                at={cut || now}
                batch={source}
                inspect={inspect}
              />
            ) : page === "AI Provider" ? (
              <Provider />
            ) : page === "Deal Autopsy" ? (
              <div className="workspace">
                <Pipeline
                  key={now + cut + batch}
                  batch={batch}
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
                    key={JSON.stringify([id, now, cut])}
                    id={id}
                    generated={batch === INDIA}
                    cut={cut}
                    at={cut || now}
                    change={change}
                  />
                ) : __DEMO__ ? (
                  <p>Select a visible deal from this dataset.</p>
                ) : (
                  <main>
                    <h2>Review a deal</h2>
                    <p>
                      Load the fictional demo or import CRM records to get
                      started.
                    </p>
                    <button className="primary" onClick={load}>
                      Load demo
                    </button>
                  </main>
                )}
              </div>
            ) : page === "Data Sources" ? (
              <Catalog
                sources={sources}
                load={load}
                upload={() => open(true)}
              />
            ) : page === "Model Lab" ? (
              <Lab />
            ) : (
              <Business
                page={page}
                batch={source}
                scope={scope}
                update={update}
                inspect={inspect}
                go={go}
                at={cut || now}
                historical={!!cut}
                key={page + cut + source}
              />
            )}
          </Suspense>
        </div>
      </div>
      {modal && (
        <Importer
          close={() => open(false)}
          done={(s, b) => finish(s, generated ? b : "")}
        />
      )}
      <dialog ref={palette}>
        <input
          autoFocus
          aria-label="Search commands"
          placeholder="Go to workspace or find deal…"
          value={query}
          onChange={(e) => search(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              palette.current?.querySelector("button")?.focus();
            }
            if (
              e.key === "Enter" &&
              query &&
              allowed.some(([v]) => v.toLowerCase() === query.toLowerCase())
            ) {
              e.preventDefault();
              go(
                allowed.find(
                  ([v]) => v.toLowerCase() === query.toLowerCase(),
                )![0],
              );
              return;
            }
            if (e.key === "Enter" && query && !cut) {
              e.preventDefault();
              update({ q: query });
              go("Opportunities");
            }
          }}
        />
        {allowed
          .filter(([v]) => v.toLowerCase().includes(query.toLowerCase()))
          .map(([v]) => (
            <button key={v} onClick={() => go(v)}>
              {v}
            </button>
          ))}
        {query && !cut && (
          <button
            onClick={() => {
              update({ q: query });
              go("Opportunities");
            }}
          >
            Find “{query}” in {label(source)}
          </button>
        )}
        {cut && <p>Return to latest to search other workspaces.</p>}
      </dialog>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
