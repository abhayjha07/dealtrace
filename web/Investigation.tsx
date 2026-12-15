import { useState, useEffect, useMemo } from "react";
import {
  type Timeline,
  type Context,
  type EventRow,
  useData,
  stamp,
  money,
} from "./api";
import { formatLag, shortDateUTC } from "./format";
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  ZoomIn,
  ZoomOut,
  Maximize,
  Download,
  FileText,
  Clock,
  Check,
  RotateCcw,
  MessageSquare,
  GitBranch,
  Flag,
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
} from "lucide-react";

export function download(name: string, text: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([text], { type: "text/plain;charset=utf-8" }),
  );
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

type Prediction = {
  unavailable?: string;
  at: string;
  probability: number;
  baseline: number;
  model: string;
  version: string;
  factors: {
    key: string;
    value: string;
    source: string;
    log_odds: number;
    delta: number;
  }[];
};

export function Waterfall({ id, at, jump }: Context) {
  const { data: d, status } = useData<Prediction>(
    "/opportunities/" + id + "/prediction?as_of=" + encodeURIComponent(at),
  );
  let value = d?.baseline ?? 0;
  return (
    <section className="card">
      <div className="card-header">
        <div>
          <h2>
            Day 14 · Calibrated Model Replay{" "}
            <Explain topic="Feature contribution" />
          </h2>
          <p className="muted">
            Sequential log-odds feature contributions on eligible 2026 synthetic
            records
          </p>
        </div>
        {d && !d.unavailable && (
          <span className="pill accent tnum">
            {(100 * d.probability).toFixed(1)}% win estimate
          </span>
        )}
      </div>
      {!d ? (
        status
      ) : d.unavailable ? (
        <p className="muted">{d.unavailable}</p>
      ) : (
        <>
          <div className="row-between" style={{ marginBottom: 10 }}>
            <span className="muted tnum">
              Day-14 snapshot: {stamp(d.at)} · {d.model} ({d.version})
            </span>
            <span className="muted tnum">
              Modal baseline: {(100 * d.baseline).toFixed(1)}%
            </span>
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            {d.factors.map((f) => {
              const from = value;
              value += f.delta;
              const left = Math.min(from, value) * 100;
              const width = Math.max(0.8, Math.abs(f.delta) * 100);
              return (
                <button
                  key={f.key}
                  className="factor-row"
                  onClick={() => jump(f.source)}
                  title={`Click to inspect ${f.source} · Δ log odds ${f.log_odds.toFixed(3)}`}
                >
                  <span>
                    <strong>{f.key}</strong>{" "}
                    <span className="muted">· {f.value}</span>
                  </span>
                  <span className="factor-track">
                    <i
                      className="factor-bar"
                      style={{
                        left: `${left}%`,
                        width: `${width}%`,
                        background:
                          f.delta < 0 ? "var(--negative)" : "var(--positive)",
                      }}
                    />
                  </span>
                  <span
                    className="tnum"
                    style={{
                      textAlign: "right",
                      fontWeight: 600,
                      color:
                        f.delta < 0 ? "var(--negative)" : "var(--positive)",
                    }}
                  >
                    {f.delta >= 0 ? "+" : ""}
                    {(f.delta * 100).toFixed(1)} pp
                  </span>
                </button>
              );
            })}
          </div>
          <p className="muted" style={{ marginTop: 10 }}>
            Weak discrimination (ROC-AUC 0.591). Associations do not establish
            cause. Click any row to jump to its supporting event.
          </p>
        </>
      )}
    </section>
  );
}

