// Run with: npm test   (Node ≥ 22.18 / 24 strips TypeScript types natively)
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  calculateEmbaRoi,
  buildCostSchedule,
  validateInputs,
  selectUpliftPreset,
  editUpliftValue,
  ILLUSTRATIVE_DEFAULTS,
  EMBAC_BENCHMARK_UPLIFT_PERCENT,
  type EmbaRoiInputs,
} from "../src/lib/roi/embaRoi.ts";
import { formatInr, formatInrExact, formatMonths } from "../src/lib/roi/format.ts";
import { RESEARCH_SOURCES, getSource } from "../src/lib/roi/sources.ts";

const base: EmbaRoiInputs = { ...ILLUSTRATIVE_DEFAULTS };
const close = (a: number, b: number, tol = 0.01) =>
  assert.ok(Math.abs(a - b) <= tol, `expected ${a} ≈ ${b} (±${tol})`);

// ── Blueprint §5 reference example ─────────────────────────────────────
test("reference example: ₹25L / ₹38L upfront / 24m / 17.5% / 0% growth", () => {
  const r = calculateEmbaRoi(base);
  close(r.postCompletionAnnualCtc, 2_937_500);
  close(r.postCompletionAnnualDifference, 437_500);
  assert.ok(r.simplePaybackYearsAfterCompletion !== null);
  close(r.simplePaybackYearsAfterCompletion!, 8.685714, 1e-5);
  close(r.netGain, -300_000);
  assert.deepEqual(r.breakEven, { status: "not_reached", horizonMonths: 120 });
});

test("reference example, extended horizon: first recovery at month 129", () => {
  const r = calculateEmbaRoi({ ...base, horizonMonths: 180 });
  assert.deepEqual(r.breakEven, { status: "reached", month: 129 });
});

// ── Parity / no-premium ────────────────────────────────────────────────
test("zero uplift + equal growth: identical salary paths, gain = −costs", () => {
  for (const g of [0, 5, 12.5]) {
    const r = calculateEmbaRoi({
      ...base,
      upliftPercent: 0,
      growthWithoutPercent: g,
      growthAfterPercent: g,
    });
    for (const row of r.months.slice(1)) close(row.embaSalary, row.baselineSalary, 1e-6);
    close(r.netGain, -3_800_000);
    assert.equal(r.breakEven.status, "not_reached");
  }
});

test("month boundary: first post-completion month continues baseline × (1+U)", () => {
  const r = calculateEmbaRoi({ ...base, growthWithoutPercent: 8, growthAfterPercent: 8 });
  const D = 24;
  close(r.months[D + 1].embaSalary, r.months[D + 1].baselineSalary * 1.175, 1e-6);
  close(r.months[D].embaSalary, r.months[D].baselineSalary, 1e-6);
  close(r.months[D].cashFlow, 0, 1e-6);
});

test("duration changes the first post-completion month and break-even", () => {
  const a = calculateEmbaRoi({ ...base, durationMonths: 12, upliftPercent: 40 });
  const b = calculateEmbaRoi({ ...base, durationMonths: 24, upliftPercent: 40 });
  assert.equal(a.months[12].cashFlow, 0);
  assert.ok(a.months[13].cashFlow > 0);
  assert.equal(b.months[13].cashFlow, 0);
  assert.ok(b.months[25].cashFlow > 0);
  assert.equal(a.breakEven.status, "reached");
  assert.equal(b.breakEven.status, "reached");
  if (a.breakEven.status === "reached" && b.breakEven.status === "reached") {
    assert.equal(b.breakEven.month - a.breakEven.month, 12);
  }
});

// ── Cost handling ──────────────────────────────────────────────────────
test("zero cost with positive uplift: no recovery required", () => {
  const r = calculateEmbaRoi({ ...base, programmeCost: 0 });
  assert.deepEqual(r.breakEven, { status: "no_recovery_needed" });
  close(r.netGain, 3_500_000);
  assert.equal(r.simplePaybackYearsAfterCompletion, null);
});

test("upfront cost is charged once, at month 0", () => {
  const r = calculateEmbaRoi(base);
  assert.equal(r.months[0].costsPaid, 3_800_000);
  const later = r.months.slice(1).reduce((s, m) => s + m.costsPaid, 0);
  assert.equal(later, 0);
});

test("instalments: schedule sums exactly to the investment, paid months 1..D", () => {
  const sched = buildCostSchedule(3_800_001, 7, "instalments");
  assert.equal(sched[0], 0);
  assert.equal(sched.length, 8);
  assert.equal(sched.reduce((s, x) => s + x, 0), 3_800_001);

  const r = calculateEmbaRoi({ ...base, paymentSchedule: "instalments", additionalCosts: 200_000 });
  const total = r.months.reduce((s, m) => s + m.costsPaid, 0);
  close(total, 4_000_000, 1e-6);
  assert.equal(r.months[0].costsPaid, 0);
  close(r.months[1].costsPaid, 4_000_000 / 24, 1e-6);
  assert.equal(r.months[25].costsPaid, 0);
});

