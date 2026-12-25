import { RevenueField } from "./RevenueField";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Info, X, Compass, ScanLine, ArrowRight } from "lucide-react";
import "./help.css";

const terms = {
  "Open pipeline":
    "Sum of visible amounts on unresolved deals. Closed deals contribute nothing. Missing amounts cannot be counted.",
  "Closed revenue":
    "Sum of visible won amounts. A win needs a recorded closing event. Quarterly change is the difference divided by prior revenue. Both opening quarters must be complete and at least 80% resolved.",
  "Win rate":
    "Wins divided by known closures. Unresolved opportunities stay outside the denominator. A change in percentage points compares two rates directly.",
  "Median sales cycle":
    "Middle duration from first observed activity to closure, in days, across closed deals. Half took at least this long. Early activity may be missing.",
  "Average deal size":
    "Sum of visible amounts divided by the number with a known amount. Large deals can pull the average up.",
  "Sales velocity":
    "Open pipeline × win rate ÷ mean closed cycle in days. This daily pace assumes future opportunities behave like past ones.",
  "Forecast blend":
    "Equal parts pipeline estimate and average won revenue in the last three complete months. This uses the whole generated dataset. The blend is a benchmark, even when a component performs better.",
  "Pipeline realization":
    "Revenue won from deals open at month start divided by opening pipeline value, pooled over six preceding months. This weights larger deals more heavily.",
  "Opening cohort":
    "Groups deals by the period of their first visible event. Later wins are attributed back to that group.",
  "Realized month":
    "Groups recorded wins by the month they become available, regardless of opening date.",
  "Conversion rate":
    "The fraction reaching a specified outcome. For closed deals this is wins ÷ closures. A scenario uplift multiplies the baseline by 1 plus the relative uplift.",
  "Forecast uncertainty":
    "The lower and upper bounds add the 10th and 90th percentiles of prior signed errors to the forecast. At least six errors are needed. Future coverage may differ.",
  "Cohort maturity":
    "Known closures divided by all deals in an opening group. Young groups still have unresolved deals and can change considerably.",
  "Stalled opportunity":
    "An unresolved deal with no visible activity for the selected number of days. Silence alone cannot explain why.",
  "Historical cutoff":
    "Only evidence that both happened and was recorded by this instant in UTC is visible. A missing value stays unavailable.",
  "Event occurrence time":
    "When an interaction happened. The activity clock orders evidence by this time.",
  "Recording time":
    "When a record entered the system. A late entry appears only once this time is reached.",
  "ROC-AUC":
    "Chance that a randomly selected positive ranks above a negative, counting ties as half. A score of 0.5 indicates chance ranking.",
  Precision:
    "True positives ÷ all predicted positives at the chosen threshold. How often a positive prediction is right.",
  Recall:
    "True positives ÷ all actual positives. How many positives the classifier finds.",
  "F1 score":
    "Twice precision × recall divided by their sum. This balances false alarms and missed positives at one threshold.",
  Calibration:
    "Compare average predicted probabilities with observed frequencies in similar score groups. A calibrated model can still rank poorly.",
  "Brier score":
    "Mean squared difference between predicted probability and the binary outcome. Smaller errors are better. Class prevalence affects comparisons.",
  "Model eligibility":
    "A score requires a supported dataset and the required observation window with no visible closure by the scoring snapshot.",
  "Feature contribution":
    "A signed change in the displayed model explanation. Ordering can affect the attribution. It cannot establish cause.",
};
export type Topic = keyof typeof terms;
export function Modal({
  children,
  close,
  label,
  styleName = "",
}: {
  children: ReactNode;
  close: () => void;
  label: string;
  styleName?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={label}
      className={"help-dialog " + styleName}
      onKeyDown={(e) => {
        if (e.key !== "Tab") return;
        const items = Array.from(
          e.currentTarget.querySelectorAll<HTMLElement>(
            "button:enabled,a[href],input:enabled,select:enabled,summary,[tabindex='0']",
          ),
        ).filter((el) => !el.closest("[inert]") && el.getClientRects().length);
        const first = items[0],
          last = items.at(-1);
        if (
          first &&
          last &&
          ((e.shiftKey && e.target === first) ||
            (!e.shiftKey && e.target === last))
        ) {
          e.preventDefault();
          (e.shiftKey ? last : first).focus();
        }
      }}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      {children}
    </dialog>
  );
}
export function Explain({ topic, value }: { topic: Topic; value?: string }) {
  const [open, set] = useState(false);
  return (
    <>
      <button
        type="button"
        className="info-trigger"
        aria-label={"Explain " + topic}
        onClick={() => set(true)}
      >
        <Info size={15} />
      </button>
      {open && (
        <Modal label={topic} close={() => set(false)}>
          <div className="row-between">
            <h2>{topic}</h2>
            <button aria-label="Close explanation" onClick={() => set(false)}>
              <X />
            </button>
          </div>
          <p>{terms[topic]}</p>
          {value && <p className="term-value">{value}</p>}
        </Modal>
      )}
    </>
  );
}
export type HelpMode = "welcome" | "help" | "tour" | "case";
const repo = "https://github.com/abhayjha07/dealtrace";
export function Help({
  mode,
  show,
  deals,
  events,
  india,
  original,
  jump,
}: {
  mode: HelpMode;
  show: (m?: HelpMode) => void;
  deals: number;
  events: number;
  india: boolean;
  original: boolean;
  jump: (page: string, id?: string) => void;
}) {
  const [q, search] = useState("");
  const welcome = mode === "welcome";
  const title = welcome ? "Welcome to DealTrace" : "Help Center";
  const matches = Object.entries(terms).filter((pair) =>
    pair.join(" ").toLowerCase().includes(q.trim().toLowerCase()),
  );
  return (
    <Modal label={title} close={() => show()} styleName="welcome">
      <div className="row-between">
        <span className="help-brand">
          <img alt="" width={30} src="./mark.svg" /> DEALTRACE /{" "}
          {welcome ? "GET STARTED" : "FIELD GUIDE"}
        </span>
        <button
          aria-label="Close help"
          className="ghost"
          onClick={() => show()}
        >
          <X />
        </button>
      </div>
      <div className="welcome-title">
        <RevenueField />
        <h2>{title}</h2>
      </div>
      {welcome && (
        <>
          <p>
            Why did the ₹12 lakh Lotus Logistics deal fall through? Rewind the
            fictional deal to see what the team knew at each stage.
          </p>
          <div className="term-value">
            {deals.toLocaleString("en-IN")} opportunities ·{" "}
            {events.toLocaleString("en-IN")} events
          </div>
        </>
      )}
      <div className="help-choices">
        {india && original && (
          <button className="primary" onClick={() => show("tour")}>
            <Compass />
            Take a guided tour<small>~90 sec</small>
          </button>
        )}
        {original && (
          <button onClick={() => show("case")}>
            <ScanLine />
            Investigate a ₹12 lakh deal
            <ArrowRight />
          </button>
        )}
        {welcome ? (
          <button className="ghost" onClick={() => show()}>
            Explore independently
          </button>
        ) : (
          <>
            {original && (
              <button onClick={() => jump("Deal Autopsy", "D101")}>
                1 · Rewind D101 (Lotus Logistics)
              </button>
            )}
            {india && (
              <>
                <button onClick={() => jump("Deal Autopsy", "IN00003")}>
                  2 · Explain IN00003 day-14 score
                </button>
                <button onClick={() => jump("Forecast")}>
                  3 · Replay 35-month revenue forecast
                </button>
              </>
            )}
            {original && (
              <button className="ghost" onClick={() => show("welcome")}>
                Replay welcome
              </button>
            )}
          </>
        )}
      </div>
      {!welcome && (
        <>
          <details>
            <summary>Using DealTrace</summary>
            <p>
              Dashboard metrics reflect the current filters. Open a card or
              chart to inspect records. Use the historical rewind to move both
              evidence clocks together.
            </p>
            <p>
              Forecast replays earlier months. Scenarios change assumptions
              temporarily. In Analyst, choose a question and follow a citation.
              Model Lab shows held-out scores and calibration.
            </p>
            <p>
              ⌘ or Ctrl + K opens search. [ toggles navigation. Alt + 1–9
              switches views. Use arrow keys during a tour and Escape to exit.
            </p>
          </details>
          <details>
            <summary>Data provenance and public demo limits</summary>
            <p>
              India contains generated opportunities. The original fictional
              cases were written by hand. Research benchmarks are separate.
              Pages uses a fixed read-only snapshot, local rules, selected PDFs
              and one saved score. Imports, private notes, live inference and
              external providers require the local app.
            </p>
          </details>
          <input
            aria-label="Search glossary"
            placeholder="Find a metric or concept…"
            value={q}
            onChange={(e) => search(e.target.value)}
          />
          {matches.map(([term, definition]) => (
            <details key={term}>
              <summary>{term}</summary>
              <p>{definition}</p>
            </details>
          ))}
          {!matches.length && <p>No matching terms.</p>}
          <p>
            <a href={repo}>GitHub repository</a> ·{" "}
            <a href={repo + "/issues/new"}>Report an issue</a>
          </p>
        </>
      )}
    </Modal>
  );
}
