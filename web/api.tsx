import { useState, useEffect } from "react";
export type Context = { id: string; at: string; jump: (id: string) => void };
export type Deal = {
  id: string;
  name: string | null;
  stage: string | null;
  outcome: string | null;
  amount_inr: string | null;
  is_demo: boolean;
};
type EventRow = Deal & {
  kind: string;
  occurred_at: string;
  recorded_at: string;
  detail: string;
};
export type Timeline = {
  state: Pick<Deal, "name" | "amount_inr" | "stage" | "outcome">;
  events: EventRow[];
  is_demo: boolean;
  supporting_event_ids: Record<string, string>;
};
export type Listing = { items: Deal[]; total: number; stages: string[] };
export const money = (n: string | null) =>
  n === null
    ? "Unavailable"
    : "₹" + Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 });
export const title = (name: string | null, demo: boolean) =>
  demo ? name?.replace(/^Demo /, "") : name;
export const stamp = (iso: string) =>
  new Date(iso).toISOString().slice(0, 19).replace("T", " ") + " UTC";
export const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
export async function api(path: string, options?: RequestInit) {
  if (__DEMO__)
    return (await import("./demo.js")).query(path, options) as Promise<any>;
  const res = await fetch("/api" + path, { cache: "no-store", ...options });
  if (!res.ok) {
    const d = (await res.json().catch(() => null))?.detail;
    throw Error(
      d?.file
        ? d.file + " · Row " + d.row + " · " + d.message
        : typeof d === "string"
          ? d
          : "Request failed. Check the API and try again.",
    );
  }
  return res.json();
}
export function useData<T>(path: string) {
  const [value, set] = useState<{ path: string; data?: T; error?: string }>();
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    set(undefined);
    api(path, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) set({ path, data });
      })
      .catch((e) => {
        if (!controller.signal.aborted) set({ path, error: e.message });
      });
    return () => controller.abort();
  }, [path, attempt]);
  const active = value?.path === path ? value : undefined;
  return {
    data: active?.data,
    status: active?.error ? (
      <div role="alert">
        {active.error} <button onClick={() => retry(attempt + 1)}>Retry</button>
      </div>
    ) : (
      <p role="status">Loading…</p>
    ),
  };
}
