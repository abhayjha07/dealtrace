import { useState, useEffect } from "react";
import {
  useData,
  type Listing,
  type Timeline,
  title,
  money,
  stamp,
} from "./api";
import {
  TimelineStudio,
  EvidenceWorkspace,
  dossierPdfUrl,
  exportDealJson,
  FileText,
  Download,
} from "./Investigation";
import Analysis from "./Analysis";
import {
  Search,
  Filter,
  ChevronLeft,
  ChevronRight,
  Database,
  PanelLeftClose,
  PanelLeftOpen,
  User,
  Building2,
} from "lucide-react";

function DealPicker({
  batch,
  cut,
  id,
  choose,
  load,
  collapsed,
  onToggleCollapse,
}: {
  batch: string;
  cut: string;
  id: string;
  choose: (id: string) => void;
  load: () => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
}) {
  const [q, setQ] = useState("");
  const [stage, setStage] = useState("");
  const [page, setPage] = useState(1);

  const { data, status } = useData<Listing>(
    "/opportunities?" +
      new URLSearchParams({
        q,
        batch,
        stage,
        page: String(page),
        size: "8",
        ...(cut ? { as_of: cut } : {}),
      }),
  );

  useEffect(() => {
    if (!id && data?.items.length) choose(data.items[0].id);
  }, [data, id, choose]);

  if (collapsed) return null;

  return (
    <aside className="deal-rail" aria-label="Opportunity selector">
      <div className="row-between">
        <div className="row-inline">
          <h2 style={{ fontSize: 14 }}>Opportunities</h2>
          {data && (
            <span className="pill tnum">{data.total.toLocaleString()}</span>
          )}
        </div>
        <button
          type="button"
          className="ghost"
          aria-label="Hide deal list"
          title="Collapse deal list"
          onClick={onToggleCollapse}
        >
          <PanelLeftClose />
        </button>
      </div>

      <p className="muted" style={{ fontSize: 11.5 }}>
        {cut ? `As of ${stamp(cut)}` : "Latest CRM snapshot"}
      </p>

      <label className="field-inline" style={{ width: "100%" }}>
        <Search style={{ width: 14, height: 14 }} />
        <input
          aria-label="Search deals"
          placeholder="Search company or ID…"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
          style={{ width: "100%" }}
        />
      </label>

      <label className="field-inline" style={{ width: "100%" }}>
        <Filter style={{ width: 14, height: 14 }} />
        <select
          aria-label="Filter stage"
          value={stage}
          onChange={(e) => {
            setStage(e.target.value);
            setPage(1);
          }}
          style={{ width: "100%" }}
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
          <div className="deal-list">
            {data.items.map((d) => (
              <button
                type="button"
                key={d.id}
                className="deal-item"
                aria-current={id === d.id ? "true" : undefined}
                onClick={() => choose(d.id)}
              >
                <div className="row-between" style={{ width: "100%" }}>
                  <strong style={{ fontSize: 13 }}>
                    {title(d.name, d.is_demo) || d.id}
                  </strong>
                  <span className="mono muted" style={{ fontSize: 11 }}>
                    {d.id}
                  </span>
                </div>
                <div className="row-between" style={{ width: "100%" }}>
                  <span className="muted tnum" style={{ fontSize: 12 }}>
                    {money(d.amount_inr)}
                  </span>
                  <span
                    className={"pill " + (d.outcome || "")}
                    style={{ fontSize: 11 }}
                  >
                    {d.stage || "Unavailable"}
                  </span>
                </div>
              </button>
            ))}
            {!data.items.length && (
              <p className="muted" style={{ padding: "10px 4px" }}>
                {cut
                  ? "No matching evidence at this cutoff."
                  : "No matching deals."}
              </p>
            )}
          </div>

          <div className="row-between" style={{ paddingTop: 4 }}>
            <button
              type="button"
              aria-label="Previous page"
              disabled={page === 1}
              onClick={() => setPage(page - 1)}
            >
              <ChevronLeft />
            </button>
            <span className="muted tnum" style={{ fontSize: 12 }}>
              {page} / {Math.max(1, Math.ceil(data.total / 8))}
            </span>
            <button
              type="button"
              aria-label="Next page"
              disabled={page * 8 >= data.total}
              onClick={() => setPage(page + 1)}
            >
              <ChevronRight />
            </button>
          </div>
        </>
      )}

      {!cut && !__DEMO__ && (
        <button type="button" onClick={load} style={{ width: "100%" }}>
          <Database /> Load demo
        </button>
      )}
    </aside>
  );
}

