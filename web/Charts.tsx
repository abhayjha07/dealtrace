import { compact } from "./Visual";
import { csvCell } from "./numbers.ts";
import { useEffect, useRef, useState } from "react";
import * as ec from "echarts/core";
import {
  BarChart,
  LineChart,
  HeatmapChart,
  FunnelChart,
  SankeyChart,
} from "echarts/charts";
import {
  GridComponent,
  LegendComponent,
  TooltipComponent,
  VisualMapComponent,
} from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import { Table2, Download, Maximize2, Image } from "lucide-react";
import { download } from "./Investigation";
ec.use([
  BarChart,
  LineChart,
  HeatmapChart,
  FunnelChart,
  SankeyChart,
  GridComponent,
  LegendComponent,
  TooltipComponent,
  VisualMapComponent,
  CanvasRenderer,
]);
export function Plot({
  title,
  labels,
  series,
  kind = "bar",
  pick,
  wide = false,
}: {
  title: string;
  labels: string[];
  series: Record<string, number[]>;
  kind?: string;
  pick?: (s: string) => void;
  wide?: boolean;
}) {
  const root = useRef<HTMLDivElement>(null),
    box = useRef<HTMLDivElement>(null),
    instance = useRef<ec.ECharts | null>(null);
  const [table, show] = useState(false);
  const rows = labels.map((l, i) => [
    l,
    ...Object.values(series).map((a) => a[i]),
  ]);
  const headings = ["Group", ...Object.keys(series)];
  useEffect(() => {
    if (table || !root.current || !labels.length) return;
    const c = ec.init(root.current);
    instance.current = c;
    const style = getComputedStyle(root.current),
      text = style.getPropertyValue("--muted"),
      line = style.getPropertyValue("--line");
    const color = ["#ee542e", "#14977d", "#6889da", "#d5a348", "#945c99"];
    const base = {
      color,
      animationDuration: matchMedia("(prefers-reduced-motion:reduce)").matches
        ? 0
        : 270,
      textStyle: { fontFamily: "Inter Variable", color: text, fontSize: 11 },
      tooltip: { renderMode: "richText", confine: true, trigger: "axis" },
      legend: {
        show: Object.keys(series).length > 1,
        bottom: 0,
        textStyle: { color: text },
      },
      grid: {
        top: 14,
        left: 7,
        right: 14,
        bottom: Object.keys(series).length > 1 ? 40 : 10,
        containLabel: true,
      },
    };
    const data = Object.values(series)[0];
    if (kind === "sankey") {
      const links = labels.map((v, i) => ({
        source: "From " + v.split(" → ")[0],
        target: "To " + v.split(" → ").slice(1).join(" → "),
        value: data[i],
      }));
      c.setOption({
        ...base,
        tooltip: { renderMode: "richText" },
        series: [
          {
            type: "sankey",
            left: "2%",
            right: "3%",
            top: 12,
            bottom: 12,
            nodeWidth: 10,
            layoutIterations: 20,
            label: { color: text, fontSize: 11 },
            lineStyle: { color: "gradient", opacity: 0.22 },
            emphasis: { focus: "adjacency" },
            data: [...new Set(links.flatMap((v) => [v.source, v.target]))].map(
              (name) => ({
                name,
                label: { position: name.startsWith("From") ? "right" : "left" },
              }),
            ),
            links,
          },
        ],
      });
    } else if (kind === "heatmap" || kind === "aging") {
      const aging = kind === "aging",
        ages = [...new Set(labels.map((v) => v.split(" · ").at(-1)!))].sort(),
        stage = (v: string) => v.split(" · ").slice(0, -1).join(" · ");
      const years = [
        ...new Set(labels.map((v) => (aging ? stage(v) : v.slice(0, 4)))),
      ];
      const cells = labels.map((v, i) => [
        aging ? ages.indexOf(v.split(" · ").at(-1)!) : Number(v.slice(-2)) - 1,
        years.indexOf(aging ? stage(v) : v.slice(0, 4)),
        data[i],
      ]);
      c.setOption({
        ...base,
        tooltip: {
          renderMode: "richText",
          formatter: (p: { dataIndex: number }) =>
            labels[p.dataIndex] + " · " + data[p.dataIndex],
        },
        xAxis: {
          type: "category",
          data: aging
            ? ages
            : Array.from({ length: 12 }, (_, i) => String(i + 1)),
        },
        yAxis: {
          type: "category",
          data: years,
        },
        visualMap: {
          show: false,
          min: 0,
          max: Math.max(...data),
          inRange: { color: ["#f0e7df", "#ef502c"] },
        },
        series: [{ type: "heatmap", data: cells }],
      });
    } else if (kind === "funnel") {
      c.setOption({
        ...base,
        tooltip: { renderMode: "richText" },
        series: [
          {
            type: "funnel",
            left: "2%",
            width: "96%",
            top: 5,
            bottom: 5,
            label: { position: "inside" },
            data: labels.map((name, i) => ({ name, value: data[i] })),
          },
        ],
      });
    } else {
      const axis = {
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: text, hideOverlap: true, fontSize: 10 },
        splitLine: { lineStyle: { color: line } },
      };
      c.setOption({
        ...base,
        xAxis: {
          ...axis,
          type: "category",
          data: labels,
          boundaryGap: kind !== "line",
          splitLine: { show: false },
          axisLabel: {
            ...axis.axisLabel,
            rotate: labels.length > 5 && labels.length < 16 ? 23 : 0,
            formatter: (s: string) => (labels.length > 20 ? s.slice(2) : s),
          },
        },
        yAxis: {
          ...axis,
          type: "value",
          axisLabel: { ...axis.axisLabel, formatter: compact },
        },
        series: Object.entries(series).map(([name, data], i) => ({
          type: kind,
          name,
          data,
          barMaxWidth: 42,
          itemStyle: { borderRadius: [3, 3, 0, 0] },
          lineStyle: { width: 2.5 },
          smooth: 0.22,
          showSymbol: labels.length < 13,
          areaStyle:
            kind === "line" && i === 0
              ? {
                  color: new ec.graphic.LinearGradient(0, 0, 0, 1, [
                    { offset: 0, color: "#ef592e38" },
                    { offset: 1, color: "#ef592e02" },
                  ]),
                }
              : undefined,
        })),
      });
    }
    c.on("click", (p) => pick?.(labels[p.dataIndex]));
    const host = root.current;
    const observer = new ResizeObserver(() => {
      // Suspense can hide the chart before cleanup. A zero-sized Sankey has no inverse transform.
      if (
        host.clientWidth > 0 &&
        host.clientHeight > 24 &&
        !c.isDisposed() &&
        (c.getWidth() !== host.clientWidth ||
          c.getHeight() !== host.clientHeight)
      )
        c.resize();
    });
    observer.observe(host);
    return () => {
      observer.disconnect();
      instance.current = null;
      c.dispose();
    };
  }, [labels, series, kind, pick, table]);
  function csv() {
    download(
      title + ".csv",
      [headings, ...rows].map((row) => row.map(csvCell).join(",")).join("\n"),
    );
  }
  return (
    <div className={"tile plot " + (wide ? "wide" : "")} ref={box}>
      <div className="row">
        <h2>{title}</h2>
        <div className="tools">
          <button title="Toggle data table" onClick={() => show(!table)}>
            <Table2 />
          </button>
          <button title="Export CSV" onClick={csv}>
            <Download />
          </button>
          {!table && !!labels.length && (
            <button
              title="Export PNG"
              onClick={() => {
                const a = document.createElement("a");
                a.href = instance.current!.getDataURL({
                  pixelRatio: 2,
                  backgroundColor: getComputedStyle(box.current!)
                    .backgroundColor,
                });
                a.download = title + ".png";
                a.click();
              }}
            >
              <Image />
            </button>
          )}
          {document.fullscreenEnabled && (
            <button
              title="Fullscreen"
              onClick={() =>
                document.fullscreenElement
                  ? document.exitFullscreen()
                  : box.current?.requestFullscreen()
              }
            >
              <Maximize2 />
            </button>
          )}
        </div>
      </div>
      {!labels.length ? (
        <p>No matching evidence</p>
      ) : table ? (
        <div key="table" className="scroll">
          <table>
            <thead>
              <tr>
                {headings.map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  {r.map((v, j) => (
                    <td key={j}>
                      {j === 0 && pick ? (
                        <button onClick={() => pick(labels[i])}>{v}</button>
                      ) : (
                        v
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div key="canvas" className="chart" ref={root} />
      )}
    </div>
  );
}
