import { useEffect, useRef, useState, type ReactNode } from "react";
import * as ec from "echarts/core";
import { BarChart, LineChart, HeatmapChart, SankeyChart } from "echarts/charts";
import {
  GridComponent,
  LegendComponent,
  TooltipComponent,
  VisualMapComponent,
  MarkAreaComponent,
  DataZoomComponent,
} from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import { LegacyGridContainLabel } from "echarts/features";
import { Table2, Download, Maximize2, Image as ImageIcon } from "lucide-react";
import { csvCell } from "./numbers.ts";
import { compactCurrency, compactINR } from "./format";

ec.use([
  BarChart,
  LineChart,
  HeatmapChart,
  SankeyChart,
  GridComponent,
  LegendComponent,
  TooltipComponent,
  VisualMapComponent,
  MarkAreaComponent,
  DataZoomComponent,
  CanvasRenderer,
  LegacyGridContainLabel,
]);

export type PlotUnit = "currency" | "percent" | "days" | "count";

function downloadFile(name: string, text: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([text], { type: "text/plain;charset=utf-8" }),
  );
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function formatVal(v: number, unit: PlotUnit): string {
  if (Number.isNaN(v)) return "—";
  if (unit === "currency") return compactCurrency(v);
  if (unit === "percent") return `${v.toFixed(1)}%`;
  if (unit === "days") return `${v.toFixed(1)}d`;
  return v.toLocaleString("en-IN", { maximumFractionDigits: 2 });
}

function useThemeVersion() {
  const [ver, setVer] = useState(0);
  useEffect(() => {
    const obs = new MutationObserver(() => setVer((v) => v + 1));
    obs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => obs.disconnect();
  }, []);
  return ver;
}

