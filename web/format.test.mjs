import test from "node:test";
import assert from "node:assert/strict";
import {
  compactINR,
  compactCurrency,
  exactINR,
  formatPct,
  formatDays,
  formatLag,
  computePriorityReasons,
} from "./format.ts";

test("Indian currency formatting handles negative, zero, null, lakh, and crore values", () => {
  assert.equal(compactCurrency(null), "Unavailable");
  assert.equal(compactCurrency(undefined), "Unavailable");
  assert.equal(compactCurrency(0), "₹0");
  assert.equal(compactCurrency(1200000), "₹12.0 L");
  assert.equal(compactCurrency(-15000000), "-₹1.50 Cr");
  assert.equal(compactINR(-250000), "-2.5 L");
  assert.equal(exactINR("-123456.78"), "-₹1,23,456.78");
  assert.equal(exactINR(null), "Unavailable");
});

test("Percentage, duration, and recording lag helpers format accurately", () => {
  assert.equal(formatPct(0, 0), "—");
  assert.equal(formatPct(3, 6), "50.0%");
  assert.equal(formatDays(null), "—");
  assert.equal(formatDays(79.4), "79d");
  assert.equal(formatLag("2026-01-09T14:00:00Z", "2026-01-14T08:00:00Z").delayed, true);
  assert.equal(formatLag("2026-01-03T09:00:00Z", "2026-01-03T09:05:00Z").delayed, false);
});

test("Action Center priority reasons reflect overdue, idle, proposal, and missing profile", () => {
  const reasons = computePriorityReasons(
    {
      due: "2026-01-01",
      today: "2026-01-10",
      idle: 21,
      stage: "Proposal",
      missing: true,
      authority: "No",
    },
    14,
  );
  assert.equal(reasons.length, 4);
  assert.ok(reasons.some((r) => r.label.includes("+100")));
  assert.ok(reasons.some((r) => r.label.includes("+20")));
  assert.ok(reasons.some((r) => r.label.includes("+10")));
  assert.ok(reasons.some((r) => r.label.includes("+5")));
});
