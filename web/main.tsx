import {
  Component,
  lazy,
  Suspense,
  useState,
  useEffect,
  useRef,
  type FormEvent,
  type ReactNode,
} from "react";
import { createRoot } from "react-dom/client";
import {
  PanelLeft,
  ListChecks,
  Sliders,
  Plug,
  ChartSpline,
  HelpCircle,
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
  Upload,
  X,
  Download,
  Clock3,
  Menu,
  RotateCcw,
  ExternalLink,
} from "lucide-react";
import "@fontsource-variable/inter/index.css";
import "./tokens.css";
import "./app.css";
import { Help, type HelpMode } from "./Help";
import { readPreference, remember, welcomeKey } from "./preferences";
const Guide = lazy(() => import("./Guide"));

import { api, useData, stamp } from "./api";
import { Business, type Scope } from "./Business";
import { Catalog } from "./Catalog";
import { INDIA, DEMO, label, type Sources } from "./sources";

const DealAutopsy = lazy(() => import("./DealAutopsy"));
const Lab = lazy(() => import("./Lab").then((m) => ({ default: m.Lab })));
const Actions = lazy(() => import("./Actions"));
const Planning = lazy(() => import("./Planning"));
const Provider = lazy(() => import("./Provider"));

type NavGroup = "Workspace" | "Intelligence" | "Research";
type NavDef = {
  name: string;
  group: NavGroup;
  icon: typeof LayoutDashboard;
  latestOnly?: boolean;
  localOnly?: boolean;
};

const NAV_ITEMS: NavDef[] = [
  { name: "Overview", group: "Workspace", icon: LayoutDashboard },
  { name: "Opportunities", group: "Workspace", icon: Table2 },
  { name: "Action Center", group: "Workspace", icon: ListChecks },
  { name: "Deal Autopsy", group: "Intelligence", icon: ScanLine },
  { name: "Analytics", group: "Intelligence", icon: ChartNoAxesCombined },
  { name: "Forecast", group: "Intelligence", icon: ChartSpline },
  { name: "Scenarios", group: "Intelligence", icon: Sliders },
  { name: "Analyst", group: "Intelligence", icon: BrainCircuit },
  {
    name: "Model Lab",
    group: "Research",
    icon: FlaskConical,
    latestOnly: true,
  },
  {
    name: "Data Sources",
    group: "Research",
    icon: FolderKanban,
    latestOnly: true,
    localOnly: true,
  },
  {
    name: "AI Provider",
    group: "Research",
    icon: Plug,
    latestOnly: true,
    localOnly: true,
  },
];

const DESTINATIONS = NAV_ITEMS.filter((d) => !__DEMO__ || !d.localOnly);

const SLUG = (name: string) => name.toLowerCase().replaceAll(" ", "-");