export default function DealAutopsy({
  batch,
  cut,
  at,
  id,
  generated,
  choose,
  change,
  load,
}: {
  batch: string;
  cut: string;
  at: string;
  id: string;
  generated: boolean;
  choose: (id: string) => void;
  change: (iso: string) => void;
  load: () => void;
}) {
  const [pickerCollapsed, setPickerCollapsed] = useState(
    () => typeof window !== "undefined" && window.innerWidth < 860,
  );
  const [selectedEv, setSelectedEv] = useState("");
  const [previewMs, setPreviewMs] = useState<number | null>(null);

  const {
    data: freshData,
    error: timelineError,
    status,
  } = useData<Timeline>(
    id
      ? "/opportunities/" + id + "/timeline?as_of=" + encodeURIComponent(at)
      : "",
  );
  const [cachedTimeline, setCachedTimeline] = useState<{
    key: string;
    timeline: Timeline;
  } | null>(null);
  useEffect(() => {
    if (freshData && id) {
      setCachedTimeline({ key: batch + "::" + id, timeline: freshData });
    }
  }, [freshData, batch, id]);
  const data =
    freshData ??
    (!timelineError && cachedTimeline?.key === batch + "::" + id
      ? cachedTimeline.timeline
      : undefined);
  const updatingSnapshot = Boolean(!freshData && data && !timelineError);

  // Auto-select first visible deal even if picker is collapsed on mobile
  const { data: firstList } = useData<Listing>(
    !id && pickerCollapsed
      ? "/opportunities?" +
          new URLSearchParams({
            batch,
            page: "1",
            size: "1",
            ...(cut ? { as_of: cut } : {}),
          })
      : "",
  );
  useEffect(() => {
    if (!id && pickerCollapsed && firstList?.items.length) {
      choose(firstList.items[0].id);
    }
  }, [id, pickerCollapsed, firstList, choose]);

  useEffect(() => {
    setSelectedEv("");
    setPreviewMs(null);
  }, [id, at]);

  function jumpToSource(evId: string) {
    setSelectedEv(evId);
    const el = document.getElementById("source-" + evId);
    el?.focus({ preventScroll: true });
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  const pdfHref = id ? dossierPdfUrl(id, at) : null;
  const state = data?.state;
  const profile = data?.profile;

  return (
    <div
      className={"autopsy-shell " + (pickerCollapsed ? "picker-collapsed" : "")}
    >
      <DealPicker
        batch={batch}
        cut={cut}
        id={id}
        choose={(nextId) => {
          choose(nextId);
          if (typeof window !== "undefined" && window.innerWidth < 860) {
            setPickerCollapsed(true);
          }
        }}
        load={load}
        collapsed={pickerCollapsed}
        onToggleCollapse={() => setPickerCollapsed(true)}
      />

      <main className="autopsy-main" id="review">
        {!id ? (
          <div className="card">
            <h2>Select an opportunity to investigate</h2>
            <p className="muted" style={{ marginTop: 6 }}>
              {__DEMO__
                ? "Choose any record from the pipeline list to rewind its history."
                : "Load the fictional demo or import CRM CSVs to investigate event timelines."}
            </p>
            {!__DEMO__ && (
              <button
                type="button"
                className="primary"
                onClick={load}
                style={{ marginTop: 12 }}
              >
                <Database /> Load demo
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Investigation Opportunity Header */}
            <header
              className="card"
              style={{ display: "flex", flexDirection: "column", gap: 14 }}
            >
              <div className="row-between">
                <div className="row-inline">
                  {pickerCollapsed && (
                    <button
                      type="button"
                      onClick={() => setPickerCollapsed(false)}
                      title="Show opportunity picker"
                    >
                      <PanelLeftOpen /> Deals
                    </button>
                  )}
                  <span className="mono pill">{id}</span>
                  {data?.is_demo && (
                    <span className="pill">
                      {generated ? "Generated · Fictional" : "Fictional demo"}
                    </span>
                  )}
                  <span className={"pill " + (cut ? "warning" : "positive")}>
                    {cut
                      ? `Historical cutoff · ${stamp(at)}`
                      : `Retrospective · ${stamp(at)}`}
                  </span>
                  {updatingSnapshot && (
                    <span className="pill" role="status">
                      Updating snapshot…
                    </span>
                  )}
                </div>

                {data && (
                  <div className="row-inline">
                    {pdfHref && (
                      <a className="primary" href={pdfHref} download>
                        <FileText />{" "}
                        {__DEMO__ && id === "D101"
                          ? "10 Jan 2026 PDF"
                          : __DEMO__ && id === "IN00003"
                            ? "1 Dec 2026 PDF"
                            : "PDF dossier"}
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => exportDealJson(id, data)}
                    >
                      <Download /> Export JSON
                    </button>
                  </div>
                )}
              </div>

              <div className="row-between">
                <div>
                  <h1>
                    {data
                      ? title(state?.name ?? null, data.is_demo) ||
                        "Name unavailable"
                      : "Loading opportunity…"}
                  </h1>
                  {profile && (
                    <div className="row-inline muted" style={{ marginTop: 6 }}>
                      {profile.rep && (
                        <span className="row-inline" style={{ gap: 4 }}>
                          <User style={{ width: 13, height: 13 }} />
                          Owner: <strong>{profile.rep}</strong> (
                          {profile.team || profile.region})
                        </span>
                      )}
                      {profile.industry && (
                        <span className="row-inline" style={{ gap: 4 }}>
                          <Building2 style={{ width: 13, height: 13 }} />
                          {profile.industry} · {profile.product} ·{" "}
                          {profile.channel}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* 4-column Observable Snapshot Summary */}
              {data && (
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
                    gap: 10,
                    paddingTop: 12,
                    borderTop: "1px solid var(--line)",
                  }}
                >
                  <div>
                    <div className="muted">Known Amount</div>
                    <div
                      className="tnum"
                      style={{ fontSize: 17, fontWeight: 680, marginTop: 2 }}
                    >
                      {money(data.state.amount_inr)}
                    </div>
                    {data.supporting_event_ids.amount_inr && (
                      <button
                        type="button"
                        className="chip-btn"
                        style={{ marginTop: 4 }}
                        onClick={() =>
                          jumpToSource(data.supporting_event_ids.amount_inr)
                        }
                      >
                        Source {data.supporting_event_ids.amount_inr}
                      </button>
                    )}
                  </div>

                  <div>
                    <div className="muted">Historical Stage</div>
                    <div
                      style={{ fontSize: 17, fontWeight: 680, marginTop: 2 }}
                    >
                      {data.state.stage || "Unavailable"}
                    </div>
                    {data.supporting_event_ids.stage && (
                      <button
                        type="button"
                        className="chip-btn"
                        style={{ marginTop: 4 }}
                        onClick={() =>
                          jumpToSource(data.supporting_event_ids.stage)
                        }
                      >
                        Source {data.supporting_event_ids.stage}
                      </button>
                    )}
                  </div>

                  <div>
                    <div className="muted">Outcome Eligibility</div>
                    <div style={{ marginTop: 4 }}>
                      <span
                        className={"pill " + (data.state.outcome || "")}
                        style={{ fontSize: 13, textTransform: "capitalize" }}
                      >
                        {data.state.outcome || "Unavailable (Open)"}
                      </span>
                    </div>
                    {data.supporting_event_ids.outcome && (
                      <button
                        type="button"
                        className="chip-btn"
                        style={{ marginTop: 4 }}
                        onClick={() =>
                          jumpToSource(data.supporting_event_ids.outcome)
                        }
                      >
                        Source {data.supporting_event_ids.outcome}
                      </button>
                    )}
                  </div>

                  <div>
                    <div className="muted">Visible Evidence</div>
                    <div
                      className="tnum"
                      style={{ fontSize: 17, fontWeight: 680, marginTop: 2 }}
                    >
                      {data.events.length} record
                      {data.events.length === 1 ? "" : "s"}
                    </div>
                    <div
                      className="muted"
                      style={{ fontSize: 11.5, marginTop: 4 }}
                    >
                      {
                        data.events.filter(
                          (e) =>
                            Date.parse(e.recorded_at) -
                              Date.parse(e.occurred_at) >=
                            86400000,
                        ).length
                      }{" "}
                      late-recorded
                    </div>
                  </div>
                </div>
              )}
            </header>

            {!data ? (
              <div className="card">{status}</div>
            ) : (
              <>
                {/* Signature Interactive Timeline */}
                <TimelineStudio
                  id={id}
                  data={data}
                  at={at}
                  cut={cut}
                  selectedId={selectedEv}
                  onSelect={setSelectedEv}
                  onApplyCutoff={change}
                  previewMs={previewMs}
                  onPreviewChange={setPreviewMs}
                />

                {/* Flexible Comparison & Analyst Strip + Drawers */}
                <Analysis own={data} id={id} at={at} jump={jumpToSource} />

                {/* Chronological Evidence Feed + Evidence Inspector */}
                <EvidenceWorkspace
                  id={id}
                  data={data}
                  selectedId={selectedEv}
                  onSelect={setSelectedEv}
                  previewMs={previewMs}
                  jumpToSource={jumpToSource}
                />
              </>
            )}
          </>
        )}
      </main>
    </div>
  );
}