import { Explain } from "./Help";
export function TimelineStudio({
  id,
  data,
  at,
  cut,
  selectedId,
  onSelect,
  onApplyCutoff,
  previewMs,
  onPreviewChange,
}: {
  id: string;
  data: Timeline;
  at: string;
  cut: string;
  selectedId: string;
  onSelect: (evId: string) => void;
  onApplyCutoff: (iso: string) => void;
  previewMs: number | null;
  onPreviewChange: (ms: number | null) => void;
}) {
  const sorted = useMemo(
    () =>
      [...data.events].sort(
        (a, b) =>
          Date.parse(a.recorded_at) - Date.parse(b.recorded_at) ||
          Date.parse(a.occurred_at) - Date.parse(b.occurred_at) ||
          a.id.localeCompare(b.id),
      ),
    [data.events],
  );

  const minTime = useMemo(() => {
    if (!sorted.length) return Date.parse(at);
    return Math.min(
      ...sorted.flatMap((e) => [
        Date.parse(e.occurred_at),
        Date.parse(e.recorded_at),
      ]),
    );
  }, [sorted, at]);

  const maxTime = useMemo(() => {
    if (!sorted.length) return Date.parse(at);
    return Math.max(
      ...sorted.map((e) => Date.parse(e.recorded_at)),
      minTime + 60000,
    );
  }, [sorted, at, minTime]);

  const [zoom, setZoom] = useState(1);
  const [panRatio, setPanRatio] = useState(0); // 0 to 1
  const [playing, setPlaying] = useState(false);
  const [speedMs, setSpeedMs] = useState(950);
  const [hoverEv, setHoverEv] = useState<EventRow | null>(null);
  useEffect(() => {
    setPlaying(false);
    setZoom(1);
    setPanRatio(0);
  }, [at, id]);

  const activeMs = previewMs ?? maxTime;

  // Playback stepping through recorded timestamps
  useEffect(() => {
    if (!playing || !sorted.length) return;
    const next = sorted.find((e) => Date.parse(e.recorded_at) > activeMs);
    if (!next) {
      setPlaying(false);
      return;
    }
    const timer = setTimeout(() => {
      onPreviewChange(Date.parse(next.recorded_at));
      onSelect(next.id);
    }, speedMs);
    return () => clearTimeout(timer);
  }, [playing, activeMs, sorted, speedMs, onPreviewChange, onSelect]);

  const totalSpan = Math.max(60000, maxTime - minTime);
  const padSpan = totalSpan * 0.04;
  const fullStart = minTime - padSpan;
  const fullEnd = maxTime + padSpan;
  const fullRange = fullEnd - fullStart;
  const viewRange = fullRange / zoom;
  const maxOffset = Math.max(0, fullRange - viewRange);
  const viewStart = fullStart + panRatio * maxOffset;
  const viewEnd = viewStart + viewRange;

  const pct = (ms: number) =>
    Math.max(4, Math.min(96, 4 + ((ms - viewStart) / viewRange) * 92));

  function stepEvent(dir: -1 | 1) {
    if (!sorted.length) return;
    setPlaying(false);
    const idx = sorted.findIndex((e) => e.id === selectedId);
    const nextIdx =
      idx === -1
        ? dir === 1
          ? 0
          : sorted.length - 1
        : Math.max(0, Math.min(sorted.length - 1, idx + dir));
    const ev = sorted[nextIdx];
    onSelect(ev.id);
    onPreviewChange(Date.parse(ev.recorded_at));
  }

  const previewVisible = useMemo(
    () =>
      previewMs == null
        ? sorted
        : sorted.filter((e) => Date.parse(e.recorded_at) <= previewMs),
    [sorted, previewMs],
  );

  const previewState = useMemo(() => {
    const s = {
      name: null as string | null,
      amount_inr: null as string | null,
      stage: null as string | null,
      outcome: null as string | null,
    };
    const chron = [...previewVisible].sort(
      (a, b) =>
        Date.parse(a.occurred_at) - Date.parse(b.occurred_at) ||
        Date.parse(a.recorded_at) - Date.parse(b.recorded_at) ||
        a.id.localeCompare(b.id),
    );
    for (const e of chron) {
      if (e.name !== null) s.name = e.name;
      if (e.amount_inr !== null) s.amount_inr = e.amount_inr;
      if (e.stage !== null) s.stage = e.stage;
      if (e.kind === "won" || e.kind === "lost") s.outcome = e.kind;
    }
    return s;
  }, [previewVisible]);

  const isPreviewing = previewMs !== null;

  return (
    <section
      className="timeline-studio"
      aria-label="Interactive dual-clock timeline"
      onKeyDown={(e) => {
        if ((e.target as HTMLElement).tagName === "INPUT") return;
        if (e.key === "ArrowLeft") {
          e.preventDefault();
          stepEvent(-1);
        } else if (e.key === "ArrowRight") {
          e.preventDefault();
          stepEvent(1);
        } else if (e.key === " ") {
          e.preventDefault();
          if (!playing && activeMs >= maxTime && sorted.length) {
            onPreviewChange(Date.parse(sorted[0].recorded_at));
          }
          setPlaying((p) => !p);
        } else if (e.key === "Enter" && isPreviewing) {
          e.preventDefault();
          onApplyCutoff(new Date(previewMs!).toISOString());
        } else if (e.key === "0") {
          setZoom(1);
          setPanRatio(0);
        }
      }}
    >
      {/* Unified Historical Control Bar */}
      <div className="row-between">
        <div>
          <h2>
            <Clock /> Dual-Clock Investigation Timeline{" "}
            <Explain topic="Historical cutoff" value={stamp(at)} />
          </h2>
          <p className="muted">
            Hollow ring = event occurred{" "}
            <Explain topic="Event occurrence time" /> · Solid node = CRM entry
            recorded <Explain topic="Recording time" /> · Amber bar = late entry
            lag
          </p>
        </div>
        <div className="row-inline">
          <Rewind
            key={at}
            at={at}
            onApplyCutoff={(v) => {
              onPreviewChange(null);
              onApplyCutoff(v);
            }}
          />
          {cut && (
            <button
              type="button"
              onClick={() => {
                onPreviewChange(null);
                onApplyCutoff("");
              }}
            >
              <RotateCcw /> Return to latest
            </button>
          )}
        </div>
      </div>

      {/* D101 signature case-study checkpoints */}
      {data.is_demo && id === "D101" && (
        <div className="row-inline" style={{ paddingTop: 2 }}>
          <span className="muted" style={{ fontWeight: 600 }}>
            D101 Checkpoints:
          </span>
          {[
            ["10 Jan 2026", "2026-01-10T00:00:00Z", "E01–E02"],
            ["19 Jan · 08:59", "2026-01-19T08:59:59Z", "E01–E03"],
            ["19 Jan · 09:00", "2026-01-19T09:00:00Z", "E01–E04"],
          ].map(([label, iso, hint]) => {
            const active = at.startsWith(iso.slice(0, 19));
            return (
              <button
                key={iso}
                type="button"
                className="chip-btn"
                aria-pressed={active}
                title={`Rewind to ${iso} (${hint})`}
                onClick={() => {
                  onPreviewChange(null);
                  onApplyCutoff(iso);
                }}
              >
                {label}
              </button>
            );
          })}
        </div>
      )}

      {sorted.length > 0 && (
        <>
          {/* Playback, Stepping & Zoom Controls */}
          <div className="row-between">
            <div className="row-inline">
              <button
                type="button"
                aria-label="Previous event"
                title="Previous event (←)"
                onClick={() => stepEvent(-1)}
              >
                <SkipBack />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!playing && activeMs >= maxTime) {
                    onPreviewChange(Date.parse(sorted[0].recorded_at));
                    onSelect(sorted[0].id);
                  }
                  setPlaying(!playing);
                }}
              >
                {playing ? <Pause /> : <Play />}
                {playing ? "Pause" : "Play history"}
              </button>
              <button
                type="button"
                aria-label="Next event"
                title="Next event (→)"
                onClick={() => stepEvent(1)}
              >
                <SkipForward />
              </button>
              <select
                aria-label="Playback speed"
                className="select-compact"
                value={speedMs}
                onChange={(e) => setSpeedMs(Number(e.target.value))}
              >
                <option value={1400}>0.5× speed</option>
                <option value={950}>1× speed</option>
                <option value={450}>2× speed</option>
              </select>
            </div>

            <div className="row-inline">
              <button
                type="button"
                aria-label="Zoom out"
                disabled={zoom <= 1}
                onClick={() => {
                  const nz = Math.max(1, zoom / 2);
                  setZoom(nz);
                  if (nz === 1) setPanRatio(0);
                }}
              >
                <ZoomOut />
              </button>
              <span className="muted tnum">{zoom}×</span>
              <button
                type="button"
                aria-label="Zoom in"
                disabled={zoom >= 8}
                onClick={() => setZoom(Math.min(8, zoom * 2))}
              >
                <ZoomIn />
              </button>
              {zoom > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    setZoom(1);
                    setPanRatio(0);
                  }}
                >
                  <Maximize /> Fit to history
                </button>
              )}
            </div>
          </div>

          {/* Responsive Adaptive SVG/HTML Timeline (Zero Horizontal Scrollbar) */}
          <div className="timeline-canvas-wrap">
            <div style={{ position: "relative", height: 96, width: "100%" }}>
              {/* Axis baseline */}
              <div
                style={{
                  position: "absolute",
                  left: 0,
                  right: 0,
                  top: 44,
                  height: 2,
                  background: "var(--line-strong)",
                }}
              />
              {/* Playhead vertical cursor */}
              <div
                style={{
                  position: "absolute",
                  left: `${pct(activeMs)}%`,
                  top: 6,
                  bottom: 22,
                  width: 2,
                  background: isPreviewing ? "var(--warning)" : "var(--accent)",
                  pointerEvents: "none",
                  transition: "left 80ms linear",
                }}
              />

              {sorted.map((ev, idx) => {
                const occMs = Date.parse(ev.occurred_at);
                const recMs = Date.parse(ev.recorded_at);
                const leftOcc = pct(occMs);
                const leftRec = pct(recMs);
                const lag = formatLag(ev.occurred_at, ev.recorded_at);
                const rowY = 18 + (idx % 3) * 18;
                const included = recMs <= activeMs;
                const isSelected = ev.id === selectedId;
                const color =
                  ev.kind === "won"
                    ? "var(--positive)"
                    : ev.kind === "lost"
                      ? "var(--negative)"
                      : ev.kind === "stage"
                        ? "var(--accent)"
                        : "var(--ink-secondary)";

                return (
                  <div key={ev.id} style={{ opacity: included ? 1 : 0.35 }}>
                    {/* Lag span bar between occurred_at and recorded_at */}
                    {leftRec > leftOcc + 0.4 && (
                      <div
                        style={{
                          position: "absolute",
                          top: rowY - 1,
                          left: `${leftOcc}%`,
                          width: `${Math.max(0.5, leftRec - leftOcc)}%`,
                          height: 3,
                          borderRadius: 2,
                          background: lag.delayed
                            ? "var(--warning)"
                            : "var(--line-strong)",
                        }}
                      />
                    )}
                    {/* Occurrence hollow marker */}
                    {leftRec > leftOcc + 0.8 && (
                      <div
                        title={`${ev.id} occurred ${stamp(ev.occurred_at)}`}
                        style={{
                          position: "absolute",
                          top: rowY - 4,
                          left: `${leftOcc}%`,
                          width: 9,
                          height: 9,
                          borderRadius: "50%",
                          transform: "translateX(-50%)",
                          background: "var(--surface)",
                          border: `2px solid ${lag.delayed ? "var(--warning)" : color}`,
                        }}
                      />
                    )}
                    {/* Clickable Recorded marker */}
                    <button
                      type="button"
                      aria-label={`${ev.id} recorded ${stamp(ev.recorded_at)}`}
                      onMouseEnter={() => setHoverEv(ev)}
                      onMouseLeave={() => setHoverEv(null)}
                      onFocus={() => setHoverEv(ev)}
                      onBlur={() => setHoverEv(null)}
                      onClick={() => {
                        setPlaying(false);
                        onSelect(ev.id);
                        onPreviewChange(recMs);
                      }}
                      style={{
                        position: "absolute",
                        top: rowY - 9,
                        left: `${leftRec}%`,
                        transform: "translateX(-50%)",
                        width: isSelected ? 22 : 16,
                        height: isSelected ? 22 : 16,
                        minHeight: 0,
                        padding: 0,
                        borderRadius: "50%",
                        background: color,
                        border: isSelected
                          ? "2.5px solid var(--ink)"
                          : "2px solid var(--surface)",
                        boxShadow: "var(--shadow-sm)",
                        zIndex: isSelected ? 4 : 2,
                      }}
                    >
                      <span
                        style={{
                          position: "absolute",
                          top: "100%",
                          marginTop: 2,
                          fontSize: 10.5,
                          fontWeight: 620,
                          color: "var(--ink)",
                          whiteSpace: "nowrap",
                          pointerEvents: "none",
                        }}
                      >
                        {sorted.length <= 12 || isSelected ? ev.id : ""}
                      </span>
                    </button>
                  </div>
                );
              })}

              {/* Edge Date Labels */}
              <div
                className="row-between muted tnum"
                style={{
                  position: "absolute",
                  bottom: 0,
                  left: 0,
                  right: 0,
                  fontSize: 11,
                }}
              >
                <span>{shortDateUTC(new Date(viewStart).toISOString())}</span>
                {hoverEv && (
                  <span style={{ color: "var(--ink)", fontWeight: 560 }}>
                    {hoverEv.id} · {hoverEv.detail} · Recorded{" "}
                    {stamp(hoverEv.recorded_at)}
                  </span>
                )}
                <span>{shortDateUTC(new Date(viewEnd).toISOString())}</span>
              </div>
            </div>

            {/* Draggable Playhead Scrubber */}
            <input
              aria-label="Historical playhead"
              className="timeline-playhead-input"
              type="range"
              min={Math.floor(viewStart)}
              max={Math.ceil(viewEnd)}
              step={1000}
              value={Math.max(viewStart, Math.min(viewEnd, activeMs))}
              onChange={(e) => {
                setPlaying(false);
                onPreviewChange(Number(e.target.value));
              }}
            />

            {zoom > 1 && (
              <div className="row-inline" style={{ marginTop: 6 }}>
                <span className="muted">Pan window</span>
                <input
                  aria-label="Pan zoomed timeline"
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={panRatio}
                  onChange={(e) => setPanRatio(Number(e.target.value))}
                  style={{ flex: 1, padding: 0, border: "none" }}
                />
              </div>
            )}
          </div>

          {/* Clear Preview vs Applied Banner */}
          <div className={isPreviewing ? "info-banner" : "row-between"}>
            {isPreviewing ? (
              <>
                <div className="row-inline">
                  <span className="pill warning">Preview mode</span>
                  <span className="tnum">
                    <strong>{stamp(new Date(previewMs!).toISOString())}</strong>{" "}
                    · {previewVisible.length} of {sorted.length} records ·
                    Stage:{" "}
                    <strong>{previewState.stage || "Unavailable"}</strong> ·
                    Outcome:{" "}
                    <strong>{previewState.outcome || "Unavailable"}</strong>
                  </span>
                </div>
                <div className="row-inline">
                  <button
                    type="button"
                    className="primary"
                    onClick={() => {
                      const iso = new Date(previewMs!).toISOString();
                      onPreviewChange(null);
                      onApplyCutoff(iso);
                    }}
                  >
                    <Check /> Apply cutoff
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPlaying(false);
                      onPreviewChange(null);
                    }}
                  >
                    Discard preview
                  </button>
                </div>
              </>
            ) : (
              <span className="muted tnum">
                Applied cutoff: <strong>{stamp(at)}</strong> · Showing{" "}
                {sorted.length} visible record{sorted.length === 1 ? "" : "s"}{" "}
                (Use ← → keys to step or Space to play)
              </span>
            )}
          </div>
        </>
      )}
    </section>
  );
}

