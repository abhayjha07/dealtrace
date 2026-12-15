import { lazy, Suspense, type ComponentProps } from "react";
import { compactINR } from "./format";

const Canvas = lazy(() =>
  import("./Charts").then((c) => ({ default: c.Plot })),
);

export function Plot(props: ComponentProps<typeof Canvas>) {
  return (
    <Suspense
      fallback={
        <div
          className={"card plot-card " + (props.wide ? "wide" : "")}
          role="status"
        >
          <div className="card-header">
            <h2>{props.title}</h2>
          </div>
          <div
            className="chart-host"
            style={{ display: "grid", placeItems: "center" }}
          >
            <span className="muted">Loading visualization…</span>
          </div>
        </div>
      }
    >
      <Canvas {...props} />
    </Suspense>
  );
}

export const compact = compactINR;

export function Sparkline({
  values,
  color = "var(--accent)",
  label,
}: {
  values: number[];
  color?: string;
  label: string;
}) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const w = 68;
  const h = 24;
  const pts = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * (w - 4) + 2;
      const y = h - 3 - ((v - min) / span) * (h - 6);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  const lastX = w - 2;
  const lastY = h - 3 - ((values.at(-1)! - min) / span) * (h - 6);
  return (
    <svg
      className="sparkline"
      viewBox={`0 0 ${w} ${h}`}
      role="img"
      aria-label={label}
    >
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={pts}
      />
      <circle cx={lastX} cy={lastY} r="2.2" fill={color} />
    </svg>
  );
}
