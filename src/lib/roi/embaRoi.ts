/**
 * EMBA ROI & Career Gain — single financial engine.
 *
 * Every card, table row and chart bar on /roi-calculator is derived from
 * `calculateEmbaRoi()`. Keep this file pure (no React, no imports, no path
 * aliases) so it can be unit-tested directly with `node --test`.
 *
 * Methodology: Abroadroute EMBA ROI Calculator Implementation Blueprint v1.0
 * (14 Dec 2026), sections 3–5. Research sources live in ./sources.ts.
 *
 * ── Conventions (documented, used everywhere) ────────────────────────────
 * • All money is raw INR (rupees). Lakh/crore only at the formatting layer.
 * • Gross CTC before tax and financing costs. Nothing here is take-home pay.
 * • Months m = 1..H (H = 120 for ten years). Month 0 holds upfront costs.
 * • Salary accrues at the END of each month (month-end accrual).
 * • Elapsed-month boundary convention ("Engineering clarification", §4):
 *     B[m] = (S0/12) · (1+G0)^((m−1)/12)                         m = 1..H
 *     E[m] = B[m] − lostEarnings[m]                              m ≤ D
 *     E[m] = B[D+1] · (1+U) · (1+G1)^((m−D−1)/12)                m > D
 *   where B[D+1] = (S0/12)·(1+G0)^(D/12). With U = 0 and G0 = G1 the two
 *   salary paths are identical in every month (no hidden one-month gap).
 * • Incremental cash flow:
 *     CF[0] = −upfront investment (programme + additional costs, if upfront)
 *     CF[m] = (E[m] − B[m]) − instalment[m]      (lost earnings already in E)
 *   Lost earnings are therefore counted exactly once.
 * • Instalments: investment split evenly over months 1..D; the final
 *   instalment absorbs floating-point residue so the schedule sums exactly
 *   to the supplied investment.
 * • Break-even ("sustained recovery"): if the cumulative balance is ever
 *   negative, break-even is the first month after the LAST negative month,
 *   provided Cumulative[H] ≥ 0. For the normal shape (costs first, gains
 *   later) this equals the first month the balance turns non-negative; it
 *   additionally prevents reporting a break-even month when the balance
 *   later falls back below zero (e.g. negative uplift). Never negative →
 *   "No investment recovery required". Negative at H → "Not reached".
 */

export const HORIZON_MONTHS = 120;

/** Tolerance (in rupees) for treating a cumulative balance as ≥ 0. */
const EPSILON_INR = 0.01;

export type PaymentSchedule = "upfront" | "instalments";

export interface EmbaRoiInputs {
  /** S0 — current annual gross CTC in INR. */
  currentCtc: number;
  /** U — one-time uplift on completion, as a PERCENT (17.5 = 17.5%). */
  upliftPercent: number;
  /** D — programme duration in months. */
  durationMonths: number;
  /** Programme tuition / fees in INR. */
  programmeCost: number;
  /** Additional costs (travel, immersions, materials) in INR. */
  additionalCosts: number;
  /** Total gross salary forgone during the programme, in INR (spread evenly over D months). */
  lostEarnings: number;
  /** How programme + additional costs are paid. */
  paymentSchedule: PaymentSchedule;
  /** G0 — annual salary growth without EMBA, PERCENT. */
  growthWithoutPercent: number;
  /** G1 — annual salary growth after EMBA, PERCENT. */
  growthAfterPercent: number;
  /** Forecast horizon in months. Defaults to 120. */
  horizonMonths?: number;
}

/** Illustrative example defaults (blueprint §3). Not research estimates. */
export const ILLUSTRATIVE_DEFAULTS: Required<EmbaRoiInputs> = {
  currentCtc: 2_500_000,
  upliftPercent: 17.5,
  durationMonths: 24,
  programmeCost: 3_800_000,
  additionalCosts: 0,
  lostEarnings: 0,
  paymentSchedule: "upfront",
  growthWithoutPercent: 0,
  growthAfterPercent: 0,
  horizonMonths: HORIZON_MONTHS,
};

/** Allowed input ranges (UI sliders use the same bounds). */
export const INPUT_LIMITS = {
  currentCtc: { min: 100_000, max: 50_000_000 },
  upliftPercent: { min: -50, max: 200 },
  durationMonths: { min: 6, max: 36 },
  programmeCost: { min: 0, max: 50_000_000 },
  additionalCosts: { min: 0, max: 20_000_000 },
  lostEarnings: { min: 0, max: 50_000_000 },
  growthWithoutPercent: { min: -10, max: 30 },
  growthAfterPercent: { min: -10, max: 30 },
  horizonMonths: { min: 12, max: 600 },
} as const;

type NumericKey = keyof typeof INPUT_LIMITS;

export interface ValidationResult {
  inputs: Required<EmbaRoiInputs>;
  /** Human-readable notes for every value that had to be corrected. */
  issues: string[];
}

