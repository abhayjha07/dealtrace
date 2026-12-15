import { lazy, Suspense, type ComponentProps } from "react";
const Canvas = lazy(() =>
  import("./Charts").then((c) => ({ default: c.Plot })),
);
export function Plot(props: ComponentProps<typeof Canvas>) {
  return (
    <Suspense
      fallback={
        <div className="tile chart" role="status">
          Loading chart…
        </div>
      }
    >
      <Canvas {...props} />
    </Suspense>
  );
}
export const compact = (n: number) =>
  n >= 1e7
    ? (n / 1e7).toFixed(2) + "Cr"
    : n >= 1e5
      ? (n / 1e5).toFixed(1) + "L"
      : n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