function parseHash(generated: boolean): {
  page: string;
  deal?: string;
  cut?: string;
  batch?: string;
} {
  const raw = location.hash.replace(/^#/, "");
  const [slugPart, queryPart] = raw.split("?");
  const params = new URLSearchParams(queryPart || "");
  const normalized = slugPart === "ai-analyst" ? "analyst" : slugPart;
  const matched = DESTINATIONS.find((d) => SLUG(d.name) === normalized)?.name;
  const defaultPage = __DEMO__
    ? "Overview"
    : generated
      ? "Overview"
      : "Deal Autopsy";
  return {
    page: matched ?? defaultPage,
    deal: params.get("deal") || undefined,
    cut: params.get("as_of") || undefined,
    batch: params.get("batch") || undefined,
  };
}

function buildHash(page: string, deal: string, cut: string, batch: string) {
  const params = new URLSearchParams();
  if (deal && page === "Deal Autopsy") params.set("deal", deal);
  if (cut) params.set("as_of", cut);
  if (batch) params.set("batch", batch);
  const qs = params.toString();
  return "#" + SLUG(page) + (qs ? "?" + qs : "");
}

class WorkspaceErrorBoundary extends Component<
  { children: ReactNode; onRecover: () => void },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="card">
          <h2>Workspace encountered an unexpected error</h2>
          <p className="muted" style={{ marginTop: 6, marginBottom: 12 }}>
            {this.state.error.message}
          </p>
          <button
            type="button"
            className="primary"
            onClick={() => {
              this.setState({ error: null });
              this.props.onRecover();
            }}
          >
            Recover Overview
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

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
  const [busy, set] = useState(false);
  const [error, fail] = useState("");

  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const body = new FormData(e.currentTarget);
    if (!(body.get("events") as File).name) body.delete("events");
    set(true);
    fail("");
    try {
      const r = await api("/import", { method: "POST", body });
      done(
        `${r.duplicate ? "Already imported" : "Imported"} · ${r.opportunities} deals · ${r.events} events`,
        r.batch_id,
      );
    } catch (err) {
      fail((err as Error).message);
      set(false);
    }
  }

  return (
    <dialog ref={ref} onCancel={(e) => (busy ? e.preventDefault() : close())}>
      <form
        onSubmit={send}
        style={{ display: "flex", flexDirection: "column", gap: 12 }}
      >
        <div className="drawer-header" style={{ marginBottom: 4 }}>
          <h2>Import CRM Data</h2>
          <button
            type="button"
            disabled={busy}
            aria-label="Close"
            onClick={close}
          >
            <X />
          </button>
        </div>
        <p className="muted">
          UTF-8 CSV with headers, unique IDs, and plain INR amounts. Validation
          is atomic across both files.
        </p>
        {["opportunities", "events"].map((file, i) => (
          <section
            key={file}
            className="card"
            style={{ padding: 12, background: "var(--surface-subtle)" }}
          >
            <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <strong>
                {file}.csv {i ? "(optional)" : "(required)"}
              </strong>
              <input type="file" accept=".csv" name={file} required={!i} />
            </label>
            <p className="muted" style={{ fontSize: 12, marginTop: 6 }}>
              {i
                ? "id, opportunity_id, occurred_at, recorded_at, kind, detail (plus optional name, amount_inr, stage)."
                : "id, name, amount_inr, stage, outcome (open, won, or lost)."}
            </p>
            <a
              download
              href={"/api/samples/" + file + ".csv"}
              style={{ marginTop: 6, fontSize: 12.5 }}
            >
              <Download /> Download fictional sample
            </a>
          </section>
        ))}
        {error && (
          <div className="alert-banner" role="alert">
            {error}
          </div>
        )}
        <button type="submit" className="primary" disabled={busy}>
          {busy ? "Uploading and validating…" : "Import files"}
        </button>
      </form>
    </dialog>
  );
}

