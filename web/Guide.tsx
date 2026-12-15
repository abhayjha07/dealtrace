import { useLayoutEffect, useRef, useState } from "react";
import { Business } from "./Business";
import { INDIA, DEMO } from "./sources";
import { Modal } from "./Help";
import { Assistant } from "./Assistant";
import Planning from "./Planning";
import { PeersPanel } from "./Analysis";
import {
  EvidenceWorkspace,
  TimelineStudio,
  dossierPdfUrl,
} from "./Investigation";
import { useData, stamp, money, type Timeline } from "./api";
import "./guide.css";

const opening = "2026-01-03T09:05:00Z",
  proposal = "2026-01-08T10:05:00Z",
  rewind = "2026-01-10T00:00:00Z",
  late = "2026-01-14T08:00:00Z",
  close = "2026-01-19T09:00:00Z";
const today = "2026-12-15T00:00:00Z";
type Step = {
  page: string;
  target: string;
  title: string;
  copy: string;
  at?: string;
};
const autopsy = "Deal Autopsy";
const intro: Step = {
  page: autopsy,
  at: opening,
  target: ".case-heading",
  title: "The ₹12 lakh deal",
  copy: "Lotus Logistics enters the pipeline with a discovery call. Follow D101 from the first record, one cutoff at a time.",
};
const boundary: Step = {
  page: autopsy,
  at: rewind,
  target: ".evidence-feed",
  title: "10 January · Two records",
  copy: "Only E01 and E02 are visible. An earlier interaction stays hidden until someone records it in the CRM.",
};
const ending: Step = {
  page: autopsy,
  at: close,
  target: "#source-E04",
  title: "19 January · 09:00 UTC",
  copy: "E04 now records a loss. The customer renewed with the incumbent on 18 January, but the entry arrived the next day.",
};
const investigation: Step[] = [
  intro,
  {
    ...intro,
    target: "#source-E01",
    title: "First evidence",
    copy: "E01 describes a discovery call about fleet software. It supplies the initial amount and stage.",
  },
  {
    ...intro,
    at: proposal,
    target: "#source-E02",
    title: "A proposal reaches procurement",
    copy: "E02 moves D101 to Proposal. A sent proposal tells us nothing about the buyer’s decision yet.",
  },
  boundary,
  {
    ...intro,
    at: late,
    target: "#source-E03",
    title: "14 January · A late entry",
    copy: "E03 records a 9 January request for revised payment terms. Step back to check why the 10 January view excluded it.",
  },
  {
    page: "Peers",
    at: late,
    target: ".case-peers:has(tbody tr)",
    title: "Three comparable deals",
    copy: "These opportunities are within 10% of D101’s visible value. None has a recorded outcome yet, so a win rate is unavailable.",
  },
  ending,
  {
    page: "Report",
    at: close,
    target: ".case-heading",
    title: "Read the investigation",
    copy: "E04 confirms the renewal. Nothing establishes whether payment terms affected it. Compare the early PDF with the four records now visible.",
  },
];
const tour: Step[] = [
  {
    page: "Overview",
    target: ".overview-hero .plot-card:has(canvas)",
    title: "Revenue at a glance",
    copy: "These deals are generated for a fictional Indian sales team. Opening cohorts group opportunities by when they first appeared.",
  },
  {
    page: "Overview",
    target: ".kpi-grid",
    title: "Read the business metrics",
    copy: "Open pipeline is unresolved value. Closed revenue counts wins. Win rate and typical sales cycle use deals with recorded outcomes.",
  },
  {
    page: "Opportunities",
    target: ".table-wrap:has(tbody tr)",
    title: "Find an opportunity",
    copy: "Searching for IN00003 narrows the list to one generated deal. Next, switch to the original fictional cases.",
  },
  {
    ...intro,
    target: ".timeline-studio",
    copy: "D101 belongs to a separate, hand-written dataset. The timeline separates what happened from when the CRM recorded it.",
  },
  boundary,
  ending,
  {
    page: "Analytics",
    target: '.plot-card[aria-label*="Stage Movement"]:has(canvas,tbody tr)',
    title: "Follow stage changes",
    copy: "Each ribbon counts changes between stages. Switch to the table for exact counts or open the records behind this chart.",
  },
  {
    page: "Forecast",
    target: ".plot-card:has(canvas)",
    title: "Read the forecast range",
    copy: "The blend averages the pipeline estimate and recent wins. Shading shows a range based on prior errors. Future revenue may fall outside it.",
  },
  {
    page: "Scenarios",
    target: ".kpi-grid",
    title: "Try a relative uplift",
    copy: "Raise conversion by 12% while holding everything else fixed. Toggle back to compare with the original forecast.",
  },
  {
    page: "Analyst",
    target: ".analyst-card:has(.chip-btn)",
    title: "Check an answer",
    copy: "Which deals have been inactive for 21 days? Open a citation to inspect the evidence behind the local rules.",
  },
];
const noop = () => {};
function Case({ step }: { step: Step }) {
  const at = step.at!;
  const { data, status } = useData<Timeline>(
    "/opportunities/D101/timeline?batch=" +
      DEMO +
      "&as_of=" +
      encodeURIComponent(at),
  );
  const [selected, select] = useState("");
  if (!data) return status;
  return (
    <div className="case-body">
      <header className="card case-heading">
        <small>D101 · {stamp(at)}</small>
        <h2>{data.state.name}</h2>
        <strong>
          {money(data.state.amount_inr)} · {data.state.stage} ·{" "}
          {data.state.outcome ?? "Outcome unavailable"}
        </strong>
      </header>
      {step.page === "Peers" ? (
        <section className="case-peers card">
          <PeersPanel id="D101" at={at} own={data} />
        </section>
      ) : (
        <>
          {step.target === ".timeline-studio" && (
            <TimelineStudio
              id="D101"
              data={data}
              at={at}
              cut={at}
              selectedId={selected}
              onSelect={select}
              onApplyCutoff={noop}
              previewMs={null}
              onPreviewChange={noop}
            />
          )}
          <EvidenceWorkspace
            id="D101"
            data={data}
            selectedId={selected}
            onSelect={select}
            previewMs={null}
            jumpToSource={select}
          />
        </>
      )}
    </div>
  );
}

