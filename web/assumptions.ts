export const knobs = [
  ["conversion", "Conversion uplift", -50, 50, "%"],
  ["contract", "Contract value", -50, 50, "%"],
  ["volume", "Lead volume", -50, 80, "%"],
  ["discount", "Additional discount", 0, 40, "%"],
  ["cycle", "Cycle reduction", 0, 40, "%"],
  ["delay", "Follow-up reduction", 0, 80, "%"],
  ["reps", "Additional reps", 0, 10, "reps"],
  ["cost", "Monthly cost per new rep", 0, 500000, "INR"],
] as const;
export type Knob = (typeof knobs)[number][0];
export type Inputs = Record<Knob, number>;
export const initial: Inputs = {
  conversion: 0,
  contract: 0,
  volume: 0,
  discount: 0,
  cycle: 0,
  delay: 0,
  reps: 0,
  cost: 0,
};
export function simulate(base: number, p: Inputs) {
  const conversion = 1 + p.conversion / 100;
  const value = (1 + p.contract / 100) * (1 - p.discount / 100);
  const throughput =
    Math.min(1 + p.volume / 100, 1 + p.reps / 12) /
    (1 - p.cycle / 100) /
    (1 - p.delay / 1000);
  const revenue = base * conversion * value * throughput;
  return {
    revenue,
    difference: revenue - base,
    percent: base ? 100 * (revenue / base - 1) : null,
    cost: p.reps && !p.cost ? null : p.reps * p.cost,
  };
}
export type Named<T> = { name: string; value: T };
export function save<T>(all: Named<T>[], name: string, value: T) {
  const key = name.trim();
  if (!key) return all;
  return [...all.filter((x) => x.name !== key), { name: key, value }];
}
export function quarter(month: string) {
  return month.slice(0, 4) + " Q" + Math.ceil(Number(month.slice(-2)) / 3);
}
export function read<T>(key: string): Named<T>[] {
  try {
    const a = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(a) ? a : [];
  } catch {
    return [];
  }
}