/** Clamp / sanitise inputs. Non-finite numbers fall back to the illustrative default. */
export function validateInputs(raw: EmbaRoiInputs): ValidationResult {
  const issues: string[] = [];
  const merged: Required<EmbaRoiInputs> = {
    ...ILLUSTRATIVE_DEFAULTS,
    ...raw,
    horizonMonths: raw.horizonMonths ?? HORIZON_MONTHS,
  };
  const out = { ...merged };

  (Object.keys(INPUT_LIMITS) as NumericKey[]).forEach((key) => {
    const { min, max } = INPUT_LIMITS[key];
    let v = merged[key];
    if (typeof v !== "number" || !Number.isFinite(v)) {
      issues.push(`${key} was not a valid number; using the illustrative default.`);
      v = ILLUSTRATIVE_DEFAULTS[key];
    }
    if (v < min) {
      issues.push(`${key} raised to the minimum of ${min}.`);
      v = min;
    } else if (v > max) {
      issues.push(`${key} lowered to the maximum of ${max}.`);
      v = max;
    }
    out[key] = v;
  });

  out.durationMonths = Math.round(out.durationMonths);
  out.horizonMonths = Math.round(out.horizonMonths);
  if (out.durationMonths >= out.horizonMonths) {
    issues.push("durationMonths must be shorter than the forecast horizon.");
    out.durationMonths = out.horizonMonths - 1;
  }
  if (out.paymentSchedule !== "upfront" && out.paymentSchedule !== "instalments") {
    issues.push("paymentSchedule was invalid; using upfront.");
    out.paymentSchedule = "upfront";
  }
  return { inputs: out, issues };
}

export interface MonthRow {
  month: number;
  /** B[m] — baseline gross monthly salary without EMBA. */
  baselineSalary: number;
  /** E[m] — gross monthly salary on the EMBA path (net of lost earnings). */
  embaSalary: number;
  /** Programme + additional costs paid this month (month 0 = upfront). */
  costsPaid: number;
  /** Lost earnings this month (already reflected in embaSalary). */
  lostEarnings: number;
  /** CF[m]. */
  cashFlow: number;
  /** Cumulative incremental cash flow after this month. */
  cumulative: number;
  /** Running gross salary total on each path (EMBA path excludes costs). */
  cumulativeBaselineSalary: number;
  cumulativeEmbaSalary: number;
  /** Running total of costs paid (including month 0). */
  cumulativeCosts: number;
}

export interface YearSnapshot {
  year: number;
  month: number;
  /** Cumulative gross salary without EMBA. */
  withoutEmba: number;
  /** Cumulative gross salary with EMBA, minus all costs paid so far. */
  withEmbaNet: number;
  /** withEmbaNet − withoutEmba (== monthly cumulative at that month). */
  netPosition: number;
  /** Annualised gross CTC in that year's final month, each path. */
  annualCtcWithout: number;
  annualCtcWith: number;
}

export type BreakEven =
  | { status: "reached"; month: number }
  | { status: "not_reached"; horizonMonths: number }
  | { status: "no_recovery_needed" };

export interface EmbaRoiResult {
  inputs: Required<EmbaRoiInputs>;
  issues: string[];
  /** Total programme + additional costs (what the schedule pays out). */
  totalCosts: number;
  /** Total costs + lost earnings — the full modelled investment. */
  totalInvestment: number;
  /** Month 0 plus months 1..H. */
  months: MonthRow[];
  /** One entry per complete forecast year. */
  years: YearSnapshot[];
  /** Cumulative[H]. May be negative. */
  netGain: number;
  breakEven: BreakEven;
  /** Annualised gross CTC in the first post-completion month, EMBA path. */
  postCompletionAnnualCtc: number;
  /** Annualised gross CTC difference in the first post-completion month. */
  postCompletionAnnualDifference: number;
  /**
   * Simple payback (years after completion) = totalInvestment / annual difference.
   * Secondary, constant-difference estimate; null when the difference is ≤ 0.
   */
  simplePaybackYearsAfterCompletion: number | null;
}

/** Build the per-month cost schedule for months 0..D. Sums exactly to `total`. */
export function buildCostSchedule(
  total: number,
  durationMonths: number,
  schedule: PaymentSchedule,
): number[] {
  const out = new Array<number>(durationMonths + 1).fill(0);
  if (total <= 0) return out;
  if (schedule === "upfront") {
    out[0] = total;
    return out;
  }
  const each = total / durationMonths;
  let paid = 0;
  for (let m = 1; m < durationMonths; m++) {
    out[m] = each;
    paid += each;
  }
  out[durationMonths] = total - paid;
  return out;
}