export function Plot({
  title,
  subtitle,
  labels,
  series,
  kind = "bar",
  unit = "count",
  pick,
  wide = false,
  tall = false,
  incompleteFrom,
  bandLow,
  bandHigh,
  zoomable = false,
  controls,
  calibrationBins,
}: {
  title: string;
  subtitle?: string;
  labels: string[];
  series: Record<string, number[]>;
  kind?:
    | "bar"
    | "hbar"
    | "stacked"
    | "line"
    | "area"
    | "sankey"
    | "funnel"
    | "heatmap"
    | "aging"
    | "calibration"
    | "diverging";
  unit?: PlotUnit;
  pick?: (label: string) => void;
  wide?: boolean;
  tall?: boolean;
  incompleteFrom?: number;
  bandLow?: (number | null)[];
  bandHigh?: (number | null)[];
  zoomable?: boolean;
  controls?: ReactNode;
  calibrationBins?: number[][];
}) {
  const root = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const instance = useRef<ec.ECharts | null>(null);
  const [table, showTable] = useState(false);
  const themeVer = useThemeVersion();

  const keys = Object.keys(series);
  const interval = bandLow && bandHigh;
  const rows = labels.map((l, i) => [
    l,
    ...keys.map((k) => series[k][i]),
    ...(interval
      ? [bandLow[i] ?? "Unavailable", bandHigh[i] ?? "Unavailable"]
      : []),
  ]);
  const headings = [
    "Group",
    ...keys,
    ...(interval ? ["Lower (10%)", "Upper (90%)"] : []),
  ];

  useEffect(() => {
    if (
      table ||
      !root.current ||
      (!labels.length && !calibrationBins?.length)
    ) {
      if (instance.current && !instance.current.isDisposed()) {
        instance.current.dispose();
        instance.current = null;
      }
      return;
    }

    const host = root.current;
    let c = instance.current;
    if (!c || c.isDisposed()) {
      c = ec.init(host);
      instance.current = c;
    }

    const cs = getComputedStyle(document.documentElement);
    const ink = cs.getPropertyValue("--ink").trim() || "#111827";
    const muted = cs.getPropertyValue("--muted").trim() || "#525e6e";
    const line = cs.getPropertyValue("--line").trim() || "#e4e4df";
    const surface = cs.getPropertyValue("--surface").trim() || "#ffffff";
    const accent = cs.getPropertyValue("--accent").trim() || "#3730a3";
    const positive = cs.getPropertyValue("--positive").trim() || "#047857";
    const negative = cs.getPropertyValue("--negative").trim() || "#b91c1c";
    const warning = cs.getPropertyValue("--warning").trim() || "#b45309";
    const isDark = document.documentElement.dataset.theme === "dark";

    const palette = [accent, positive, warning, "#0284c7", "#9333ea", negative];
    const reducedMotion = matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const base = {
      color: palette,
      animationDuration: reducedMotion ? 0 : 220,
      textStyle: {
        fontFamily: '"Inter Variable", sans-serif',
        color: muted,
        fontSize: 11.5,
      },
      tooltip: {
        renderMode: "richText" as const,
        confine: true,
        trigger: "axis" as const,
        backgroundColor: surface,
        borderColor: line,
        borderWidth: 1,
        textStyle: { color: ink, fontSize: 12 },

        axisPointer: {
          type: "cross" as const,
          lineStyle: { color: muted, width: 1, type: "dashed" as const },
          crossStyle: { color: muted, width: 1 },
        },
      },
    };

    const primaryData = Object.values(series)[0] || [];
    let option: Record<string, unknown> = {};

    if (kind === "sankey") {
      // Distinguish source vs target side cleanly by keeping stage layer prefix or direct clean labels
      const nodesMap = new Map<string, { name: string; depth?: number }>();
      const links = labels
        .map((v, i) => {
          const [from, ...rest] = v.split(" → ");
          const to = rest.join(" → ");
          return { from, to, value: primaryData[i] };
        })
        .filter((l) => l.value > 0);

      // Build clear left/right node labels without truncation
      const sankeyLinks = links.map((l) => {
        const sName = `${l.from} (start)`;
        const tName = `${l.to} (next)`;
        if (!nodesMap.has(sName)) {
          nodesMap.set(sName, { name: sName, depth: 0 });
        }
        if (!nodesMap.has(tName)) {
          nodesMap.set(tName, { name: tName, depth: 1 });
        }
        return { source: sName, target: tName, value: l.value };
      });
      option = {
        ...base,
        tooltip: {
          renderMode: "richText" as const,
          confine: true,
          trigger: "item",
          backgroundColor: surface,
          borderColor: line,
          textStyle: { color: ink, fontSize: 12 },
          formatter: (p: {
            data: {
              source?: string;
              target?: string;
              name?: string;
              value?: number;
            };
          }) => {
            if (p.data.source) {
              const s = p.data.source.replace(" (start)", "");
              const t = p.data.target?.replace(" (next)", "");
              return `${s} → ${t}: ${p.data.value} transitions`;
            }
            return `${String(p.data.name || "").replace(/ \((start|next)\)$/, "")}: ${p.data.value ?? ""}`;
          },
        },
        series: [
          {
            type: "sankey",
            animationDuration: reducedMotion ? 0 : 220,
            left: 14,
            right: 14,
            top: 12,
            bottom: 12,
            nodeWidth: 12,
            nodeGap: 14,
            draggable: false,
            layoutIterations: 24,
            label: {
              color: ink,
              fontSize: 11.5,
              backgroundColor: isDark
                ? "rgba(20,24,33,0.72)"
                : "rgba(255,255,255,0.78)",
              padding: [2, 5],
              borderRadius: 4,
              formatter: (p: { name: string }) =>
                p.name.replace(/ \((start|next)\)$/, ""),
            },
            data: [...nodesMap.values()].map((n) => ({
              ...n,
              label: {
                position: n.name.endsWith("(start)") ? "right" : "left",
              },
            })),
            lineStyle: {
              color: "source",
              curveness: 0.45,
              opacity: isDark ? 0.32 : 0.25,
            },
            emphasis: { focus: "adjacency" },
            links: sankeyLinks,
          },
        ],
      };
    } else if (kind === "calibration" && calibrationBins) {
      const refPoints = [
        [0, 0],
        [1, 1],
      ];
      const obsPoints = calibrationBins.map((b) => [b[0], b[1], b[2]]);
      option = {
        ...base,
        grid: { top: 20, left: 46, right: 20, bottom: 44 },
        legend: {
          bottom: 0,
          textStyle: { color: muted },
        },
        tooltip: {
          renderMode: "richText" as const,
          confine: true,
          trigger: "item",
          backgroundColor: surface,
          borderColor: line,
          textStyle: { color: ink, fontSize: 12 },
          formatter: (p: { seriesName: string; value: number[] }) => {
            if (p.seriesName === "Ideal calibration")
              return "Perfect calibration (y = x)";
            const [pred, obs, n] = p.value;
            return `Predicted: ${(pred * 100).toFixed(1)}%\nObserved: ${(obs * 100).toFixed(1)}%\nSamples: ${n}`;
          },
        },
        xAxis: {
          type: "value",
          min: 0,
          max: 1,
          name: "Predicted probability",
          nameLocation: "middle",
          nameGap: 24,
          axisLabel: {
            color: muted,
            formatter: (v: number) => `${Math.round(v * 100)}%`,
          },
          splitLine: { lineStyle: { color: line } },
        },
        yAxis: {
          type: "value",
          min: 0,
          max: 1,
          axisLabel: {
            color: muted,
            formatter: (v: number) => `${Math.round(v * 100)}%`,
          },
          splitLine: { lineStyle: { color: line } },
        },
        series: [
          {
            name: "Ideal calibration",
            type: "line",
            data: refPoints,
            showSymbol: false,
            lineStyle: { color: muted, width: 1.5, type: "dashed" },
          },
          {
            name: "Observed",
            type: "line",
            data: obsPoints,
            symbolSize: (val: number[]) =>
              Math.max(7, Math.min(18, Math.sqrt(val[2] || 10) * 0.7)),
            lineStyle: { color: accent, width: 2.5 },
            itemStyle: { color: accent },
          },
        ],
      };
    } else if (kind === "heatmap" || kind === "aging") {
      const aging = kind === "aging";
      const months = [
        "Jan",
        "Feb",
        "Mar",
        "Apr",
        "May",
        "Jun",
        "Jul",
        "Aug",
        "Sep",
        "Oct",
        "Nov",
        "Dec",
      ];
      const ages = [
        ...new Set(labels.map((v) => v.split(" · ").at(-1)!)),
      ].sort();
      const stage = (v: string) => v.split(" · ").slice(0, -1).join(" · ");
      const yCats = [
        ...new Set(labels.map((v) => (aging ? stage(v) : v.slice(0, 4)))),
      ];
      const cells = labels.map((v, i) => [
        aging ? ages.indexOf(v.split(" · ").at(-1)!) : Number(v.slice(-2)) - 1,
        yCats.indexOf(aging ? stage(v) : v.slice(0, 4)),
        primaryData[i],
      ]);
      const maxVal = Math.max(1, ...primaryData);
      option = {
        ...base,
        grid: { top: 12, left: 68, right: 16, bottom: 32 },
        tooltip: {
          renderMode: "richText" as const,
          confine: true,
          trigger: "item",
          backgroundColor: surface,
          borderColor: line,
          textStyle: { color: ink, fontSize: 12 },
          formatter: (p: { dataIndex: number }) =>
            `${labels[p.dataIndex]}: ${formatVal(primaryData[p.dataIndex], unit)}`,
        },
        xAxis: {
          type: "category",
          data: aging ? ages : months,
          axisLine: { show: false },
          axisTick: { show: false },
          axisLabel: { color: muted, fontSize: 11 },
        },
        yAxis: {
          type: "category",
          data: yCats,
          axisLine: { show: false },
          axisTick: { show: false },
          axisLabel: { color: muted, fontSize: 11 },
        },
        visualMap: {
          show: true,
          orient: "horizontal",
          right: 12,
          bottom: 0,
          itemWidth: 10,
          itemHeight: 80,
          min: 0,
          max: maxVal,
          textStyle: { color: muted, fontSize: 10.5 },
          inRange: {
            color: isDark
              ? ["#1b2131", "#4338ca", "#818cf8"]
              : ["#eef2ff", "#818cf8", "#312e81"],
          },
        },
        series: [
          {
            type: "heatmap",
            data: cells,
            label: {
              show: cells.length <= 24,
              color: ink,
              fontSize: 10.5,
            },
            itemStyle: {
              borderColor: surface,
              borderWidth: 2,
              borderRadius: 3,
            },
          },
        ],
      };
    } else if (kind === "funnel" || kind === "hbar") {
      // Clean horizontal bars for stage/funnel counts with percentage share annotations
      const maxVal = Math.max(1, ...primaryData);
      option = {
        ...base,
        grid: {
          top: 10,
          left: 10,
          right: kind === "funnel" ? 104 : 68,
          bottom: 10,
          containLabel: true,
        },
        tooltip: {
          renderMode: "richText" as const,
          confine: true,
          trigger: "axis",
          axisPointer: { type: "shadow" },
          backgroundColor: surface,
          borderColor: line,
          textStyle: { color: ink, fontSize: 12 },
          valueFormatter: (v: unknown) => formatVal(Number(v), unit),
        },
        xAxis: {
          type: "value",
          splitLine: { lineStyle: { color: line } },
          axisLabel: {
            color: muted,
            fontSize: 11,
            formatter: (v: number) =>
              unit === "currency" ? compactINR(v) : String(v),
          },
        },
        yAxis: {
          type: "category",
          inverse: true,
          data: labels,
          axisLine: { show: false },
          axisTick: { show: false },
          axisLabel: { color: ink, fontSize: 12 },
        },
        series: keys.map((name, idx) => ({
          name,
          type: "bar",
          data: series[name].map((val, i) => ({
            value: val,
            itemStyle: {
              color:
                kind === "funnel"
                  ? palette[i % palette.length]
                  : palette[idx % palette.length],
              borderRadius: [0, 4, 4, 0],
            },
          })),
          barMaxWidth: 26,
          label: {
            show: true,
            position: "right",
            color: muted,
            fontSize: 11,
            formatter: (p: { value: number }) =>
              kind === "funnel" && maxVal > 0
                ? `${formatVal(p.value, unit)} (${((100 * p.value) / maxVal).toFixed(1)}%)`
                : formatVal(p.value, unit),
          },
        })),
      };
    } else if (kind === "stacked") {
      option = {
        ...base,
        legend: {
          show: true,
          bottom: 0,
          textStyle: { color: muted, fontSize: 11.5 },
        },
        grid: { top: 14, left: 10, right: 16, bottom: 34, containLabel: true },
        tooltip: {
          renderMode: "richText" as const,
          confine: true,
          trigger: "axis",
          axisPointer: { type: "shadow" },
          backgroundColor: surface,
          borderColor: line,
          textStyle: { color: ink, fontSize: 12 },
        },
        xAxis: {
          type: "category",
          data: labels,
          axisLine: { show: false },
          axisTick: { show: false },
          axisLabel: { color: ink, fontSize: 11.5 },
        },
        yAxis: {
          type: "value",
          splitLine: { lineStyle: { color: line } },
          axisLabel: { color: muted, fontSize: 11 },
        },
        series: [
          {
            name: "00–13d",
            type: "bar",
            stack: "age",
            data: series["00–13d"] || [],
            itemStyle: { color: positive },
          },
          {
            name: "14–29d",
            type: "bar",
            stack: "age",
            data: series["14–29d"] || [],
            itemStyle: { color: warning },
          },
          {
            name: "30d+",
            type: "bar",
            stack: "age",
            data: series["30d+"] || [],
            itemStyle: { color: negative, borderRadius: [3, 3, 0, 0] },
          },
        ],
      };
    } else {
      const isLine = kind === "line" || kind === "area";
      const hasZoom = zoomable && labels.length > 14;
      const axisStyle = {
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: muted, hideOverlap: true, fontSize: 11 },
        splitLine: { lineStyle: { color: line } },
      };

      const chartSeries: Record<string, unknown>[] = [];

      // Optional uncertainty band (Forecast low/high)
      if (isLine && bandLow && bandHigh) {
        const lower = bandLow.map((v) => v ?? null);
        const span = bandHigh.map((h, i) =>
          h != null && bandLow[i] != null ? Math.max(0, h - bandLow[i]!) : null,
        );
        chartSeries.push({
          name: "_band_floor",
          type: "line",
          stack: "band",
          data: lower,
          lineStyle: { opacity: 0 },
          symbol: "none",
          silent: true,
          tooltip: { show: false },
        });
        chartSeries.push({
          name: "Empirical 10–90% range",
          type: "line",
          stack: "band",
          data: span,
          lineStyle: { opacity: 0 },
          itemStyle: {
            color: isDark
              ? "rgba(129, 140, 248, 0.32)"
              : "rgba(55, 48, 163, 0.22)",
          },
          areaStyle: {
            color: isDark
              ? "rgba(129, 140, 248, 0.16)"
              : "rgba(55, 48, 163, 0.10)",
          },
          symbol: "none",
          silent: true,
        });
      }

      keys.forEach((name, i) => {
        const vals = series[name];
        if (
          isLine &&
          i === 0 &&
          incompleteFrom !== undefined &&
          incompleteFrom > 0 &&
          incompleteFrom < vals.length
        ) {
          // Split mature vs right-censored incomplete tail cleanly
          const mature = vals.map((v, idx) =>
            idx <= incompleteFrom ? v : null,
          );
          const immature = vals.map((v, idx) =>
            idx >= incompleteFrom ? v : null,
          );
          chartSeries.push({
            type: "line",
            name,
            data: mature,
            smooth: 0.2,
            lineStyle: { width: 2.5, color: palette[0] },
            itemStyle: { color: palette[0] },
            showSymbol: labels.length < 14,
            areaStyle:
              kind === "area"
                ? {
                    color: new ec.graphic.LinearGradient(0, 0, 0, 1, [
                      {
                        offset: 0,
                        color: isDark
                          ? "rgba(129,140,248,0.28)"
                          : "rgba(55,48,163,0.18)",
                      },
                      { offset: 1, color: "rgba(55,48,163,0.0)" },
                    ]),
                  }
                : undefined,
            markArea: {
              silent: true,
              itemStyle: {
                color: isDark ? "rgba(251,191,36,0.08)" : "rgba(180,83,9,0.06)",
              },
              label: {
                show: true,
                position: "insideTop",
                distance: 6,
                color: warning,
                fontSize: 10.5,
                formatter: "Maturing",
              },
              data: [
                [
                  { xAxis: labels[incompleteFrom] },
                  { xAxis: labels[labels.length - 1] },
                ],
              ],
            },
          });
          chartSeries.push({
            type: "line",
            name: `${name} (maturing)`,
            data: immature,
            smooth: 0.2,
            lineStyle: { width: 2, type: "dashed", color: warning },
            itemStyle: { color: warning },
            showSymbol: true,
            symbolSize: 5,
          });
        } else {
          chartSeries.push({
            type: isLine ? "line" : "bar",
            name,
            data:
              kind === "diverging"
                ? vals.map((v) => ({
                    value: v,
                    itemStyle: {
                      color: v >= 0 ? positive : negative,
                      borderRadius: v >= 0 ? [3, 3, 0, 0] : [0, 0, 3, 3],
                    },
                  }))
                : vals,
            barMaxWidth: 36,
            itemStyle:
              kind === "diverging" ? undefined : { borderRadius: [3, 3, 0, 0] },
            lineStyle: isLine ? { width: 2.3 } : undefined,
            smooth: isLine ? 0.2 : undefined,
            showSymbol: isLine && labels.length < 15,
            areaStyle:
              kind === "area" && i === 0
                ? {
                    color: new ec.graphic.LinearGradient(0, 0, 0, 1, [
                      {
                        offset: 0,
                        color: isDark
                          ? "rgba(129,140,248,0.28)"
                          : "rgba(55,48,163,0.18)",
                      },
                      { offset: 1, color: "rgba(55,48,163,0.0)" },
                    ]),
                  }
                : undefined,
          });
        }
      });

      const legendItems = [
        ...keys,
        ...(incompleteFrom !== undefined && isLine
          ? [`${keys[0]} (maturing)`]
          : []),
        ...(bandLow && isLine ? ["Empirical 10–90% range"] : []),
      ];
      const showLegend = legendItems.length > 1;
      const flatNums = keys.flatMap((k) => series[k] ?? []).map(Number);
      const allZero =
        flatNums.length > 0 &&
        flatNums.every((v) => !Number.isFinite(v) || v === 0);

      option = {
        ...base,
        tooltip: {
          ...base.tooltip,
          trigger: "axis",
          formatter: (points: { dataIndex: number }[]) => {
            const i = points[0]?.dataIndex;
            if (i == null) return "";
            const values = keys.map(
              (k) => k + "  " + formatVal(series[k][i], unit),
            );
            if (interval)
              values.push(
                bandLow[i] != null && bandHigh[i] != null
                  ? "10–90%  " +
                      formatVal(bandLow[i]!, unit) +
                      " – " +
                      formatVal(bandHigh[i]!, unit)
                  : "Range unavailable",
              );
            return [labels[i], ...values].join("\n");
          },
        },
        legend: {
          show: showLegend,
          data: legendItems,
          bottom: hasZoom ? 28 : 0,
          textStyle: { color: muted, fontSize: 11.5 },
        },
        grid: {
          top: 16,
          left: 10,
          right: 22,
          bottom: (showLegend ? 32 : 8) + (hasZoom ? 28 : 0),
          containLabel: true,
        },
        dataZoom: hasZoom
          ? [
              { type: "inside", start: 0, end: 100 },
              {
                type: "slider",
                height: 18,
                bottom: 4,
                borderColor: line,
                fillerColor: isDark
                  ? "rgba(129,140,248,0.2)"
                  : "rgba(55,48,163,0.12)",
                handleStyle: { color: accent },
                textStyle: { color: muted, fontSize: 10 },
              },
            ]
          : undefined,
        xAxis: {
          ...axisStyle,
          type: "category",
          data: labels,
          boundaryGap: !isLine,
          splitLine: { show: false },
          axisLabel: {
            ...axisStyle.axisLabel,
            rotate: labels.length > 5 && labels.length < 16 ? 20 : 0,
            formatter: (s: string) => (labels.length > 20 ? s.slice(2) : s),
          },
        },
        yAxis: {
          ...axisStyle,
          type: "value",
          axisPointer: {
            label: {
              formatter: ({ value }: { value: number }) =>
                formatVal(Number(value), unit),
            },
          },
          minInterval: unit === "count" || unit === "days" ? 1 : undefined,
          ...(allZero
            ? {
                min: 0,
                max:
                  unit === "currency" ? 100000 : unit === "percent" ? 100 : 5,
              }
            : {}),
          axisLabel: {
            ...axisStyle.axisLabel,
            formatter: (v: number) =>
              unit === "currency"
                ? compactINR(v)
                : unit === "percent"
                  ? `${v}%`
                  : unit === "days"
                    ? `${v}d`
                    : compactINR(v),
          },
        },
        series: chartSeries,
      };
    }

    c.setOption(option, { notMerge: true });
    c.off("click");
    if (pick) {
      c.on(
        "click",
        (p: { dataIndex?: number; name?: string; seriesName?: string }) => {
          if (kind === "stacked" && p.name && p.seriesName) {
            pick(`${p.name} · ${p.seriesName}`);
          } else if (typeof p.dataIndex === "number" && labels[p.dataIndex]) {
            pick(labels[p.dataIndex]);
          }
        },
      );
    }

    const observer = new ResizeObserver(() => {
      if (
        host.clientWidth > 0 &&
        host.clientHeight > 24 &&
        c &&
        !c.isDisposed() &&
        (c.getWidth() !== host.clientWidth ||
          c.getHeight() !== host.clientHeight)
      ) {
        c.resize();
      }
    });
    observer.observe(host);
    return () => {
      observer.disconnect();
    };
  }, [
    labels,
    series,
    kind,
    unit,
    pick,
    table,
    incompleteFrom,
    bandLow,
    bandHigh,
    zoomable,
    calibrationBins,
    themeVer,
  ]);

  // Dispose chart cleanly only on unmount
  useEffect(() => {
    return () => {
      if (instance.current && !instance.current.isDisposed()) {
        instance.current.dispose();
        instance.current = null;
      }
    };
  }, []);

  function exportCSV() {
    downloadFile(
      title.toLowerCase().replaceAll(/[^a-z0-9]+/g, "-") + ".csv",
      [headings, ...rows].map((row) => row.map(csvCell).join(",")).join("\n"),
    );
  }

  return (
    <section
      className={"card plot-card " + (wide ? "wide" : "")}
      ref={box}
      aria-label={title}
    >
      <div className="card-header">
        <div>
          <h2>{title}</h2>
          {subtitle && (
            <p className="muted" style={{ marginTop: 2 }}>
              {subtitle}
            </p>
          )}
        </div>
        <div className="row-inline">
          {controls}
          <button
            className="ghost"
            title={table ? "Show chart" : "Toggle data table"}
            aria-pressed={table}
            onClick={() => showTable(!table)}
          >
            <Table2 />
          </button>
          <button className="ghost" title="Export CSV" onClick={exportCSV}>
            <Download />
          </button>
          {!table && !!labels.length && (
            <button
              className="ghost"
              title="Export PNG"
              onClick={() => {
                if (!instance.current) return;
                const a = document.createElement("a");
                a.href = instance.current.getDataURL({
                  pixelRatio: 2,
                  backgroundColor: getComputedStyle(box.current!)
                    .backgroundColor,
                });
                a.download = title + ".png";
                a.click();
              }}
            >
              <ImageIcon />
            </button>
          )}
          {document.fullscreenEnabled && (
            <button
              className="ghost"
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
      {!labels.length && !calibrationBins?.length ? (
        <div
          key="empty"
          className="chart-host"
          style={{ display: "grid", placeItems: "center" }}
        >
          <p className="muted">
            No matching recorded evidence in current scope.
          </p>
        </div>
      ) : table ? (
        <div
          key="table"
          className="table-wrap"
          style={{ maxHeight: tall ? 300 : 256 }}
        >
          <table className="data-grid">
            <thead>
              <tr>
                {headings.map((h) => (
                  <th key={h} scope="col">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  {r.map((v, j) => (
                    <td key={j}>
                      {j === 0 && pick ? (
                        <button
                          className="sort-btn"
                          onClick={() => pick(labels[i])}
                        >
                          {v}
                        </button>
                      ) : typeof v === "number" ? (
                        formatVal(v, unit)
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
        <div
          key="chart"
          role="img"
          aria-label={title + " · Use Toggle data table for values"}
          className={"chart-host " + (tall ? "tall" : "")}
          ref={root}
        />
      )}
    </section>
  );
}
