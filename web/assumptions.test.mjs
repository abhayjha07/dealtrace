import test from "node:test";
import assert from "node:assert/strict";
import { simulate, save, read, quarter, initial } from "./assumptions.ts";

const result = (changes) => simulate(1200, { ...initial, ...changes });

test("reset restores baseline and clears incremental costs", () => {
  assert.deepEqual(result({}), {
    revenue: 1200,
    difference: 0,
    percent: 0,
    cost: 0,
  });
});
test("zero baseline suppresses percentage", () =>
  assert.equal(simulate(0, initial).percent, null));
test("relative conversion and contract multiply", () =>
  assert.equal(result({ conversion: 25, contract: 20 }).revenue, 1800));
test("discount is applied once", () =>
  assert.equal(result({ discount: 25 }).difference, -300));
test("more leads without capacity produces no lift", () =>
  assert.equal(result({ volume: 50 }).difference, 0));
test("one new rep adds one twelfth of capacity", () =>
  assert.equal(result({ volume: 50, reps: 1 }).revenue, 1300));
test("idle hires carry costs without extra sales", () => {
  const r = result({ reps: 2, cost: 50000 });
  assert.equal(r.revenue, 1200);
  assert.equal(r.cost, 100000);
});
test("unspecified hiring cost stays unavailable", () =>
  assert.equal(result({ reps: 3 }).cost, null));
test("cycle and follow-up assumptions adjust throughput", () =>
  assert.ok(
    Math.abs(result({ cycle: 25, delay: 50 }).revenue - 1600 / 0.95) < 0.001,
  ));
test("calendar quarter boundary", () => {
  assert.equal(quarter("2025-12"), "2025 Q4");
  assert.equal(quarter("2026-01"), "2026 Q1");
});
test("named replacement retains other saved views", () => {
  const a = save([], " East ", { days: 8 });
  const b = save(a, "West", { days: 12 });
  assert.deepEqual(save(b, "East", { days: 21 }), [
    b[1],
    { name: "East", value: { days: 21 } },
  ]);
  assert.equal(a[0].value.days, 8);
});
test("empty view name ignored", () =>
  assert.deepEqual(save([], " ", initial), []));
test("corrupt or unavailable storage safely falls back", () => {
  globalThis.localStorage = { getItem: () => "{bad" };
  try {
    assert.deepEqual(read("views"), []);
  } finally {
    delete globalThis.localStorage;
  }
});
