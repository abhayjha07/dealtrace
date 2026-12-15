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
