import test from "node:test";
import assert from "node:assert/strict";
import { growth, csvCell } from "./numbers.ts";
test("calendar quarter boundary and negative growth", () => {
  assert.deepEqual(
    growth([
      { label: "2025-Q4", revenue: 100 },
      { label: "2026-Q1", revenue: 75 },
    ]),
    [{ label: "2026-Q1", change: -25 }],
  );
});
test("exclude gaps, zero and missing denominators", () => {
  assert.deepEqual(
    growth([
      { label: "2025-Q1", revenue: 100 },
      { label: "2025-Q3", revenue: 0 },
      { label: "2025-Q4", revenue: 20 },
      { label: "2026-Q1", revenue: null },
    ]),
    [],
  );
});
test("quote text, protect formula prefixes and preserve numeric signs", () => {
  assert.equal(csvCell(" =1+1"), '"\' =1+1"');
  assert.equal(csvCell('a"b'), '"a""b"');
  assert.equal(csvCell(-10), '"-10"');
});
import { comparable, quarterDelta } from "./numbers.ts";
test("closed adjacent calendar cohorts only, bounded by scope and maturity", () => {
  const cohorts = ["2025-Q4", "2026-Q1", "2026-Q2"].map((label, i) => ({
    label,
    n: 10,
    known: 8,
    wins: 2 + i,
    revenue: 100 - 25 * i,
  }));
  const pair = comparable(cohorts, "2026-05-01");
  assert.deepEqual(quarterDelta(pair), {
    prev: "2025-Q4",
    curr: "2026-Q1",
    revDelta: -25,
    wrDelta: 12.5,
  });
  assert.equal(
    comparable(cohorts, "2026-07-01", "2025-10-02", "2026-06-29").length,
    1,
  );
  cohorts[1].known = 7;
  assert.equal(quarterDelta(comparable(cohorts, "2026-07-01")), null);
});