function preferences(batch: string): Scope {
  try {
    const v = JSON.parse(readPreference("filters-v2-" + batch) || "{}");
    return v && typeof v === "object" && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
}

function BrandMark() {
  return (
    <svg className="brand-mark" viewBox="0 0 40 40" aria-label="DealTrace mark">
      <rect width="40" height="40" fill="var(--accent-strong)" rx="9" />
      <path
        fill="#ffffff"
        d="M10 10h10a10 10 0 0 1 0 20H10l5-6h5a4 4 0 0 0 0-8H10z"
      />
      <path fill="#c7d2fe" d="M10 17h12l-4 6H10z" />
    </svg>
  );
}

function App() {
  const { data, status } = useData<Sources>("/sources");
  return data ? (
    <Shell initial={data} />
  ) : (
    <div style={{ padding: 40, textAlign: "center" }}>{status}</div>
  );
}

function Shell({ initial }: { initial: Sources }) {
  const [sources, replace] = useState(initial);
  const generated = initial.history.some((b) => b.id === INDIA);
  const boot = parseHash(generated);

  const [page, setPage] = useState<string>(boot.page);
  const [batch, setBatch] = useState<string>(
    boot.batch && initial.history.some((h) => h.id === boot.batch)
      ? boot.batch
      : generated
        ? INDIA
        : "",
  );
  const [id, choose] = useState<string>(boot.deal ?? "");
  const [cut, setCut] = useState<string>(boot.cut ?? "");
  const [now, refresh] = useState<string>(
    __DEMO__ ? "2026-12-15T00:00:00Z" : new Date().toISOString(),
  );
  const [modal, open] = useState(false);
  const [notice, tell] = useState("");
  const [busy, set] = useState(false);

  const [dark, theme] = useState(() => readPreference("theme") === "dark");
  const [mini, collapse] = useState(() => readPreference("sidebar") === "mini");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [cutoffOpen, setCutoffOpen] = useState(false);
  const fixtures = sources.history.filter(
    (h) => h.is_demo && (h.id === INDIA || h.id === DEMO),
  );
  const original = fixtures.some((h) => h.id === DEMO);
  const [help, setHelp] = useState<HelpMode | undefined>(() =>
    original &&
    generated &&
    !boot.cut &&
    !boot.deal &&
    !readPreference(welcomeKey)
      ? "welcome"
      : undefined,
  );
  function show(mode?: HelpMode) {
    remember(welcomeKey, "seen");
    setHelp(mode);
  }
  function jump(dest: string, key = "") {
    const next = key === "D101" ? DEMO : INDIA;
    setBatch(next);
    choose(key);
    setCut("");
    setScope({});
    setPage(dest);
    setHelp(undefined);
    tell("");
    setMobileNavOpen(false);
    setCutoffOpen(false);
    palette.current?.close();
    syncHistory(dest, key, "", next);
    window.scrollTo(0, 0);
  }
  const [query, search] = useState("");
  const [scope, setScope] = useState<Scope>(() =>
    boot.cut ? {} : preferences(batch + ":" + boot.page),
  );
  const palette = useRef<HTMLDialogElement>(null);

  const source = generated ? batch : batch || sources.history[0]?.id || DEMO;

  // Sync theme to document & theme-color meta
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    remember("theme", dark ? "dark" : "light");
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", dark ? "#0b0d12" : "#f7f7f5");
  }, [dark]);

  // Sync URL hash with Browser History API (pushState + popstate/hashchange)
  function syncHistory(
    nextPage: string,
    nextDeal: string,
    nextCut: string,
    nextBatch: string,
    replaceEntry = false,
  ) {
    const hash = buildHash(nextPage, nextDeal, nextCut, nextBatch);
    if (location.hash !== hash) {
      if (replaceEntry) history.replaceState(null, "", hash);
      else history.pushState(null, "", hash);
    }
  }

  useEffect(() => {
    function onPop() {
      const parsed = parseHash(generated);
      setPage(parsed.page);
      choose(parsed.deal ?? "");
      const next =
        parsed.batch && sources.history.some((h) => h.id === parsed.batch)
          ? parsed.batch
          : generated
            ? INDIA
            : "";
      setBatch(next);
      setScope(parsed.cut ? {} : preferences(next + ":" + parsed.page));
      setHelp(undefined);
      setCutoffOpen(false);
      setCut(parsed.cut ?? "");

      setMobileNavOpen(false);
    }
    window.addEventListener("popstate", onPop);
    window.addEventListener("hashchange", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("hashchange", onPop);
    };
  }, [generated, sources]);

  // Keyboard shortcuts: Cmd/Ctrl+K command palette, [ toggle sidebar, Alt+1..9 jump
  useEffect(() => {
    const listener = (e: KeyboardEvent) => {
      if (document.querySelector("dialog[open]")) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        search("");
        palette.current?.showModal();
        return;
      }
      if (e.key === "Escape" && mobileNavOpen) {
        setMobileNavOpen(false);
        return;
      }
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "[" && !e.metaKey && !e.ctrlKey && !e.altKey) {
        collapse((prev) => {
          remember("sidebar", !prev ? "mini" : "full");
          return !prev;
        });
      }
      if (e.altKey && /^[1-9]$/.test(e.key)) {
        const dest = DESTINATIONS[Number(e.key) - 1];
        if (dest) {
          e.preventDefault();
          navigate(dest.name);
        }
      }
    };
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  });

  // A drill changes the destination filter without rewriting the source workspace.
  const pendingScope = useRef<Scope | undefined>(undefined);
  function update(v: Scope) {
    setScope(v);
    pendingScope.current = v;
    queueMicrotask(() => {
      if (pendingScope.current !== v) return;
      if (!cut) remember("filters-v2-" + batch + ":" + page, JSON.stringify(v));
      pendingScope.current = undefined;
    });
  }

  function change(v: string) {
    setCut(v);
    setScope({});
    search("");
    refresh(__DEMO__ ? "2026-12-15T00:00:00Z" : new Date().toISOString());
    tell("");
    open(false);
    setCutoffOpen(false);
    syncHistory(page, id, v, batch);
  }

  function switchBatch(b: string) {
    setBatch(b);
    choose("");
    setCut("");
    setScope(preferences(b + ":" + page));
    refresh(__DEMO__ ? "2026-12-15T00:00:00Z" : new Date().toISOString());
    tell("");
    syncHistory(page, "", "", b);
  }

  function navigate(p: string) {
    if (p !== page) setScope(cut ? {} : preferences(batch + ":" + p));
    go(p);
  }
  function go(p: string) {
    if (pendingScope.current && p !== page) {
      if (!cut)
        remember(
          "filters-v2-" + batch + ":" + p,
          JSON.stringify(pendingScope.current),
        );
      pendingScope.current = undefined;
    }
    setPage(p);
    tell("");
    setMobileNavOpen(false);
    setCutoffOpen(false);
    setHelp(undefined);
    window.scrollTo(0, 0);
    palette.current?.close();
    syncHistory(p, id, cut, batch);
  }

  function inspect(key: string) {
    choose(key);
    setPage("Deal Autopsy");
    setMobileNavOpen(false);
    window.scrollTo(0, 0);
    palette.current?.close();
    syncHistory("Deal Autopsy", key, cut, batch);
  }

  async function finish(message: string, b: string) {
    open(false);
    choose("");
    setBatch(b);
    setCut("");
    setScope(preferences(b + ":" + page));
    setPage("Deal Autopsy");
    tell(message);
    replace(await api("/sources"));
    syncHistory("Deal Autopsy", "", "", b);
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
      syncHistory("Deal Autopsy", "D101", "", generated ? DEMO : "", true);
    } catch (e) {
      tell((e as Error).message);
    } finally {
      set(false);
    }
  }

  const currentNavDef = NAV_ITEMS.find((n) => n.name === page);
  const scopePage = !currentNavDef?.latestOnly;
  const blockedByHistorical = Boolean(cut && currentNavDef?.latestOnly);
  if (
    cut &&
    (!/(Z|[+-]\d{2}:\d{2})$/i.test(cut) || !Number.isFinite(Date.parse(cut)))
  )
    return (
      <div className="card" role="alert">
        Invalid historical cutoff. Use a timestamp with a time zone.{" "}
        <button onClick={() => change("")}>Return to latest</button>
      </div>
    );

  return (
    <div className={"app-shell " + (mini ? "collapsed" : "")}>
      {help &&
        (help === "tour" || help === "case" ? (
          <Suspense
            fallback={<button onClick={() => show()}>Skip tour</button>}
          >
            <Guide mode={help} jump={jump} exit={() => show()} />
          </Suspense>
        ) : (
          <Help
            key={help}
            mode={help}
            show={show}
            india={generated}
            original={original}
            deals={fixtures.reduce((n, h) => n + h.deals, 0)}
            events={fixtures.reduce((n, h) => n + h.events, 0)}
            jump={jump}
          />
        ))}
      {mobileNavOpen && (
        <div
          className="mobile-backdrop"
          onClick={() => setMobileNavOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Compact Grouped Navigation */}
      <nav
        className={"sidebar " + (mobileNavOpen ? "mobile-open" : "")}
        aria-label="Primary navigation"
      >
        <div className="brand-row" style={{ justifyContent: "space-between" }}>
          <div className="row-inline" style={{ gap: 10 }}>
            <BrandMark />
            <span className="brand-name">DealTrace</span>
          </div>
          <button
            type="button"
            className="ghost mobile-menu-btn"
            aria-label="Close navigation menu"
            onClick={() => setMobileNavOpen(false)}
          >
            <X />
          </button>
        </div>

        {(["Workspace", "Intelligence", "Research"] as NavGroup[]).map(
          (grp) => {
            const items = DESTINATIONS.filter((d) => d.group === grp);
            if (!items.length) return null;
            return (
              <div className="nav-group" key={grp}>
                <div className="nav-group-label">{grp}</div>
                {items.map((item) => {
                  const Icon = item.icon;
                  const active = page === item.name;
                  const restricted = Boolean(cut && item.latestOnly);
                  return (
                    <button
                      type="button"
                      key={item.name}
                      className={"nav-item " + (restricted ? "restricted" : "")}
                      title={item.name}
                      aria-current={active ? "page" : undefined}
                      onClick={() => navigate(item.name)}
                    >
                      <Icon />
                      <span>{item.name}</span>
                      {restricted && (
                        <span className="nav-badge" style={{ fontSize: 10 }}>
                          Latest
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            );
          },
        )}

        <div className="sidebar-foot">
          <div className="env-pill">
            <span className={"env-dot " + (__DEMO__ ? "demo" : "")} />
            <span className="sidebar-foot-text">
              {__DEMO__
                ? "Fictional · Read-only demo"
                : "Local PostgreSQL workspace"}
            </span>
          </div>
          {__DEMO__ && (
            <span className="muted sidebar-foot-text" style={{ fontSize: 11 }}>
              {fixtures
                .reduce((n, h) => n + h.deals, 0)
                .toLocaleString("en-IN")}{" "}
              fictional opportunities
            </span>
          )}
        </div>
      </nav>

      {/* Main Column */}
      <div className="main-col">
        <header className="topbar" inert={busy}>
          <div className="topbar-left">
            <button
              type="button"
              className="ghost mobile-menu-btn"
              aria-label="Open navigation menu"
              onClick={() => setMobileNavOpen(!mobileNavOpen)}
            >
              <Menu />
            </button>
            <button
              type="button"
              className="ghost desktop-collapse-btn"
              title="Toggle sidebar ([)"
              aria-label="Toggle sidebar"
              onClick={() => {
                remember("sidebar", mini ? "full" : "mini");
                collapse(!mini);
              }}
            >
              <PanelLeft />
            </button>

            <div className="breadcrumbs" aria-label="Breadcrumbs">
              <span>{currentNavDef?.group ?? "Workspace"}</span>
              <span>/</span>
              {page === "Deal Autopsy" && id ? (
                <>
                  <button type="button" onClick={() => choose("")}>
                    Deal Autopsy
                  </button>
                  <span>/</span>
                  <strong className="mono">{id}</strong>
                </>
              ) : (
                <strong>{page}</strong>
              )}
            </div>
          </div>

          <div className="topbar-right">
            {/* Dataset Switcher */}
            {scopePage && (
              <select
                aria-label="Dataset"
                className="select-compact"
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
            )}

            {/* Reporting Cutoff Popover */}
            <div className="cutoff-trigger">
              <button
                type="button"
                className={"cutoff-btn " + (cut ? "active" : "")}
                aria-expanded={cutoffOpen}
                onClick={() => {
                  setCutoffOpen(!cutoffOpen);
                  setHelp(undefined);
                }}
              >
                <Clock3 />
                <span className="tnum">
                  {cut ? `As of ${cut.slice(0, 10)} UTC` : "Latest cutoff"}
                </span>
              </button>

              {cutoffOpen && (
                <div
                  className="popover-panel"
                  role="dialog"
                  aria-label="Reporting cutoff"
                >
                  <div className="row-between">
                    <strong>Historical Knowledge Cutoff</strong>
                    <button
                      type="button"
                      className="ghost"
                      aria-label="Close cutoff menu"
                      onClick={() => setCutoffOpen(false)}
                    >
                      <X />
                    </button>
                  </div>
                  <p className="muted" style={{ fontSize: 12 }}>
                    Only events both occurred and recorded at or before this UTC
                    instant remain visible.
                  </p>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const val = String(
                        new FormData(e.currentTarget).get("snapshot"),
                      );
                      if (val) change(new Date(val + "Z").toISOString());
                    }}
                    style={{ display: "flex", flexDirection: "column", gap: 8 }}
                  >
                    <input
                      type="datetime-local"
                      name="snapshot"
                      aria-label="Analytics cutoff"
                      key={now + cut}
                      required
                      step="1"
                      defaultValue={(cut || now).slice(0, 19)}
                    />
                    <div className="row-between">
                      <button type="submit" className="primary">
                        Apply UTC
                      </button>
                      {cut && (
                        <button type="button" onClick={() => change("")}>
                          <RotateCcw /> Return to latest
                        </button>
                      )}
                    </div>
                  </form>
                  <div
                    style={{
                      borderTop: "1px solid var(--line)",
                      paddingTop: 8,
                    }}
                  >
                    <span className="muted" style={{ fontSize: 11.5 }}>
                      Quick D101 demo walkthrough:
                    </span>
                    <div className="row-inline" style={{ marginTop: 6 }}>
                      <button
                        type="button"
                        className="chip-btn"
                        onClick={() => {
                          setBatch(DEMO);
                          choose("D101");
                          setCut("2026-01-10T00:00:00Z");
                          setPage("Deal Autopsy");
                          setCutoffOpen(false);
                          syncHistory(
                            "Deal Autopsy",
                            "D101",
                            "2026-01-10T00:00:00Z",
                            DEMO,
                          );
                        }}
                      >
                        D101 · Jan 10
                      </button>
                      <button
                        type="button"
                        className="chip-btn"
                        onClick={() => {
                          setBatch(DEMO);
                          choose("D101");
                          setCut("");
                          setPage("Deal Autopsy");
                          setCutoffOpen(false);
                          syncHistory("Deal Autopsy", "D101", "", DEMO);
                        }}
                      >
                        D101 · Latest
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Global Search / Command Palette */}
            <button
              type="button"
              className="search-trigger"
              onClick={() => {
                search("");
                palette.current?.showModal();
              }}
              aria-label="Search commands and deals"
            >
              <Search />
              <span>Search…</span>
              <kbd className="kbd">⌘K</kbd>
            </button>

            {/* Contextual Help & Guided Walkthroughs */}
            <div style={{ position: "relative" }}>
              <button
                type="button"
                className="ghost"
                title="Guided walkthroughs & help"
                aria-label="Guided walkthroughs and help"
                aria-expanded={!!help}
                onClick={() => {
                  show("help");
                  setCutoffOpen(false);
                }}
              >
                <HelpCircle />
              </button>
            </div>
            {/* Theme Toggle */}
            <button
              type="button"
              className="ghost"
              title="Toggle theme"
              aria-label="Toggle color theme"
              onClick={() => theme(!dark)}
            >
              {dark ? <Sun /> : <Moon />}
            </button>

            {/* Primary Contextual Action */}
            {__DEMO__ ? (
              <a
                href="https://github.com/abhayjha07/dealtrace"
                target="_blank"
                rel="noreferrer"
                className="pill"
              >
                Source <ExternalLink style={{ width: 12, height: 12 }} />
              </a>
            ) : (
              <button
                type="button"
                className="primary"
                onClick={() => open(true)}
              >
                <Upload /> Import CSV
              </button>
            )}
          </div>
        </header>

        {(notice || busy) && (
          <div style={{ padding: "10px 24px 0" }}>
            <div className="info-banner" role="status">
              {busy ? "Loading demo…" : notice}
            </div>
          </div>
        )}

        <div className="workspace-body" inert={busy}>
          {cut && !blockedByHistorical && (
            <div className="info-banner">
              <span>
                <strong>Historical cutoff active:</strong> Showing only CRM
                observations occurred and recorded on or before{" "}
                <strong className="tnum">{stamp(cut)}</strong>.
              </span>
              <button type="button" onClick={() => change("")}>
                <RotateCcw /> Return to latest
              </button>
            </div>
          )}

          <WorkspaceErrorBoundary onRecover={() => go("Overview")}>
            <Suspense
              fallback={
                <div className="card" role="status">
                  <p className="muted">Opening {page}…</p>
                </div>
              }
            >
              {blockedByHistorical ? (
                <div className="card">
                  <h2>{page} requires latest view</h2>
                  <p
                    className="muted"
                    style={{ marginTop: 6, marginBottom: 14 }}
                  >
                    Historical cutoff mode (
                    <span className="tnum">{stamp(cut)}</span>) is active.{" "}
                    {page} inspects static evaluation records, import metadata,
                    or live provider settings rather than time-sliced CRM
                    events.
                  </p>
                  <div className="row-inline">
                    <button
                      type="button"
                      className="primary"
                      onClick={() => change("")}
                    >
                      <RotateCcw /> Switch to latest & view {page}
                    </button>
                    <button type="button" onClick={() => go("Overview")}>
                      Stay in historical mode (Overview)
                    </button>
                  </div>
                </div>
              ) : page === "Action Center" ? (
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
                <DealAutopsy
                  key={batch}
                  batch={batch}
                  cut={cut}
                  at={cut || now}
                  id={id}
                  generated={batch === INDIA}
                  choose={(v) => {
                    choose(v);
                    syncHistory("Deal Autopsy", v, cut, batch);
                  }}
                  change={change}
                  load={load}
                />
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
          </WorkspaceErrorBoundary>
        </div>
      </div>

      {modal && (
        <Importer
          close={() => open(false)}
          done={(s, b) => finish(s, generated ? b : "")}
        />
      )}

      {/* Command Palette */}
      <dialog ref={palette} aria-label="Command palette">
        <div
          className="row-between"
          style={{
            paddingBottom: 10,
            borderBottom: "1px solid var(--line)",
            marginBottom: 10,
          }}
        >
          <div className="row-inline" style={{ flex: 1 }}>
            <Search />
            <input
              autoFocus
              aria-label="Search commands"
              placeholder="Jump to workspace, search deal, or toggle theme…"
              value={query}
              onChange={(e) => search(e.target.value)}
              style={{ border: "none", width: "100%", outline: "none" }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  (
                    palette.current?.querySelector(
                      ".cmd-btn",
                    ) as HTMLButtonElement | null
                  )?.focus();
                }
                if (
                  e.key === "Enter" &&
                  query &&
                  DESTINATIONS.some(
                    (d) => d.name.toLowerCase() === query.toLowerCase(),
                  )
                ) {
                  e.preventDefault();
                  navigate(
                    DESTINATIONS.find(
                      (d) => d.name.toLowerCase() === query.toLowerCase(),
                    )!.name,
                  );
                  return;
                }
                if (e.key === "Enter" && query) {
                  e.preventDefault();
                  setScope({ q: query });
                  go("Opportunities");
                }
              }}
            />
          </div>
          <button
            type="button"
            className="ghost"
            onClick={() => palette.current?.close()}
            aria-label="Close palette"
          >
            <X />
          </button>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          {DESTINATIONS.filter((d) =>
            d.name.toLowerCase().includes(query.toLowerCase()),
          ).map((d) => {
            const Icon = d.icon;
            return (
              <button
                type="button"
                key={d.name}
                className="nav-item cmd-btn"
                onClick={() => navigate(d.name)}
              >
                <Icon />
                <span>{d.name}</span>
                <span className="nav-badge">{d.group}</span>
              </button>
            );
          })}

          {query && (
            <button
              type="button"
              className="nav-item cmd-btn"
              onClick={() => {
                setScope({ q: query });
                go("Opportunities");
              }}
            >
              <Search />
              <span>
                Find “{query}” in {label(source)}
              </span>
            </button>
          )}

          {!query && (
            <div
              style={{
                borderTop: "1px solid var(--line)",
                marginTop: 6,
                paddingTop: 8,
                display: "flex",
                flexDirection: "column",
                gap: 4,
              }}
            >
              <button
                type="button"
                className="nav-item cmd-btn"
                onClick={() => {
                  jump("Deal Autopsy", "D101");
                }}
              >
                <ScanLine />
                <span>Investigate D101 (Lotus Logistics)</span>
              </button>
              <button
                type="button"
                className="nav-item cmd-btn"
                onClick={() => {
                  theme(!dark);
                  palette.current?.close();
                }}
              >
                {dark ? <Sun /> : <Moon />}
                <span>Switch to {dark ? "light" : "dark"} theme</span>
              </button>
            </div>
          )}
        </div>
      </dialog>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