export function EvidenceWorkspace({
  id,
  data,
  selectedId,
  onSelect,
  previewMs,
  jumpToSource,
}: {
  id: string;
  data: Timeline;
  selectedId: string;
  onSelect: (evId: string) => void;
  previewMs: number | null;
  jumpToSource: (evId: string) => void;
}) {
  const chron = useMemo(
    () =>
      [...data.events].sort(
        (a, b) =>
          Date.parse(a.occurred_at) - Date.parse(b.occurred_at) ||
          Date.parse(a.recorded_at) - Date.parse(b.recorded_at) ||
          a.id.localeCompare(b.id),
      ),
    [data.events],
  );

  const activeEv =
    chron.find((e) => e.id === selectedId) ?? chron.at(-1) ?? null;
  const activeIdx = activeEv
    ? chron.findIndex((e) => e.id === activeEv.id)
    : -1;

  // Compute which fields each event supports in the applied snapshot
  const supportedFieldsByEvent = useMemo(() => {
    const map: Record<string, string[]> = {};
    for (const [field, evId] of Object.entries(data.supporting_event_ids)) {
      if (!map[evId]) map[evId] = [];
      map[evId].push(field.replace("amount_inr", "amount"));
    }
    return map;
  }, [data.supporting_event_ids]);

  if (!chron.length) {
    return (
      <div className="card">
        <h2>No recorded evidence at this cutoff</h2>
        <p className="muted" style={{ marginTop: 6 }}>
          Opportunity <strong>{id}</strong> has no events both occurred and
          recorded on or before {data.as_of ? stamp(data.as_of) : "this cutoff"}
          . All snapshot fields remain unavailable.
        </p>
      </div>
    );
  }

  return (
    <div className="evidence-layout">
      {/* Chronological Evidence Feed */}
      <div className="card">
        <div className="card-header">
          <div>
            <h2>Chronological Evidence Feed</h2>
            <p className="muted">
              Ordered by occurrence, recording time, and event ID
            </p>
          </div>
          <span className="pill tnum">{chron.length} records</span>
        </div>
        <div className="evidence-feed">
          {chron.map((e, i) => {
            const lag = formatLag(e.occurred_at, e.recorded_at);
            const excludedByPreview =
              previewMs !== null && Date.parse(e.recorded_at) > previewMs;
            const prev = i > 0 ? chron[i - 1] : null;
            const iconClass =
              e.kind === "won"
                ? "won"
                : e.kind === "lost"
                  ? "lost"
                  : e.kind === "stage"
                    ? "stage"
                    : "";
            return (
              <button
                key={e.id}
                type="button"
                id={"source-" + e.id}
                className={
                  "event-card " +
                  (activeEv?.id === e.id ? "active " : "") +
                  (excludedByPreview ? "preview-excluded" : "")
                }
                onClick={() => onSelect(e.id)}
              >
                <span className={"event-icon " + iconClass}>
                  {e.kind === "activity" ? (
                    <MessageSquare />
                  ) : e.kind === "stage" ? (
                    <GitBranch />
                  ) : (
                    <Flag />
                  )}
                </span>
                <div
                  style={{ display: "flex", flexDirection: "column", gap: 4 }}
                >
                  <div className="row-between">
                    <div className="row-inline">
                      <span className="mono" style={{ fontWeight: 650 }}>
                        {e.id}
                      </span>
                      <span
                        className={
                          "pill " +
                          (e.kind === "won"
                            ? "won"
                            : e.kind === "lost"
                              ? "lost"
                              : "")
                        }
                      >
                        {e.kind}
                      </span>
                      {lag.delayed && (
                        <span className="pill delayed">
                          <AlertTriangle style={{ width: 12, height: 12 }} />
                          {lag.label}
                        </span>
                      )}
                      {supportedFieldsByEvent[e.id]?.map((f) => (
                        <span key={f} className="pill accent">
                          Current {f}
                        </span>
                      ))}
                    </div>
                    <span className="muted tnum" style={{ fontSize: 11.5 }}>
                      Occurred {stamp(e.occurred_at)}
                    </span>
                  </div>
                  <div
                    style={{
                      fontWeight: 560,
                      fontSize: 13.5,
                      color: "var(--ink)",
                    }}
                  >
                    {e.detail}
                  </div>
                  <div
                    className="row-inline muted tnum"
                    style={{ fontSize: 11.5 }}
                  >
                    <span>Recorded {stamp(e.recorded_at)}</span>
                    {e.stage && (
                      <span>
                        · Stage:{" "}
                        {prev?.stage && prev.stage !== e.stage
                          ? `${prev.stage} → `
                          : ""}
                        <strong>{e.stage}</strong>
                      </span>
                    )}
                    {e.amount_inr !== null && (
                      <span>· Amount: {money(e.amount_inr)}</span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Dedicated Evidence Inspector Panel */}
      {activeEv && (
        <aside className="inspector-panel" aria-label="Evidence inspector">
          <div className="row-between">
            <div>
              <span className="muted">Selected Evidence Record</span>
              <h2 style={{ marginTop: 2 }}>
                <span className="mono">{activeEv.id}</span> · {activeEv.kind}
              </h2>
            </div>
            <div className="row-inline">
              <button
                type="button"
                aria-label="Inspect previous evidence"
                disabled={activeIdx <= 0}
                onClick={() => onSelect(chron[activeIdx - 1].id)}
              >
                <ChevronLeft />
              </button>
              <button
                type="button"
                aria-label="Inspect next evidence"
                disabled={activeIdx >= chron.length - 1}
                onClick={() => onSelect(chron[activeIdx + 1].id)}
              >
                <ChevronRight />
              </button>
            </div>
          </div>

          <div
            style={{
              padding: "12px 14px",
              borderRadius: "var(--r-md)",
              background: "var(--surface-subtle)",
              border: "1px solid var(--line)",
            }}
          >
            <div className="muted" style={{ marginBottom: 4 }}>
              Documented CRM Entry
            </div>
            <div style={{ fontWeight: 580, fontSize: 14 }}>
              {activeEv.detail}
            </div>
          </div>

          <dl
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "10px 12px",
              margin: 0,
              fontSize: 12.5,
            }}
          >
            <div>
              <dt className="muted">Event Occurred (UTC)</dt>
              <dd
                className="tnum"
                style={{ margin: "2px 0 0", fontWeight: 580 }}
              >
                {stamp(activeEv.occurred_at)}
              </dd>
            </div>
            <div>
              <dt className="muted">Entry Recorded (UTC)</dt>
              <dd
                className="tnum"
                style={{ margin: "2px 0 0", fontWeight: 580 }}
              >
                {stamp(activeEv.recorded_at)}
              </dd>
            </div>
            <div>
              <dt className="muted">Recording Lag</dt>
              <dd style={{ margin: "2px 0 0" }}>
                {(() => {
                  const l = formatLag(
                    activeEv.occurred_at,
                    activeEv.recorded_at,
                  );
                  return (
                    <span className={"pill " + (l.delayed ? "delayed" : "")}>
                      {l.label}
                    </span>
                  );
                })()}
              </dd>
            </div>
            <div>
              <dt className="muted">Snapshot Citations</dt>
              <dd style={{ margin: "2px 0 0" }}>
                {supportedFieldsByEvent[activeEv.id]?.length ? (
                  supportedFieldsByEvent[activeEv.id].join(", ")
                ) : (
                  <span className="muted">Context / historical step</span>
                )}
              </dd>
            </div>
          </dl>

          <div style={{ borderTop: "1px solid var(--line)", paddingTop: 10 }}>
            <div className="muted" style={{ marginBottom: 6 }}>
              Observable Changes in This Entry
            </div>
            <div className="row-inline">
              {activeEv.name && (
                <span className="pill">Name: {activeEv.name}</span>
              )}
              {activeEv.stage && (
                <span className="pill accent">Stage: {activeEv.stage}</span>
              )}
              {activeEv.amount_inr !== null && (
                <span className="pill">
                  Amount: {money(activeEv.amount_inr)}
                </span>
              )}
              {(activeEv.kind === "won" || activeEv.kind === "lost") && (
                <span className={"pill " + activeEv.kind}>
                  Outcome resolved: {activeEv.kind}
                </span>
              )}
              {!activeEv.name &&
                !activeEv.stage &&
                activeEv.amount_inr === null &&
                activeEv.kind === "activity" && (
                  <span className="muted">
                    Activity note only (state fields unchanged)
                  </span>
                )}
            </div>
          </div>

          <div style={{ borderTop: "1px solid var(--line)", paddingTop: 10 }}>
            <div className="muted" style={{ marginBottom: 6 }}>
              Supporting Field Sources at Applied Cutoff
            </div>
            <div className="row-inline">
              {Object.entries(data.supporting_event_ids).map(
                ([field, evId]) => (
                  <button
                    key={field}
                    type="button"
                    className="chip-btn"
                    aria-pressed={evId === activeEv.id}
                    onClick={() => jumpToSource(evId)}
                  >
                    {field.replace("amount_inr", "amount")} [{evId}]
                  </button>
                ),
              )}
            </div>
          </div>
        </aside>
      )}
    </div>
  );
}

export function Peer({
  id,
  at,
  own,
}: {
  id: string;
  at: string;
  own: Timeline;
}) {
  const { data, status } = useData<Timeline>(
    "/opportunities/" + id + "/timeline?as_of=" + encodeURIComponent(at),
  );
  if (!data) return status;
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
        gap: 14,
        marginTop: 12,
      }}
    >
      {[own, data].map((d, i) => {
        const first = d.events[0];
        const last = d.events.at(-1);
        const daysObserved =
          first && last
            ? Math.floor(
                (Date.parse(last.occurred_at) - Date.parse(first.occurred_at)) /
                  86400000,
              )
            : 0;
        return (
          <div
            key={i}
            className="card"
            style={{ padding: 14, background: "var(--surface-subtle)" }}
          >
            <div className="row-between" style={{ marginBottom: 6 }}>
              <strong>{d.state.name ?? "Unknown"}</strong>
              <span className={"pill " + (d.state.outcome || "")}>
                {d.state.outcome || d.state.stage || "Open"}
              </span>
            </div>
            <div className="muted tnum" style={{ marginBottom: 10 }}>
              {money(d.state.amount_inr)} ·{" "}
              {d.events.filter((e) => e.kind === "activity").length} activities
              · {daysObserved}d span
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {d.events.map((e) => (
                <div
                  key={e.id}
                  style={{
                    padding: "8px 10px",
                    borderRadius: "var(--r-sm)",
                    background: "var(--surface)",
                    border: "1px solid var(--line)",
                    fontSize: 12,
                  }}
                >
                  <div className="row-between">
                    <span className="mono">
                      {e.id} · {e.stage || e.kind}
                    </span>
                    <span className="muted tnum">
                      {stamp(e.occurred_at).slice(0, 10)}
                    </span>
                  </div>
                  <div style={{ marginTop: 3 }}>{e.detail}</div>
                  <div
                    className="muted tnum"
                    style={{ fontSize: 11, marginTop: 2 }}
                  >
                    Recorded {stamp(e.recorded_at)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function dossierPdfUrl(id: string, at: string): string | null {
  if (__DEMO__) {
    if (id === "D101" && Date.parse(at) >= Date.parse("2026-01-10"))
      return "./D101.pdf";
    if (id === "IN00003" && Date.parse(at) >= Date.parse("2026-12-01"))
      return "./IN00003.pdf";
    return null;
  }
  return (
    "/api/opportunities/" + id + "/dossier.pdf?as_of=" + encodeURIComponent(at)
  );
}

export function exportDealJson(id: string, data: Timeline) {
  download(id + ".json", JSON.stringify(data, null, 2));
}

export function getD101QuickCheckpoints() {
  return [
    { label: "10 Jan 2026", iso: "2026-01-10T00:00:00Z" },
    { label: "19 Jan 08:59", iso: "2026-01-19T08:59:59Z" },
    { label: "19 Jan 09:00", iso: "2026-01-19T09:00:00Z" },
  ];
}

export { FileText, Download };

export function Rewind({
  at,
  onApplyCutoff,
}: {
  at: string;
  onApplyCutoff: (v: string) => void;
}) {
  const [cutoffInput, setCutoffInput] = useState(() =>
    new Date(at).toISOString().slice(0, 19),
  );

  return (
    <form
      className="row-inline"
      onSubmit={(e) => {
        e.preventDefault();
        if (!cutoffInput) return;
        const iso = new Date(cutoffInput + "Z").toISOString();

        onApplyCutoff(iso);
      }}
    >
      <label className="field-inline">
        <span>Cutoff UTC</span>
        <input
          aria-label="Cutoff UTC"
          type="datetime-local"
          step="1"
          required
          value={cutoffInput}
          onChange={(e) => setCutoffInput(e.target.value)}
        />
      </label>
      <button type="submit" className="primary">
        Rewind
      </button>
    </form>
  );
}