export function calculateEmbaRoi(raw: EmbaRoiInputs): EmbaRoiResult {
  const { inputs, issues } = validateInputs(raw);
  const {
    currentCtc: S0,
    durationMonths: D,
    horizonMonths: H,
    programmeCost,
    additionalCosts,
    lostEarnings,
    paymentSchedule,
  } = inputs;
  const U = inputs.upliftPercent / 100;
  const G0 = inputs.growthWithoutPercent / 100;
  const G1 = inputs.growthAfterPercent / 100;

  const totalCosts = programmeCost + additionalCosts;
  const totalInvestment = totalCosts + lostEarnings;
  const costs = buildCostSchedule(totalCosts, D, paymentSchedule);
  const lostPerMonth = lostEarnings / D;

  const baseline = (m: number) => (S0 / 12) * Math.pow(1 + G0, (m - 1) / 12);
  const firstPostBaseline = baseline(D + 1); // = (S0/12)(1+G0)^(D/12)
  const emba = (m: number) =>
    m <= D
      ? baseline(m) - lostPerMonth
      : firstPostBaseline * (1 + U) * Math.pow(1 + G1, (m - D - 1) / 12);

  const months: MonthRow[] = [];
  let cumulative = -costs[0];
  let cumB = 0;
  let cumE = 0;
  let cumCosts = costs[0];
  months.push({
    month: 0,
    baselineSalary: 0,
    embaSalary: 0,
    costsPaid: costs[0],
    lostEarnings: 0,
    cashFlow: -costs[0],
    cumulative,
    cumulativeBaselineSalary: 0,
    cumulativeEmbaSalary: 0,
    cumulativeCosts: cumCosts,
  });

  for (let m = 1; m <= H; m++) {
    const B = baseline(m);
    const E = emba(m);
    const paid = m <= D ? costs[m] : 0;
    const lost = m <= D ? lostPerMonth : 0;
    const cf = E - B - paid;
    cumulative += cf;
    cumB += B;
    cumE += E;
    cumCosts += paid;
    months.push({
      month: m,
      baselineSalary: B,
      embaSalary: E,
      costsPaid: paid,
      lostEarnings: lost,
      cashFlow: cf,
      cumulative,
      cumulativeBaselineSalary: cumB,
      cumulativeEmbaSalary: cumE,
      cumulativeCosts: cumCosts,
    });
  }

  const years: YearSnapshot[] = [];
  for (let y = 1; y * 12 <= H; y++) {
    const row = months[y * 12];
    years.push({
      year: y,
      month: row.month,
      withoutEmba: row.cumulativeBaselineSalary,
      withEmbaNet: row.cumulativeEmbaSalary - row.cumulativeCosts,
      netPosition: row.cumulative,
      annualCtcWithout: row.baselineSalary * 12,
      annualCtcWith: (row.embaSalary + row.lostEarnings) * 12,
    });
  }

  const netGain = months[H].cumulative;
  const breakEven = findBreakEven(months, H);

  const postCompletionAnnualCtc = emba(D + 1) * 12;
  const postCompletionAnnualDifference = postCompletionAnnualCtc - firstPostBaseline * 12;
  const simplePaybackYearsAfterCompletion =
    postCompletionAnnualDifference > EPSILON_INR && totalInvestment > 0
      ? totalInvestment / postCompletionAnnualDifference
      : null;

  return {
    inputs,
    issues,
    totalCosts,
    totalInvestment,
    months,
    years,
    netGain,
    breakEven,
    postCompletionAnnualCtc,
    postCompletionAnnualDifference,
    simplePaybackYearsAfterCompletion,
  };
}

export function findBreakEven(months: MonthRow[], horizon: number): BreakEven {
  let lastNegative = -1;
  for (let i = 0; i <= horizon; i++) {
    if (months[i].cumulative < -EPSILON_INR) lastNegative = i;
  }
  if (lastNegative === -1) return { status: "no_recovery_needed" };
  if (lastNegative === horizon) return { status: "not_reached", horizonMonths: horizon };
  return { status: "reached", month: lastNegative + 1 };
}

// ── Uplift scenario selector (pure state logic) ─────────────────────────

export type UpliftPreset = "embac" | "custom" | "none";

export const EMBAC_BENCHMARK_UPLIFT_PERCENT = 17.5;

export interface UpliftState {
  preset: UpliftPreset;
  upliftPercent: number;
}

/** Selecting a preset button. "custom" keeps the current value editable. */
export function selectUpliftPreset(state: UpliftState, preset: UpliftPreset): UpliftState {
  if (preset === "embac") return { preset, upliftPercent: EMBAC_BENCHMARK_UPLIFT_PERCENT };
  if (preset === "none") return { preset, upliftPercent: 0 };
  return { preset: "custom", upliftPercent: state.upliftPercent };
}

/**
 * The user typed / dragged the uplift value. Any manual edit is the user's
 * own assumption, so it switches to "custom" — the EMBAC research badge must
 * never stay attached to a number the user changed.
 */
export function editUpliftValue(_state: UpliftState, value: number): UpliftState {
  return { preset: "custom", upliftPercent: value };
}