test("upfront vs instalments: same undiscounted 10-year gain", () => {
  const up = calculateEmbaRoi({ ...base, upliftPercent: 40 });
  const inst = calculateEmbaRoi({ ...base, upliftPercent: 40, paymentSchedule: "instalments" });
  close(up.netGain, inst.netGain, 1e-3);
});

test("lost earnings and extra costs are each counted exactly once", () => {
  const r = calculateEmbaRoi({
    ...base,
    upliftPercent: 0,
    additionalCosts: 500_000,
    lostEarnings: 1_200_000,
  });
  close(r.netGain, -(3_800_000 + 500_000 + 1_200_000), 1e-3);
  close(r.totalInvestment, 5_500_000);
  close(r.totalCosts, 4_300_000);
});

// ── Negative scenarios ─────────────────────────────────────────────────
test("negative uplift: negative 10-year outcome, never breaks even", () => {
  const r = calculateEmbaRoi({ ...base, upliftPercent: -10 });
  assert.ok(r.netGain < -3_800_000);
  assert.equal(r.breakEven.status, "not_reached");
  assert.equal(r.simplePaybackYearsAfterCompletion, null);
});

test("negative uplift with zero cost: balance goes negative later and is not reported as recovered", () => {
  const r = calculateEmbaRoi({ ...base, upliftPercent: -5, programmeCost: 0 });
  assert.equal(r.breakEven.status, "not_reached");
});

// ── Consistency: cards / table / chart ────────────────────────────────
test("year snapshots agree with the monthly engine and the headline card", () => {
  const r = calculateEmbaRoi({ ...base, upliftPercent: 35, growthWithoutPercent: 6, growthAfterPercent: 8 });
  assert.equal(r.years.length, 10);
  for (const y of r.years) {
    close(y.netPosition, r.months[y.month].cumulative, 1e-6);
    close(y.withEmbaNet - y.withoutEmba, y.netPosition, 1e-3);
  }
  close(r.years[9].netPosition, r.netGain, 1e-6);
  // Break-even month is consistent with the cumulative series.
  if (r.breakEven.status === "reached") {
    assert.ok(r.months[r.breakEven.month].cumulative >= -0.01);
    assert.ok(r.months[r.breakEven.month - 1].cumulative < 0);
  }
});

// ── Scenario selector ─────────────────────────────────────────────────
test("editing the benchmark value switches the preset to custom", () => {
  let s = selectUpliftPreset({ preset: "custom", upliftPercent: 30 }, "embac");
  assert.deepEqual(s, { preset: "embac", upliftPercent: EMBAC_BENCHMARK_UPLIFT_PERCENT });
  s = editUpliftValue(s, 17.5);
  assert.equal(s.preset, "custom");
  s = selectUpliftPreset(s, "none");
  assert.deepEqual(s, { preset: "none", upliftPercent: 0 });
  s = selectUpliftPreset({ preset: "embac", upliftPercent: 17.5 }, "custom");
  assert.deepEqual(s, { preset: "custom", upliftPercent: 17.5 });
});

// ── Validation ─────────────────────────────────────────────────────────
test("input validation clamps out-of-range and non-finite values", () => {
  const v = validateInputs({
    ...base,
    currentCtc: -5,
    upliftPercent: Number.NaN,
    durationMonths: 999,
    programmeCost: 1e12,
  });
  assert.equal(v.inputs.currentCtc, 100_000);
  assert.equal(v.inputs.upliftPercent, ILLUSTRATIVE_DEFAULTS.upliftPercent);
  assert.equal(v.inputs.durationMonths, 36);
  assert.equal(v.inputs.programmeCost, 50_000_000);
  assert.ok(v.issues.length >= 4);
  // Engine never produces NaN.
  const r = calculateEmbaRoi({ ...base, growthAfterPercent: Number.POSITIVE_INFINITY });
  assert.ok(Number.isFinite(r.netGain));
});

// ── Formatting ─────────────────────────────────────────────────────────
test("INR lakh / crore formatting, including negatives", () => {
  assert.equal(formatInr(2_937_500), "₹29.38 Lakh");
  assert.equal(formatInr(-300_000), "−₹3 Lakh");
  assert.equal(formatInr(58_000_000), "₹5.8 Cr");
  assert.equal(formatInr(437_500, { signed: true }), "+₹4.38 Lakh");
  assert.equal(formatInr(0, { signed: true }), "₹0");
  assert.equal(formatInr(-45_000), "−₹45,000");
  assert.equal(formatInrExact(2_937_500), "₹29,37,500");
  assert.equal(formatInrExact(-300_000), "−₹3,00,000");
  assert.equal(formatMonths(129), "10 yrs 9 mos");
  assert.equal(formatMonths(12), "1 yr");
  assert.equal(formatMonths(5), "5 mos");
});

// ── Source registry ───────────────────────────────────────────────────
test("source registry is complete and EMBAC carries the 17.5% figure", () => {
  assert.equal(RESEARCH_SOURCES.length, 3);
  for (const s of RESEARCH_SOURCES) {
    assert.match(s.url, /^https:\/\//);
    assert.ok(s.limitations.length > 20 && s.permittedUse.length > 10);
    assert.match(s.lastReviewed, /^\d{4}-\d{2}-\d{2}$/);
  }
  assert.match(getSource("embac-2025").verifiedFinding, /17\.5%/);
});