type Props = {
  mode: "tour" | "case";
  jump: (dest: string, id?: string) => void;
  exit: () => void;
};
export default function Guide({ mode, jump, exit }: Props) {
  const script = mode === "case" ? investigation : tour;
  const [index, set] = useState(0);
  const step = script[index];
  const [uplift, toggle] = useState(true);
  const [ready, mark] = useState<"loading" | "ok" | "missing">("loading");
  const [table, changeTable] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);
  const [evidence, link] = useState("");
  const last = index === script.length - 1;
  useLayoutEffect(() => {
    const host = stage.current;
    const card = panel.current!;
    card.focus({ preventScroll: true });
    if (!host || !step) return;
    mark("loading");
    link("");
    changeTable(false);
    let target: HTMLElement | null = null;
    let timer = 0;
    const position = () => {
      if (!target) return;
      const box = target.getBoundingClientRect(),
        viewport = host.getBoundingClientRect();
      host.scrollTop +=
        box.top -
        viewport.top -
        Math.max(14, (host.clientHeight - box.height) / 2);
      const center = box.left + box.width / 2;
      card.style.left =
        Math.max(
          8,
          Math.min(
            innerWidth - card.offsetWidth - 8,
            center - card.offsetWidth / 2,
          ),
        ) + "px";
    };
    const resize = new ResizeObserver(position);
    const find = () => {
      const el = host.querySelector<HTMLElement>(step.target);
      if (!el?.offsetWidth) return;
      if (step.page === "Analytics") changeTable(!!el.querySelector("table"));
      if (el === target) return;
      // Keep the highlighted workspace interactive without exposing unrelated controls.
      let node: HTMLElement = el;
      while (node.parentElement && node !== host) {
        for (const other of node.parentElement.children)
          if (other instanceof HTMLElement) other.inert = other !== node;
        node = node.parentElement;
      }
      if (step.target === ".timeline-studio")
        el.querySelectorAll("button,input").forEach((e) =>
          e.setAttribute("disabled", ""),
        );

      target = el;
      el.classList.add("spotlight");
      resize.observe(el);
      resize.observe(host);
      resize.observe(card);
      position();
      const cite = host
        .querySelector(".analyst-card tbody .chip-btn")
        ?.textContent?.match(/IN\d+/)?.[0];
      if (cite) link(cite);
      clearTimeout(timer);
      timer = window.setTimeout(
        () => mark("ok"),
        el.querySelector("canvas") ? 260 : 20,
      );
    };
    const observer = new MutationObserver(find);
    observer.observe(host, { childList: true, subtree: true });
    find();
    const timeout = window.setTimeout(() => {
      if (!target) mark("missing");
    }, 4500);
    return () => {
      clearTimeout(timeout);
      clearTimeout(timer);
      observer.disconnect();
      resize.disconnect();
      target?.classList.remove("spotlight");
    };
  }, [step]);
  function move(delta: number) {
    if (delta > 0 && ready === "loading" && step) return;
    set(Math.min(script.length, Math.max(0, index + delta)));
  }
  const page = step?.page;
  return (
    <Modal
      label={mode === "case" ? "The ₹12 lakh deal" : "Product tour"}
      close={exit}
      styleName="guide"
    >
      <div
        className="guide-layout"
        onKeyDown={(e) => {
          if ((e.target as HTMLElement).matches("input,select,textarea"))
            return;
          if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
            e.preventDefault();
            move(e.key === "ArrowRight" ? 1 : -1);
          }
        }}
      >
        {step && (
          <>
            <div className="guide-label">
              <img src="./mark.svg" alt="" width={25} /> {page} ·{" "}
              {step.at ? "Original fictional" : "India generated"}
            </div>
            <div
              className="guide-stage"
              ref={stage}
              tabIndex={0}
              aria-label="Guided workspace"
            >
              <div className="guide-content" key={index}>
                {step.at ? (
                  <Case step={step} />
                ) : page === "Forecast" || page === "Scenarios" ? (
                  <Planning
                    historical
                    batch={INDIA}
                    at={today}
                    scenario={page === "Scenarios"}
                    uplift={uplift ? 12 : 0}
                    key={String(uplift)}
                    inspect={(id) => jump(autopsy, id)}
                  />
                ) : page === "Analyst" ? (
                  <Assistant
                    guided
                    body={JSON.stringify({ batch: INDIA, as_of: today })}
                    inspect={(id) => jump(autopsy, id)}
                    drill={noop}
                    go={jump}
                  />
                ) : (
                  <Business
                    page={page}
                    batch={INDIA}
                    scope={page === "Opportunities" ? { q: "IN00003" } : {}}
                    update={noop}
                    inspect={(id) => jump(autopsy, id)}
                    go={jump}
                    at={today}
                    historical
                  />
                )}
              </div>
            </div>
          </>
        )}
        <section
          ref={panel}
          tabIndex={-1}
          className="guide-card"
          role="region"
          aria-label="Tour controls"
          aria-live="polite"
        >
          {step ? (
            <>
              <div className="row-between">
                <strong>
                  Step {index + 1} of {script.length}
                </strong>
                <button className="ghost" onClick={exit}>
                  Skip tour
                </button>
              </div>
              <progress
                max={script.length}
                value={index + 1}
                aria-label="Tour progress"
              />
              <h2>{step.title}</h2>
              <p>
                {ready === "missing"
                  ? "This view is unavailable. Continue or skip the tour."
                  : step.copy}
              </p>
              {ready === "ok" && (
                <div className="guide-actions">
                  {page === "Analytics" && (
                    <>
                      <button
                        onClick={() => {
                          stage.current
                            ?.querySelector<HTMLButtonElement>(
                              ".spotlight button[aria-pressed]",
                            )
                            ?.click();
                        }}
                      >
                        {table ? "Show chart" : "Show counts"}
                      </button>
                      <button onClick={() => jump("Opportunities")}>
                        Open records
                      </button>
                    </>
                  )}
                  {page === "Scenarios" && (
                    <button onClick={() => toggle(!uplift)}>
                      {uplift ? "Reset to baseline" : "Apply +12%"}
                    </button>
                  )}
                  {evidence && page === "Analyst" && (
                    <button onClick={() => jump(autopsy, evidence)}>
                      Inspect {evidence}
                    </button>
                  )}
                  {page === "Report" && (
                    <a href={dossierPdfUrl("D101", rewind)!} download>
                      Download 10 January PDF
                    </a>
                  )}
                </div>
              )}
              <div className="row-between">
                <button disabled={!index} onClick={() => move(-1)}>
                  Previous
                </button>
                <button
                  className="primary"
                  disabled={ready === "loading"}
                  onClick={() => move(1)}
                >
                  {ready === "loading" ? "Loading…" : last ? "Finish" : "Next"}
                </button>
              </div>
            </>
          ) : (
            <>
              <h2>
                {mode === "case" ? "Investigation complete" : "Where next?"}
              </h2>
              <div className="help-choices">
                <button className="primary" onClick={() => jump("Overview")}>
                  Explore the dashboard
                </button>
                <button onClick={() => jump(autopsy, "IN00003")}>
                  Start another investigation
                </button>
                <button onClick={() => jump("Model Lab")}>
                  View Model Lab
                </button>
                <button onClick={() => move(-1)}>Previous</button>
                <button onClick={exit}>Return to my view</button>
              </div>
            </>
          )}
        </section>
      </div>
    </Modal>
  );
}
