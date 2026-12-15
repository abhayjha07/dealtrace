import { useState, useEffect } from "react";
import { exactINR, shortDateTimeUTC } from "./format";
export type Context = { id: string; at: string; jump: (id: string) => void };
export type Profile = {
  industry: string | null;
  product: string | null;
  region: string | null;
  team: string | null;
  rep: string | null;
  channel: string | null;
  size: string | null;
  budget: string | null;
  authority: string | null;
  competition: string | null;
};
export type Deal = {
  id: string;
  name: string | null;
  stage: string | null;
  outcome: string | null;
  amount_inr: string | null;
  is_demo: boolean;
};
export type EventRow = Deal & {
  kind: string;
  occurred_at: string;
  recorded_at: string;
  detail: string;
};
export type Timeline = {
  opportunity_id?: string;
  as_of?: string;
  state: Pick<Deal, "name" | "amount_inr" | "stage" | "outcome">;
  profile?: Profile | null;
  events: EventRow[];
  is_demo: boolean;
  supporting_event_ids: Record<string, string>;
  unavailable?: string[];
};
export type Listing = { items: Deal[]; total: number; stages: string[] };
export const money = (n: string | null) => exactINR(n);
export const title = (name: string | null, demo: boolean) =>
  demo ? name?.replace(/^Demo /, "") : name;
export const stamp = (iso: string) => shortDateTimeUTC(iso);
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
    if (!path) return;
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
    error: active?.error,
    status: active?.error ? (
      <div role="alert">
        {active.error} <button onClick={() => retry(attempt + 1)}>Retry</button>
      </div>
    ) : (
      <p role="status">Loading…</p>
    ),
  };
}
