import { download } from "./Investigation";
import { growth } from "./numbers.ts";
import { useEffect, useState } from "react";
import { api, money, stamp } from "./api";
import { Plot, compact } from "./Visual";
import { Saved } from "./Saved";
import { RotateCcw, SlidersHorizontal, ArrowUpRight } from "lucide-react";
import { Assistant } from "./Assistant";
export const INDIA =
    "d225d7f77358f30899dafbdf40b2ed5f50d3d64d533fb0912c970017352ce8bd",
  DEMO = "70bb0338bf012791539360b5368a66b81498c615a71109894757b23d59e61105";
export type Sources = {
  history: {
    id: string;
    imported_at: string;
    is_demo: boolean;
    events: number;
    deals: number;
  }[];
  quality: Record<
    string,
    {
      license: string;
      rows: number;
      duplicates: number;
      sha: string;
      missing: Record<string, number>;
    }
  >;
};
export function label(id: string) {
  return id === INDIA
    ? "India · Generated"
    : id === DEMO
      ? "Original · Fictional"
      : "Import · " + id.slice(0, 8);
}
export function Catalog({
  sources,
  load,
  upload,
}: {
  sources: Sources;
  load: () => void;
  upload: () => void;
}) {
  return (
    <>
      <div className="tools">
        <button onClick={load}>Load demo</button>
        <button onClick={upload}>Import CSV</button>
      </div>
      <div className="tile">
        <h2>Import history · INR</h2>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Batch</th>
                <th>Recorded</th>
                <th>Deals</th>
                <th>Events</th>
                <th>Fingerprint</th>
              </tr>
            </thead>
            <tbody>
              {sources.history.map((b) => (
                <tr key={b.id}>
                  <td>
                    {label(b.id)} {b.is_demo ? "· demo" : ""}
                  </td>
                  <td>{stamp(b.imported_at)}</td>
                  <td>{b.deals}</td>
                  <td>{b.events ?? 0}</td>
                  <td title={b.id}>{b.id.slice(0, 14)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <h2>Prepared datasets</h2>
      <p>
        Public snapshots stay offline for evaluation. Only CRM batches with
        recorded events enter historical analytics.
      </p>
      {Object.entries(sources.quality).map(([k, s]) => (
        <div className="tile" key={k}>
          <h2>
            {k} · {s.rows.toLocaleString()} records
          </h2>
          <p>
            {s.license} · {s.duplicates} duplicate rows
          </p>
          {k !== "India" && (
            <a
              href={
                k === "Maven"
                  ? "https://mavenanalytics.io/data-playground/crm-sales-opportunities"
                  : "https://huggingface.co/datasets/markobo/B2B_Sales_data"
              }
            >
              {k === "Maven" ? "Maven Analytics" : "Marko Bohanec · Salvirt"} ↗
            </a>
          )}
          <details>
            <summary>Quality and lineage</summary>
            <p>SHA-256 · {s.sha}</p>
            {Object.entries(s.missing).map(([k, v]) => (
              <div key={k} className="row">
                {k}
                <span>{v} missing</span>
              </div>
            ))}
          </details>
        </div>
      ))}
    </>
  );
}
export type Scope = Record<string, string | number | boolean>;
type Group = {
  label: string;
  n: number;
  known: number;
  wins: number;
  active: number;
  pipeline: number;
  revenue: number;
  average: number;
  median: number;
  cycle: number;
  median_cycle: number;
  stalled: number;
  missing: number;
  biggest: number;
  latest: string;
};
type Row = {
  id: string;
  name: string;
  amount: number;
  stage: string;
  industry: string;
  rep: string;
  idle: number;
  opened: string;
  total: number;
  outcome: string;
};
const dims = [
  "industry",
  "product",
  "rep",
  "team",
  "region",
  "channel",
  "stage",
];
const pct = (n: number, t: number) =>
  t ? ((100 * n) / t).toFixed(1) + "%" : "—";
export function Business({
  page,
  batch,
  scope,
  update,
  inspect,
  go,
  at,
  historical,
}: {
  page: string;
  batch: string;
  scope: Scope;
  update: (s: Scope) => void;
  inspect: (id: string) => void;
  go: (page: string) => void;
  at: string;
  historical: boolean;
}) {
  const [exportError, setExportError] = useState(""),
    [exporting, busy] = useState(false);
  const [more, expand] = useState(false),
    [refresh, retry] = useState(0);
  const body = JSON.stringify({ ...scope, batch, as_of: at });
  const [response, set] = useState<{
      body: string;
      stats: Record<string, Group[]>;
      rows: Row[];
    }>(),
    [error, fail] = useState("");
  useEffect(() => {
    const c = new AbortController();
    const fire = (records: boolean) =>
      api("/metrics?records=" + records, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: c.signal,
        body,
      });
    fail("");
    const timer = setTimeout(
      () =>
        Promise.all([
          fire(false),
          ["Overview", "Opportunities"].includes(page)
            ? fire(true)
            : Promise.resolve([]),
        ])
          .then(([stats, rows]) => {
            if (!c.signal.aborted) set({ body, stats, rows });
          })
          .catch((e) => {
            if (!c.signal.aborted) fail(e.message);
          }),
      scope.q ? 140 : 0,
    );
    return () => {
      clearTimeout(timer);
      c.abort();
    };
  }, [body, refresh, page]);
  const data = response?.body === body ? response.stats : undefined,
    rows = data ? response!.rows : [],
    t = data?.total[0];
  function edit(k: string, v: string | number | boolean) {
    const s = { ...scope, page: 1 };
    if (v === "") delete (s as Scope)[k];
    else (s as Scope)[k] = v;
    update(s);
  }
  function filter(k: string, v: string) {
    edit(k, v);
    go("Opportunities");
  }
  const chart = (
    dim: string,
    title: string,
    metric: keyof Group,
    kind = "bar",
    wide = false,
  ) => {
    const group = (data?.[dim] ?? []).filter(
      (r) => dim !== "reason" || r.label !== "Unknown",
    );
    return (
      <Plot
        key={dim + title}
        title={title}
        labels={group.map((r) => r.label)}
        kind={kind}
        wide={wide}
        pick={(v) => filter(dim, v)}
        series={{ [metric]: group.map((r) => Number(r[metric] ?? 0)) }}
      />
    );
  };
  const current = Number(scope.page || 1);

  return (
    <>
      <div className="tools filters">
        <label>
          From{" "}
          <input
            aria-label="First observation from"
            type="date"
            value={String(scope.start || "")}
            onChange={(e) => edit("start", e.target.value)}
          />
        </label>
        <label>
          To{" "}
          <input
            aria-label="First observation through"
            type="date"
            value={String(scope.end || "")}
            onChange={(e) => edit("end", e.target.value)}
          />
        </label>
        <button onClick={() => expand(!more)} aria-pressed={more}>
          <SlidersHorizontal /> Filters
        </button>
        {!historical && (
          <Saved
            key={batch}
            storage={"views-" + batch}
            apply={update}
            value={scope}
          />
        )}
        <button onClick={() => update({})} title="Reset filters">
          <RotateCcw /> Reset
        </button>
      </div>
      {more && (
        <div className="tools tile">
          {dims.map((k) => (
            <label key={k}>
              {k}
              <select
                value={String(scope[k] || "")}
                onChange={(e) => edit(k, e.target.value)}
              >
                <option value="">All</option>
                {data?.[k]?.map((g) => (
                  <option key={g.label}>{g.label}</option>
                ))}
              </select>
            </label>
          ))}
          {["minimum", "maximum"].map((k) => (
            <label key={k}>
              {k} ₹
              <input
                type="number"
                min="0"
                value={String(scope[k] || "")}
                onChange={(e) => edit(k, e.target.value)}
              />
            </label>
          ))}
        </div>
      )}
      <div className="tools">
        {Object.entries(scope)
          .filter(
            ([k]) =>
              !["sort", "page", "descending", "start", "end"].includes(k),
          )
          .map(([k, v]) => (
            <button className="chip" key={k} onClick={() => edit(k, "")}>
              {k} · {String(v)} ×
            </button>
          ))}
      </div>
      {page === "Opportunities" && (
        <div className="tools">
          {!__DEMO__ && (
            <button
              disabled={exporting || !t?.n}
              onClick={async () => {
                busy(true);
                setExportError("");
                try {
                  const res = await fetch("/api/opportunities/export.csv", {
                    method: "POST",
                    body,
                    headers: { "Content-Type": "application/json" },
                  });
                  if (!res.ok) throw Error();
                  download(
                    "records-" + at.slice(0, 10) + ".csv",
                    await res.text(),
                  );
                } catch {
                  setExportError("CSV unavailable. Try again.");
                } finally {
                  busy(false);
                }
              }}
            >
              {exporting ? "Exporting…" : "Export filtered CSV"}
            </button>
          )}
          {exportError && <span role="alert">{exportError}</span>}
          <input
            placeholder="Search opportunity or ID"
            aria-label="Search records"
            value={String(scope.q || "")}
            onChange={(e) => edit("q", e.target.value)}
          />
        </div>
      )}
      {error ? (
        <button onClick={() => retry(refresh + 1)}>{error} · Retry</button>
      ) : !t || !data ? (
        <p role="status">Reading recorded evidence…</p>
      ) : !t.n ? (
        <p>No recorded matches. Check your date range and filters.</p>
      ) : (
        <>
          {page === "AI Analyst" ? (
            <Assistant
              key={body}
              body={body}
              inspect={inspect}
              go={go}
              drill={(s) => {
                update(s);
                go("Opportunities");
              }}
            />
          ) : (
            <>
              {page !== "Opportunities" && (
                <>
                  <p>
                    Last observed activity · {stamp(t.latest)}　/　Snapshot ·{" "}
                    {stamp(at)}
                  </p>
                  <div className="kpis">
                    {[
                      [
                        "Open pipeline",
                        t.active === null
                          ? "Unavailable"
                          : "₹" + compact(Number(t.active)),
                        t.n - t.known + " without closure",
                      ],
                      [
                        "Closed revenue",
                        t.revenue === null
                          ? "Unavailable"
                          : "₹" + compact(Number(t.revenue)),
                        t.wins + " recorded wins",
                      ],
                      [
                        "Win rate",
                        pct(t.wins, t.known),
                        t.known + " known outcomes",
                      ],
                      [
                        "Median cycle",
                        t.median_cycle !== null
                          ? Math.round(t.median_cycle) + "d"
                          : "—",
                        t.n + " opportunities",
                      ],
                    ].map(([k, v, n]) => (
                      <div key={k}>
                        <span>{k}</span>
                        <strong>{v}</strong>
                        <span>{n}</span>
                      </div>
                    ))}
                  </div>
                  {page === "Overview" ? (
                    <>
                      <div className="plots hero">
                        {chart(
                          "month",
                          "Won value by opening month · ₹",
                          "revenue",
                          "line",
                        )}
                        <div className="tile">
                          <div className="row">
                            <h2>Pipeline mix</h2>
                            <small>{t.n.toLocaleString()} deals</small>
                          </div>
                          {data.stage.slice(0, 8).map((g, i) => (
                            <button
                              key={g.label}
                              className="meter"
                              onClick={() => filter("stage", g.label)}
                            >
                              <span>{g.label}</span>
                              <i>
                                <em
                                  style={{
                                    width: (g.n / t.n) * 100 + "%",
                                    background: [
                                      "#e95431",
                                      "#14977d",
                                      "#64758d",
                                    ][i % 3],
                                  }}
                                />
                              </i>
                              {g.n.toLocaleString()}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="tools watch">
                        <button
                          onClick={() => {
                            edit("stalled", true);
                            go("Opportunities");
                          }}
                        >
                          {t.stalled} inactive for 14+ days <ArrowUpRight />
                        </button>
                        <button
                          onClick={() => {
                            edit("incomplete", true);
                            go("Opportunities");
                          }}
                        >
                          {t.missing} incomplete profiles <ArrowUpRight />
                        </button>
                        <button onClick={() => go("Analytics")}>
                          Explore analytics <ArrowUpRight />
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="tile tools">
                        {[
                          ["Pipeline", t.pipeline],
                          ["Mean deal", t.average],
                          ["Median deal", t.median],
                        ].map(([k, v]) => (
                          <small key={k}>
                            {k}{" "}
                            {v === null
                              ? "Unavailable"
                              : "₹" + compact(Number(v))}
                          </small>
                        ))}
                        <small>
                          Largest win share {pct(t.biggest, t.revenue)}
                        </small>
                        <small>
                          Mean cycle{" "}
                          {t.cycle === null
                            ? "—"
                            : Number(t.cycle).toFixed(1) + "d"}
                        </small>
                        <small>Complete {pct(t.n - t.missing, t.n)}</small>
                        <small title="Open value × observed win rate / mean closed cycle">
                          Velocity{" "}
                          {t.known && Number(t.cycle) > 0 && t.active !== null
                            ? "₹" +
                              compact((t.active * t.wins) / t.known / t.cycle) +
                              "/day"
                            : "—"}
                        </small>
                      </div>
                      <div className="plots">
                        <Movement key={body} body={body} />
                        <Plot
                          title="Outcome funnel · counts"
                          kind="funnel"
                          labels={["Observed", "Closed", "Won"]}
                          series={{ Count: [t.n, t.known, t.wins] }}
                        />
                        <Plot
                          title="Calendar opening cohorts · conversion %"
                          kind="heatmap"
                          labels={data.month
                            .filter((g) => g.known)
                            .map((g) => g.label)}
                          series={{
                            Percent: data.month
                              .filter((g) => g.known)
                              .map(
                                (g) => +((100 * g.wins) / g.known).toFixed(1),
                              ),
                          }}
                          pick={(v) => filter("month", v)}
                        />
                        {chart("industry", "Industry · won ₹", "revenue")}
                        {chart("product", "Product · won ₹", "revenue")}
                        {chart("channel", "Channel · won ₹", "revenue")}
                        {chart("rep", "Representative · wins", "wins")}
                        {chart("band", "Deal size · records", "n")}
                        {chart(
                          "quarter",
                          "Quarterly cohorts · won ₹",
                          "revenue",
                          "line",
                        )}
                        <Plot
                          title="Stage age · unresolved deals"
                          kind="aging"
                          labels={data.aging
                            .filter((r) => !r.label.endsWith(" · Closed"))
                            .map((r) => r.label)}
                          series={{
                            Count: data.aging
                              .filter((r) => !r.label.endsWith(" · Closed"))
                              .map((r) => r.n),
                          }}
                          pick={(v) => {
                            const parts = v.split(" · ");
                            const age = parts.pop()!;
                            update({
                              ...scope,
                              page: 1,
                              age,
                              stage: parts.join(" · "),
                            });
                            go("Opportunities");
                          }}
                        />
                        <Plot
                          title="Quarterly cohort growth · %"
                          labels={growth(data.quarter).map((r) => r.label)}
                          series={{
                            Change: growth(data.quarter).map((r) => r.change),
                          }}
                          pick={(v) => filter("quarter", v)}
                        />
                        {chart("reason", "Recorded loss detail", "n")}
                        {chart(
                          "month",
                          "Opening cohort · wins",
                          "wins",
                          "heatmap",
                          true,
                        )}
                      </div>
                    </>
                  )}
                </>
              )}
              {page !== "Analytics" && (
                <div className="tile">
                  <div className="row">
                    <h2>
                      {page === "Overview"
                        ? "Recent opportunities"
                        : "Recorded opportunities"}
                    </h2>
                    <small>{t.n.toLocaleString()} records</small>
                  </div>
                  <div className="scroll">
                    <table>
                      <thead>
                        <tr>
                          {["name", "stage", "amount", "opened", "idle"].map(
                            (k) => (
                              <th key={k}>
                                <button
                                  onClick={() =>
                                    update({
                                      ...scope,
                                      sort: k,
                                      descending:
                                        scope.sort === k
                                          ? !scope.descending
                                          : true,
                                      page: 1,
                                    })
                                  }
                                >
                                  {k}{" "}
                                  {scope.sort === k
                                    ? scope.descending
                                      ? "↓"
                                      : "↑"
                                    : "↕"}
                                </button>
                              </th>
                            ),
                          )}
                          <th>Rep</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows
                          .slice(0, page === "Overview" ? 6 : 25)
                          .map((r) => (
                            <tr key={r.id}>
                              <td>
                                <button onClick={() => inspect(r.id)}>
                                  <span className="mono">{r.id}</span>
                                  {r.name || "Unknown"}
                                </button>
                              </td>
                              <td>
                                <span className={"badge " + r.outcome}>
                                  {r.stage ?? "—"}
                                </span>
                              </td>
                              <td>
                                {money(
                                  r.amount === null ? null : String(r.amount),
                                )}
                              </td>
                              <td>{stamp(r.opened).slice(0, 10)}</td>
                              <td>{r.idle}d</td>
                              <td>{r.rep || "—"}</td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                  {page === "Opportunities" && (
                    <div className="row">
                      <button
                        disabled={current <= 1}
                        onClick={() => edit("page", current - 1)}
                      >
                        Previous
                      </button>
                      {current} / {Math.ceil(t.n / 25)}
                      <button
                        disabled={current * 25 >= t.n}
                        onClick={() => edit("page", current + 1)}
                      >
                        Next
                      </button>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
          <p>
            UTC opening cohorts · First recorded activity through {stamp(at)}.
            No recorded closure means unresolved. Amounts use the last observed
            INR value.
          </p>
        </>
      )}
    </>
  );
}

function Movement({ body }: { body: string }) {
  const [flow, set] =
    useState<{ stage: string; previous: string; n: number }[]>();
  const [error, fail] = useState(false);
  useEffect(() => {
    const c = new AbortController();
    api("/movement", {
      signal: c.signal,
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
    })
      .then((v) => {
        if (!c.signal.aborted) set(v);
      })
      .catch(() => fail(true));
    return () => c.abort();
  }, [body]);
  if (error) return <p>Movement unavailable.</p>;
  return flow ? (
    <Plot
      wide
      title="Stage movement · observed transitions"
      kind="sankey"
      labels={flow.map((r) => r.previous + " → " + r.stage)}
      series={{ Transitions: flow.map((r) => r.n) }}
    />
  ) : (
    <p>Reading stage changes…</p>
  );
}
