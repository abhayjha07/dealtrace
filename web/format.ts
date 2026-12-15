export function compactINR(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "Unavailable";
  const sign = n < 0 ? "-" : "";
  const abs = Math.abs(n);
  if (abs >= 1e7) return `${sign}${(abs / 1e7).toFixed(2)} Cr`;
  if (abs >= 1e5) return `${sign}${(abs / 1e5).toFixed(1)} L`;
  return `${sign}${abs.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
}

export function compactCurrency(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "Unavailable";
  const sign = n < 0 ? "-" : "";
  const abs = Math.abs(n);
  if (abs >= 1e7) return `${sign}₹${(abs / 1e7).toFixed(2)} Cr`;
  if (abs >= 1e5) return `${sign}₹${(abs / 1e5).toFixed(1)} L`;
  return `${sign}₹${abs.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
}

export function exactINR(n: string | number | null | undefined): string {
  if (n === null || n === undefined || n === "") return "Unavailable";
  const num = Number(n);
  if (Number.isNaN(num)) return "Unavailable";
  const sign = num < 0 ? "-" : "";
  return `${sign}₹${Math.abs(num).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

export function formatPct(num: number, den: number, digits = 1): string {
  if (!den) return "—";
  return `${((100 * num) / den).toFixed(digits)}%`;
}

export function formatDays(
  days: number | null | undefined,
  digits = 0,
): string {
  if (days === null || days === undefined || Number.isNaN(days)) return "—";
  return `${Number(days).toFixed(digits)}d`;
}

export function formatLag(
  occurredIso: string,
  recordedIso: string,
): {
  label: string;
  delayed: boolean;
  ms: number;
} {
  const ms = Math.max(0, Date.parse(recordedIso) - Date.parse(occurredIso));
  const hours = ms / 3600000;
  if (hours < 1) {
    const mins = Math.round(ms / 60000);
    return {
      label: mins <= 1 ? "Same time" : `+${mins}m lag`,
      delayed: false,
      ms,
    };
  }
  if (hours < 24) {
    return { label: `+${Math.round(hours)}h lag`, delayed: false, ms };
  }
  const days = Math.round(hours / 24);
  return { label: `+${days}d late entry`, delayed: true, ms };
}

export function shortDateUTC(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function shortDateTimeUTC(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const parts = d.toISOString().split("T");
  const time = parts[1].replace(/(:00)?\.000Z$/, "").replace("Z", "");
  return parts[0] + " · " + time + " UTC";
}

export function computePriorityReasons(
  r: {
    due?: string | null;
    today?: string;
    idle: number;
    stage?: string | null;
    missing?: boolean;
    authority?: string | null;
  },
  thresholdDays = 14,
): { label: string; tone: "danger" | "warn" | "neutral" }[] {
  const out: { label: string; tone: "danger" | "warn" | "neutral" }[] = [];
  if (r.due && r.today && r.due < r.today) {
    out.push({ label: `Overdue ${r.due} (+100)`, tone: "danger" });
  } else if (r.due && r.today) {
    out.push({ label: `Due ${r.due} (+50)`, tone: "warn" });
  }
  if (r.idle >= thresholdDays) {
    out.push({ label: `Idle ${r.idle}d (+20)`, tone: "warn" });
  }
  if (r.stage?.toLowerCase() === "proposal" && r.idle >= thresholdDays) {
    out.push({ label: "Stalled proposal (+10)", tone: "warn" });
  }
  if (r.missing) {
    out.push({ label: "Incomplete profile (+5)", tone: "neutral" });
  } else if (!r.authority || r.authority === "No") {
    out.push({
      label:
        r.authority === "No" ? "Authority unconfirmed" : "Authority unknown",
      tone: "neutral",
    });
  }
  return out;
}
