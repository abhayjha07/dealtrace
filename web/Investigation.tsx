import { useState, useRef, useEffect } from "react";
import { type Timeline, type Context, useData, stamp, money } from "./api";
import { Download, ZoomIn, ZoomOut } from "lucide-react";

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
    <section>
      <h2>Day 14 · Model replay</h2>
      {!d ? (
        status
      ) : d.unavailable ? (
        <p>{d.unavailable}</p>
      ) : (
        <>
          <p>Generated data only • {stamp(d.at)}</p>
          <strong>
            {(100 * d.probability).toFixed(1)}% estimated win probability
          </strong>
          <p>
            {d.model} · {d.version} · Weak discrimination. Associations do not
            establish cause.
          </p>
          <div className="kicker">
            Reference {(100 * d.baseline).toFixed(1)}% · change in points
          </div>
          {d.factors.map((f) => {
            const from = value;
            value += f.delta;
            return (
              <button
                key={f.key}
                className="factor"
                onClick={() => jump(f.source)}
                title={
                  f.source +
                  " · " +
                  f.key +
                  " = " +
                  f.value +
                  " · Δ log odds " +
                  f.log_odds.toFixed(3)
                }
              >
                <span>
                  {f.key} · {f.value}
                </span>
                <span className="track">
                  <i
                    style={{
                      left: Math.min(from, value) * 100 + "%",
                      width: Math.abs(f.delta) * 100 + "%",
                      background: f.delta < 0 ? "#d26b43" : "#178d77",
                    }}
                  />
                </span>
                {(f.delta * 100).toFixed(1)}
              </button>
            );
          })}
          <p>
            Starts at the most frequent training values. Each row replaces one
            feature. Order affects contributions. Click for evidence.
          </p>
        </>
      )}
    </section>
  );
}
export function Inspector({
  data,
  at,
  change,
  id,
  selected,
}: {
  data: Timeline;
  at: string;
  change: (s: string) => void;
  id: string;
  selected: string;
}) {
  const [zoom, set] = useState(1);
  const drawer = useRef<HTMLDialogElement>(null);
  const sorted = [...data.events].sort(
    (a, b) => Date.parse(a.recorded_at) - Date.parse(b.recorded_at),
  );
  const first = Date.parse(sorted[0]?.recorded_at ?? at);
  const last = Date.parse(sorted.at(-1)?.recorded_at ?? at);
  const [draft, move] = useState(last);
  const [playing, play] = useState(false);
  useEffect(() => {
    if (!playing) return;
    const next = sorted.find((e) => Date.parse(e.recorded_at) > draft);
    if (!next) {
      play(false);
      return;
    }
    const id = setTimeout(() => move(Date.parse(next.recorded_at)), 1100);
    return () => clearTimeout(id);
  }, [draft, playing, sorted]);
  const ev = data.events.find((e) => e.id === selected);
  return (
    <div className="inspector">
      {sorted.length > 0 && (
        <>
          <div className="row">
            <span className="kicker">
              Playhead · {stamp(new Date(draft).toISOString())}
            </span>
            <button
              disabled={zoom === 1}
              aria-label="Zoom out"
              onClick={() => set(zoom - 1)}
            >
              <ZoomOut />
            </button>
            <button
              disabled={zoom === 4}
              aria-label="Zoom in"
              onClick={() => set(zoom + 1)}
            >
              <ZoomIn />
            </button>
          </div>
          {first !== last && (
            <div className="tools">
              <button
                onClick={() => {
                  if (!playing && draft === last) move(first);
                  play(!playing);
                }}
              >
                {playing ? "Pause preview" : "Play records"}
              </button>
              <small>
                Preview ·{" "}
                {
                  sorted.filter((e) => Date.parse(e.recorded_at) <= draft)
                    .length
                }{" "}
                of {sorted.length} recorded · Apply to rewind
              </small>
            </div>
          )}
          <div className="scroll">
            <div style={{ width: zoom * 100 + "%" }}>
              <input
                aria-label="Historical playhead"
                type="range"
                min={first}
                max={last}
                step="1"
                value={draft}
                onChange={(e) => {
                  play(false);
                  move(+e.target.value);
                }}
              />
              <div className="marks">
                {sorted.map((e) => (
                  <button
                    aria-label={"Rewind to " + e.id}
                    title={stamp(e.recorded_at) + " · " + e.detail}
                    key={e.id}
                    onClick={() => change(e.recorded_at)}
                    style={{
                      left:
                        (100 * (Date.parse(e.recorded_at) - first)) /
                          Math.max(1, last - first) +
                        "%",
                    }}
                  />
                ))}
              </div>
            </div>
          </div>
          <div className="tools">
            <button
              onClick={() => change(new Date(draft).toISOString())}
              disabled={draft === Date.parse(at)}
            >
              Apply playhead
            </button>
            {__DEMO__ ? (
              id === "D101" && Date.parse(at) >= Date.parse("2026-01-10") ? (
                <a className="pdf" href="./D101.pdf" download>
                  10 Jan 2026 PDF
                </a>
              ) : id === "IN00003" &&
                Date.parse(at) >= Date.parse("2026-12-01") ? (
                <a className="pdf" href="./IN00003.pdf" download>
                  1 Dec 2026 PDF
                </a>
              ) : null
            ) : (
              <a
                className="pdf"
                href={
                  "/api/opportunities/" +
                  id +
                  "/dossier.pdf?as_of=" +
                  encodeURIComponent(at)
                }
                download
              >
                PDF dossier
              </a>
            )}
            <button onClick={() => drawer.current?.showModal()}>
              Evidence drawer
            </button>
            <button
              onClick={() =>
                download(id + ".json", JSON.stringify(data, null, 2))
              }
            >
              <Download /> Report
            </button>
          </div>
        </>
      )}
      <dialog ref={drawer} className="drawer">
        <div className="row">
          <h2>Evidence · {id}</h2>
          <button onClick={() => drawer.current?.close()}>Close</button>
        </div>
        <p>{stamp(at)}</p>
        {(ev ? [ev] : data.events).map((e) => (
          <section key={e.id}>
            <b>
              {e.id} · {e.detail}
            </b>
            <p>
              Occurred {stamp(e.occurred_at)}
              <br />
              Recorded {stamp(e.recorded_at)}
            </p>
            {e.stage} {e.amount_inr && money(e.amount_inr)}
          </section>
        ))}
      </dialog>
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
    <div className="duo">
      {[own, data].map((d, i) => {
        const first = d.events[0],
          last = d.events.at(-1);
        return (
          <div key={i}>
            <b>{d.state.name ?? "Unknown"}</b>
            <p>
              {d.events.filter((e) => e.kind === "activity").length} activities
              ·{" "}
              {first && last
                ? Math.floor(
                    (Date.parse(last.occurred_at) -
                      Date.parse(first.occurred_at)) /
                      86400000,
                  )
                : 0}{" "}
              days observed
            </p>
            {d.events.map((e) => (
              <details key={e.id}>
                <summary>
                  {stamp(e.occurred_at).slice(0, 10)} · {e.stage || e.kind}
                </summary>
                {e.id} · {e.detail}
                <p>Recorded {stamp(e.recorded_at)}</p>
              </details>
            ))}
          </div>
        );
      })}
    </div>
  );
}
