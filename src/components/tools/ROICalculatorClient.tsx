"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  TrendingUp,
  TrendingDown,
  Briefcase,
  Award,
  Clock,
  ChevronDown,
  ExternalLink,
  BookOpen,
  RotateCcw,
  SlidersHorizontal,
} from "lucide-react";
import { AIStar } from "@/components/ui/BrandSignatures";
import { useHomeModals } from "@/components/home/HomeClientContext";
import {
  calculateEmbaRoi,
  editUpliftValue,
  selectUpliftPreset,
  ILLUSTRATIVE_DEFAULTS,
  INPUT_LIMITS,
  type BreakEven,
  type PaymentSchedule,
  type UpliftPreset,
  type UpliftState,
  type YearSnapshot,
} from "@/lib/roi/embaRoi";
import { formatInr, formatInrExact, formatMonths, formatPercent } from "@/lib/roi/format";
import { RESEARCH_SOURCES, getSource } from "@/lib/roi/sources";

const EMBAC = getSource("embac-2025");

// Chart colours: validated with the dataviz palette checker on white
// (chroma, CVD separation and 3:1 contrast all pass).
const POSITIVE = "#00809A";
const NEGATIVE = "#B5701A";

export function ROICalculatorClient() {
  const homeModals = useHomeModals();
  const D = ILLUSTRATIVE_DEFAULTS;

  // ── Inputs (raw INR / percent / months) ──
  const [currentCtc, setCurrentCtc] = useState(D.currentCtc);
  const [uplift, setUplift] = useState<UpliftState>({
    preset: "embac",
    upliftPercent: D.upliftPercent,
  });
  const [programmeCost, setProgrammeCost] = useState(D.programmeCost);
  const [durationMonths, setDurationMonths] = useState(D.durationMonths);
  const [paymentSchedule, setPaymentSchedule] = useState<PaymentSchedule>(D.paymentSchedule);
  const [growthWithout, setGrowthWithout] = useState(D.growthWithoutPercent);
  const [growthAfter, setGrowthAfter] = useState(D.growthAfterPercent);
  const [additionalCosts, setAdditionalCosts] = useState(D.additionalCosts);
  const [lostEarnings, setLostEarnings] = useState(D.lostEarnings);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [methodologyOpen, setMethodologyOpen] = useState(false);
  const methodologyRef = useRef<HTMLDivElement>(null);

  // ── Single engine: every card, table row and chart bar reads from `r` ──
  const r = useMemo(
    () =>
      calculateEmbaRoi({
        currentCtc,
        upliftPercent: uplift.upliftPercent,
        durationMonths,
        programmeCost,
        additionalCosts,
        lostEarnings,
        paymentSchedule,
        growthWithoutPercent: growthWithout,
        growthAfterPercent: growthAfter,
      }),
    [
      currentCtc,
      uplift.upliftPercent,
      durationMonths,
      programmeCost,
      additionalCosts,
      lostEarnings,
      paymentSchedule,
      growthWithout,
      growthAfter,
    ],
  );

  const tableYears = [1, 3, 5, 10]
    .map((y) => r.years.find((s) => s.year === y))
    .filter((s): s is YearSnapshot => Boolean(s));

  const maxLostEarnings = Math.round((currentCtc * durationMonths) / 12);
  useEffect(() => {
    if (lostEarnings > maxLostEarnings) setLostEarnings(maxLostEarnings);
  }, [lostEarnings, maxLostEarnings]);

  const resetDefaults = () => {
    setCurrentCtc(D.currentCtc);
    setUplift({ preset: "embac", upliftPercent: D.upliftPercent });
    setProgrammeCost(D.programmeCost);
    setDurationMonths(D.durationMonths);
    setPaymentSchedule(D.paymentSchedule);
    setGrowthWithout(D.growthWithoutPercent);
    setGrowthAfter(D.growthAfterPercent);
    setAdditionalCosts(D.additionalCosts);
    setLostEarnings(D.lostEarnings);
  };

  const openMethodology = () => {
    setMethodologyOpen(true);
    requestAnimationFrame(() =>
      methodologyRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }),
    );
  };

  const breakEvenSummary = describeBreakEven(r.breakEven);
  const gainNegative = r.netGain < 0;

  return (
    <div className="min-h-screen bg-[#FDFCF7] pb-20 pt-8 sm:pt-12">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Header & Hero */}
        <div className="mb-8 text-center sm:text-left">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#D9CFB8] bg-[#F5EFE0] px-3.5 py-1 text-xs font-semibold text-[#1D5A6C]">
            <AIStar className="h-3.5 w-3.5 text-[#D89A3E]" />
            <span>Executive Career Analytics</span>
          </div>
          <h1 className="font-display text-3xl font-black text-[#103B47] sm:text-4xl lg:text-5xl">
            Executive MBA (EMBA) ROI & Career Gain Calculator
          </h1>
          <p className="mt-3 max-w-3xl text-xs sm:text-sm md:text-base leading-relaxed text-[#6B6B6B]">
            Compare two hypothetical gross salary paths, with and without an
            EMBA, over ten years. Every figure follows from the assumptions you
            set, shown in{" "}
            <span className="font-mono text-[#103B47] font-semibold">₹ Lakhs</span>.{" "}
            <span className="font-semibold text-[#103B47]">
              Gross CTC comparison (before tax and financing).
            </span>
          </p>
        </div>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* ── Left column: inputs ── */}
          <div className="rounded-2xl border border-[#D9CFB8] bg-white p-6 sm:p-8 shadow-xs lg:col-span-6 space-y-6">
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-base font-display font-bold text-[#103B47] flex items-center gap-2">
                <Briefcase className="h-4 w-4 text-[#D89A3E]" />
                <span>1. Your Salary & Uplift Scenario</span>
              </h2>
              <button
                type="button"
                onClick={resetDefaults}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#D9CFB8] px-2.5 py-1.5 text-[11px] font-semibold text-[#1D5A6C] hover:bg-[#F5EFE0] transition cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                Reset example
              </button>
            </div>

            <RangeField
              label="Current Annual Gross CTC (INR)"
              value={currentCtc}
              min={1_000_000}
              max={10_000_000}
              step={100_000}
              onChange={setCurrentCtc}
              display={formatInr(currentCtc)}
              ticks={["₹10 Lakhs", "₹55 Lakhs", "₹1.0 Crore"]}
            />

            {/* Uplift scenario selector */}
            <div>
              <p className="block text-xs font-mono font-bold uppercase tracking-wider text-[#103B47] mb-2">
                Salary uplift on completion
              </p>
              <div
                role="radiogroup"
                aria-label="Salary uplift scenario"
                className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs font-medium"
              >
                {(
                  [
                    ["embac", "EMBAC 2025 benchmark", `+${formatPercent(17.5)} illustration`],
                    ["custom", "Custom", "Your assumption"],
                    ["none", "No premium", "0% downside case"],
                  ] as [UpliftPreset, string, string][]
                ).map(([key, title, sub]) => (
                  <button
                    key={key}
                    type="button"
                    role="radio"
                    aria-checked={uplift.preset === key}
                    onClick={() => setUplift((s) => selectUpliftPreset(s, key))}
                    className={`min-h-[44px] p-3 rounded-xl border text-left transition cursor-pointer ${
                      uplift.preset === key
                        ? "border-[#D89A3E] bg-[#F5EFE0] text-[#103B47] ring-1 ring-[#D89A3E]"
                        : "border-[#D9CFB8] bg-[#FDFCF7] text-[#6B6B6B] hover:bg-[#F5EFE0]"
                    }`}
                  >
                    <p className="font-bold text-[#103B47]">{title}</p>
                    <p className="text-[11px] text-[#6B6B6B] font-mono mt-0.5">{sub}</p>
                  </button>
                ))}
              </div>

              <div className="mt-3 grid grid-cols-[1fr_auto] items-center gap-3">
                <input
                  type="range"
                  aria-label="One-time salary uplift percent"
                  min={-20}
                  max={100}
                  step={0.5}
                  value={clamp(uplift.upliftPercent, -20, 100)}
                  aria-valuetext={formatPercent(uplift.upliftPercent)}
                  onChange={(e) => setUplift((s) => editUpliftValue(s, Number(e.target.value)))}
                  className="w-full accent-[#1D5A6C] cursor-pointer h-2 bg-[#F5EFE0] rounded-lg"
                />
                <NumberField
                  label="Uplift %"
                  value={uplift.upliftPercent}
                  min={INPUT_LIMITS.upliftPercent.min}
                  max={INPUT_LIMITS.upliftPercent.max}
                  step={0.5}
                  suffix="%"
                  onCommit={(v) => setUplift((s) => editUpliftValue(s, v))}
                />
              </div>

              {/* Source badge sits directly beside the value it qualifies */}
              <div className="mt-2 rounded-lg border border-[#D9CFB8]/70 bg-[#FDFCF7] px-3 py-2 text-[11px] leading-relaxed text-[#6B6B6B]">
                {uplift.preset === "embac" ? (
                  <>
                    <span className="mr-1.5 inline-block rounded bg-[#A8CDBD]/30 px-1.5 py-0.5 font-mono font-bold text-[#103B47]">
                      Illustrative EMBAC 2025 survey benchmark
                    </span>
                    Average observed salary increase from programme start to
                    completion reported in the{" "}
                    <a
                      href={EMBAC.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-[#1D5A6C] underline underline-offset-2"
                    >
                      2025 EMBAC Student Exit Survey
                    </a>
                    . Respondents were primarily from US-based programmes. This
                    is not a causal estimate or an India-specific prediction.
                  </>
                ) : uplift.preset === "custom" ? (
                  <>
                    <span className="mr-1.5 inline-block rounded bg-[#F5EFE0] px-1.5 py-0.5 font-mono font-bold text-[#103B47]">
                      Your assumption
                    </span>
                    This uplift is your own input and is not taken from any
                    research source.
                  </>
                ) : (
                  <>
                    <span className="mr-1.5 inline-block rounded bg-[#F5EFE0] px-1.5 py-0.5 font-mono font-bold text-[#103B47]">
                      No-premium scenario
                    </span>
                    Assumes no salary change on completion. Use it as a
                    downside check.
                  </>
                )}
              </div>

              <p className="mt-2 text-[11px] text-[#6B6B6B]">
                Projected gross CTC in the first month after completion:{" "}
                <strong className="font-mono text-[#103B47]">
                  {formatInr(r.postCompletionAnnualCtc)}
                </strong>{" "}
                / year
              </p>
            </div>

            {/* Programme investment */}
            <div className="border-t border-[#D9CFB8]/60 pt-5 space-y-5">
              <h2 className="text-base font-display font-bold text-[#103B47] flex items-center gap-2">
                <Award className="h-4 w-4 text-[#D89A3E]" />
                <span>2. EMBA Programme Investment & Duration</span>
              </h2>

              <RangeField
                label="Programme Tuition & Fees"
                value={programmeCost}
                min={0}
                max={12_000_000}
                step={100_000}
                onChange={setProgrammeCost}
                display={formatInr(programmeCost)}
                ticks={["₹0", formatInr(6_000_000), formatInr(12_000_000)]}
              />

              <RangeField
                label="Programme Duration"
                value={durationMonths}
                min={INPUT_LIMITS.durationMonths.min}
                max={INPUT_LIMITS.durationMonths.max}
                step={1}
                onChange={setDurationMonths}
                display={`${durationMonths} months`}
                ticks={["6 months", "21 months", "36 months"]}
              />

              <div>
                <p className="block text-xs font-mono font-bold uppercase tracking-wider text-[#103B47] mb-2">
                  Cost payment timing
                </p>
                <div
                  role="radiogroup"
                  aria-label="Cost payment timing"
                  className="grid grid-cols-2 gap-2 text-xs font-medium"
                >
                  {(
                    [
                      ["upfront", "Upfront", "Paid in full at enrolment"],
                      ["instalments", "Across programme", `${durationMonths} equal monthly payments`],
                    ] as [PaymentSchedule, string, string][]
                  ).map(([key, title, sub]) => (
                    <button
                      key={key}
                      type="button"
                      role="radio"
                      aria-checked={paymentSchedule === key}
                      onClick={() => setPaymentSchedule(key)}
                      className={`min-h-[44px] p-3 rounded-xl border text-left transition cursor-pointer ${
                        paymentSchedule === key
                          ? "border-[#D89A3E] bg-[#F5EFE0] text-[#103B47] ring-1 ring-[#D89A3E]"
                          : "border-[#D9CFB8] bg-[#FDFCF7] text-[#6B6B6B] hover:bg-[#F5EFE0]"
                      }`}
                    >
                      <p className="font-bold text-[#103B47]">{title}</p>
                      <p className="text-[11px] text-[#6B6B6B] font-mono mt-0.5">{sub}</p>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Advanced assumptions */}
            <div className="border-t border-[#D9CFB8]/60 pt-4">
              <button
                type="button"
                aria-expanded={advancedOpen}
                aria-controls="roi-advanced"
                onClick={() => setAdvancedOpen((o) => !o)}
                className="flex w-full min-h-[44px] items-center justify-between text-left text-sm font-display font-bold text-[#103B47] cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <SlidersHorizontal className="h-4 w-4 text-[#D89A3E]" />
                  Advanced assumptions
                </span>
                <ChevronDown
                  className={`h-4 w-4 text-[#6B6B6B] transition ${advancedOpen ? "rotate-180" : ""}`}
                />
              </button>
              {advancedOpen && (
                <div id="roi-advanced" className="mt-4 space-y-5">
                  <p className="text-[11px] text-[#6B6B6B]">
                    Both growth rates start equal (0%) so neither path is
                    favoured by default. Change them only if you have a reason
                    to expect different career progression.
                  </p>
                  <RangeField
                    label="Annual salary growth without EMBA"
                    value={growthWithout}
                    min={INPUT_LIMITS.growthWithoutPercent.min}
                    max={20}
                    step={0.5}
                    onChange={setGrowthWithout}
                    display={formatPercent(growthWithout)}
                    ticks={["−10%", "5%", "20%"]}
                  />
                  <RangeField
                    label="Annual salary growth after EMBA"
                    value={growthAfter}
                    min={INPUT_LIMITS.growthAfterPercent.min}
                    max={20}
                    step={0.5}
                    onChange={setGrowthAfter}
                    display={formatPercent(growthAfter)}
                    ticks={["−10%", "5%", "20%"]}
                  />
                  <RangeField
                    label="Additional costs (travel, immersions, materials)"
                    value={additionalCosts}
                    min={0}
                    max={5_000_000}
                    step={50_000}
                    onChange={setAdditionalCosts}
                    display={formatInr(additionalCosts)}
                    ticks={["₹0", formatInr(2_500_000), formatInr(5_000_000)]}
                    hint="Paid on the same schedule as tuition."
                  />
                  <RangeField
                    label="Lost earnings during programme (total)"
                    value={Math.min(lostEarnings, maxLostEarnings)}
                    min={0}
                    max={maxLostEarnings}
                    step={50_000}
                    onChange={setLostEarnings}
                    display={formatInr(lostEarnings)}
                    ticks={["₹0", "", formatInr(maxLostEarnings)]}
                    hint="Gross salary you would forgo, e.g. unpaid leave. Spread evenly over the programme months and counted once."
                  />
                </div>
              )}
            </div>
          </div>

          {/* ── Right column: results ── */}
          <div className="space-y-6 lg:col-span-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4" aria-live="polite">
              {/* Investment Break-Even */}
              <div className="rounded-2xl border border-[#D9CFB8] bg-white p-6 shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono font-semibold uppercase tracking-wider text-[#6B6B6B]">
                    Investment Break-Even
                  </span>
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#F5EFE0] text-[#D89A3E]">
                    <Clock className="h-4 w-4" />
                  </span>
                </div>
                <div className="mt-3 flex items-baseline gap-1.5">
                  <span
                    className={`font-mono font-bold text-[#103B47] ${
                      breakEvenSummary.unit ? "text-3xl sm:text-4xl" : "text-xl sm:text-2xl"
                    }`}
                  >
                    {breakEvenSummary.headline}
                  </span>
                  {breakEvenSummary.unit && (
                    <span className="text-sm font-mono font-bold text-[#6B6B6B]">
                      {breakEvenSummary.unit}
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#6B6B6B] mt-1.5">{breakEvenSummary.detail}</p>
              </div>

              {/* 10-Year Net Financial Gain */}
              <div className="rounded-2xl border border-[#1D5A6C] bg-[#103B47] p-6 text-[#FDFCF7] shadow-xl">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono font-semibold uppercase tracking-wider text-[#A8CDBD]">
                    10-Year Net Financial Gain
                  </span>
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/10 text-[#EBC783]">
                    {gainNegative ? (
                      <TrendingDown className="h-4 w-4" />
                    ) : (
                      <TrendingUp className="h-4 w-4" />
                    )}
                  </span>
                </div>
                <div
                  className={`mt-3 text-3xl sm:text-4xl font-mono font-bold ${
                    gainNegative ? "text-[#F4B48A]" : "text-[#EBC783]"
                  }`}
                >
                  {formatInr(r.netGain, { signed: true })}
                </div>
                <p className="text-xs text-[#A8CDBD] mt-1.5">
                  {gainNegative
                    ? "Net shortfall: modelled extra gross earnings do not cover the investment within 10 years."
                    : "Cumulative extra gross earnings after all modelled costs, versus the no-EMBA path."}
                </p>
              </div>
            </div>

            <p className="text-[11px] leading-relaxed text-[#6B6B6B] -mt-2">
              *Illustrative projections based on selected assumptions and
              published management-education research. These are not guaranteed
              returns.{" "}
              <button
                type="button"
                onClick={openMethodology}
                className="font-semibold text-[#1D5A6C] underline underline-offset-2 cursor-pointer"
              >
                View methodology and sources
              </button>
            </p>

            {/* Chart + table */}
            <div className="rounded-2xl border border-[#D9CFB8] bg-white p-6 sm:p-8 shadow-xs overflow-hidden">
              <dl className="mb-6 grid grid-cols-2 sm:grid-cols-4 gap-3 text-[11px]">
                <KeyFigure label="Total modelled investment" value={formatInr(r.totalInvestment)} />
                <KeyFigure
                  label="Annual gross difference after completion"
                  value={formatInr(r.postCompletionAnnualDifference, { signed: true })}
                />
                <KeyFigure label="Completion" value={`Month ${durationMonths}`} />
                <KeyFigure
                  label="Simple payback after completion*"
                  value={
                    r.simplePaybackYearsAfterCompletion === null
                      ? "n/a"
                      : `${r.simplePaybackYearsAfterCompletion.toFixed(1)} yrs`
                  }
                />
              </dl>

              <h3 className="text-base font-display font-bold text-[#103B47] mb-1">
                Cumulative net position by year
              </h3>
              <p className="text-[11px] text-[#6B6B6B] mb-3">
                EMBA path minus no-EMBA path, after costs. Gross CTC, before tax and financing.
              </p>
              <NetPositionChart years={r.years} />

              <h3 className="mt-8 text-base font-display font-bold text-[#103B47] mb-1 flex items-center justify-between">
                <span>10-Year Earnings Trajectory Comparison</span>
                <span className="text-xs font-mono text-[#6B6B6B] font-normal">INR</span>
              </h3>
              <p className="text-[11px] text-[#6B6B6B] mb-3">
                All columns are <strong>cumulative</strong> gross CTC from enrolment
                to the end of each year (before tax and financing).
              </p>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#D9CFB8]/60 text-[10px] font-mono font-bold uppercase tracking-wider text-[#6B6B6B] bg-[#F5EFE0]/70">
                      <th scope="col" className="py-2.5 px-3">Horizon</th>
                      <th scope="col" className="py-2.5 px-3">Without EMBA (gross salary)</th>
                      <th scope="col" className="py-2.5 px-3 text-[#103B47]">
                        With EMBA (gross salary − costs)
                      </th>
                      <th scope="col" className="py-2.5 px-3 text-[#1D5A6C] font-bold">
                        Net position
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D9CFB8]/40 font-mono">
                    {tableYears.map((row) => (
                      <tr key={row.year} className="hover:bg-[#F5EFE0]/40 transition">
                        <th scope="row" className="py-3 px-3 font-bold text-[#103B47] text-left">
                          Year {row.year}
                        </th>
                        <td className="py-3 px-3 text-[#6B6B6B]">{formatInr(row.withoutEmba)}</td>
                        <td className="py-3 px-3 font-bold text-[#103B47]">
                          {formatInr(row.withEmbaNet)}
                        </td>
                        <td
                          className={`py-3 px-3 font-bold ${
                            row.netPosition < 0 ? "text-[#9A5A0E]" : "text-[#1D5A6C]"
                          }`}
                        >
                          {formatInr(row.netPosition, { signed: true })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-3 text-[10px] text-[#6B6B6B]">
                *Simple payback = total investment ÷ annual gross difference in the
                first post-completion month. It is a rough constant-difference
                estimate, separate from the month-by-month break-even above.
              </p>

              {/* Context-aware lead capture */}
              <div className="mt-6 pt-4 border-t border-[#D9CFB8]/60">
                <button
                  onClick={() =>
                    homeModals.openLeadModal(
                      `EMBA ROI Report - Break-even: ${breakEvenSummary.plain}, 10Y net (gross, illustrative): ${formatInr(r.netGain, { signed: true })}, Uplift: ${formatPercent(uplift.upliftPercent)} (${uplift.preset})`,
                    )
                  }
                  className="min-h-[44px] w-full flex items-center justify-center gap-2 rounded-xl bg-[#D89A3E] py-3.5 px-6 text-xs sm:text-sm font-bold text-[#103B47] shadow-md hover:bg-[#EBC783] transition cursor-pointer"
                >
                  <AIStar className="h-4 w-4" />
                  <span>Download Detailed Executive B-School ROI Dossier →</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* ── Methodology & sources ── */}
        <div
          ref={methodologyRef}
          id="methodology"
          className="mt-10 scroll-mt-24 rounded-2xl border border-[#D9CFB8] bg-white shadow-xs"
        >
          <button
            type="button"
            aria-expanded={methodologyOpen}
            aria-controls="roi-methodology-panel"
            onClick={() => setMethodologyOpen((o) => !o)}
            className="flex w-full min-h-[44px] items-center justify-between gap-3 p-6 sm:px-8 text-left cursor-pointer"
          >
            <span className="flex items-center gap-2 text-base font-display font-bold text-[#103B47]">
              <BookOpen className="h-4 w-4 text-[#D89A3E]" />
              Methodology, assumptions & research sources
            </span>
            <ChevronDown
              className={`h-4 w-4 shrink-0 text-[#6B6B6B] transition ${methodologyOpen ? "rotate-180" : ""}`}
            />
          </button>

          {methodologyOpen && (
            <div
              id="roi-methodology-panel"
              className="border-t border-[#D9CFB8]/60 p-6 sm:p-8 space-y-6 text-xs sm:text-sm leading-relaxed text-[#4A4A4A]"
            >
              <section className="space-y-3">
                <h3 className="font-display font-bold text-[#103B47]">What the research says</h3>
                <p>
                  EMBAC&rsquo;s 2025 Student Exit Survey reported a 17.5% average
                  observed salary increase among surveyed EMBA graduates between
                  programme start and completion, primarily based in the United
                  States. This does not establish a causal or India-specific
                  salary premium. The survey also reported that 40% of
                  respondents received a promotion during the programme. That is
                  context only and is not modelled as your personal probability.
                </p>
                <p>
                  GMAC&rsquo;s Corporate Recruiters Survey 2026 and the Financial
                  Times Executive MBA Ranking 2026 provide wider employer and
                  alumni context. They do not validate any individual&rsquo;s
                  projected salary or break-even date.
                </p>
              </section>

              <section className="space-y-3">
                <h3 className="font-display font-bold text-[#103B47]">How the calculator works</h3>
                <p>
                  The calculator compares hypothetical gross salary trajectories
                  with and without an EMBA and subtracts modelled investment and
                  lost earnings. Results vary with costs, duration, career
                  progression and assumptions. Taxes and financing are excluded.
                  Actual outcomes depend on institution, location, experience,
                  economy and individual career factors.
                </p>
                <ul className="list-disc pl-5 space-y-1.5">
                  <li>
                    <strong>Current salary</strong>: your annual gross CTC today,
                    accrued monthly (one-twelfth at the end of each month).
                  </li>
                  <li>
                    <strong>Baseline growth</strong>: annual growth on the no-EMBA
                    path, compounded monthly.
                  </li>
                  <li>
                    <strong>Programme duration</strong>: you keep earning your
                    baseline salary while studying, less any lost earnings you
                    enter. The uplift starts in the first month after completion.
                  </li>
                  <li>
                    <strong>One-time uplift</strong>: applied once, on completion,
                    to the salary you would have had in that month without the EMBA.
                  </li>
                  <li>
                    <strong>Post-EMBA growth</strong>: annual growth on the EMBA
                    path after completion. Both growth rates default to 0% so
                    neither path is favoured.
                  </li>
                  <li>
                    <strong>Investment and costs</strong>: tuition plus additional
                    costs, paid either upfront at enrolment (month 0) or in equal
                    monthly instalments across the programme. Instalments always
                    sum exactly to the total. Lost earnings are counted once.
                  </li>
                  <li>
                    <strong>Cumulative monthly incremental cash flow</strong>: each
                    month adds (EMBA-path salary − baseline salary − costs paid).
                    The 10-year net financial gain is the balance after month 120
                    and can be negative.
                  </li>
                  <li>
                    <strong>Break-even</strong>: the first month after the
                    cumulative balance was last negative, if the balance is
                    non-negative at month 120. Otherwise it shows &ldquo;Not
                    reached within 10 years&rdquo;. If the balance never goes
                    negative, no investment recovery is required.
                  </li>
                </ul>
                <pre className="overflow-x-auto rounded-lg bg-[#F5EFE0]/70 p-3 text-[11px] font-mono text-[#103B47]">
{`B[m]  = (S0/12) × (1+G0)^((m−1)/12)                m = 1…120
E[m]  = B[m] − lost earnings[m]                   m ≤ D
E[m]  = B[D+1] × (1+U) × (1+G1)^((m−D−1)/12)      m > D
CF[0] = −upfront costs
CF[m] = E[m] − B[m] − costs paid[m]
Cumulative[m] = Cumulative[m−1] + CF[m]
10-year net gain = Cumulative[120]`}
                </pre>
                <p className="text-[11px] text-[#6B6B6B]">
                  Worked check: ₹25 Lakh CTC, ₹38 Lakh paid upfront, 24 months,
                  17.5% uplift and 0% growth give a post-completion CTC of{" "}
                  {formatInrExact(2_937_500)}, an annual difference of{" "}
                  {formatInrExact(437_500)}, a 10-year net gain of −₹3 Lakh, and
                  break-even not reached within 10 years. The defaults are an
                  illustrative example, not research estimates.
                </p>
              </section>

              <section className="space-y-3">
                <h3 className="font-display font-bold text-[#103B47]">Research sources</h3>
                <ol className="space-y-4">
                  {RESEARCH_SOURCES.map((s) => (
                    <li
                      key={s.id}
                      className="rounded-xl border border-[#D9CFB8]/70 bg-[#FDFCF7] p-4"
                    >
                      <p className="font-semibold text-[#103B47]">
                        {s.organisation}. <em>{s.study}</em> ({s.year}).
                      </p>
                      <a
                        href={s.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-1 inline-flex items-center gap-1 break-all text-[11px] font-mono text-[#1D5A6C] underline underline-offset-2"
                      >
                        {s.url}
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      </a>
                      <dl className="mt-3 grid gap-2 text-[11px] sm:text-xs">
                        <div>
                          <dt className="font-semibold text-[#103B47]">Finding</dt>
                          <dd>{s.verifiedFinding}</dd>
                        </div>
                        <div>
                          <dt className="font-semibold text-[#103B47]">Limitations</dt>
                          <dd>{s.limitations}</dd>
                        </div>
                        <div>
                          <dt className="font-semibold text-[#103B47]">How it is used here</dt>
                          <dd>{s.permittedUse}</dd>
                        </div>
                        <div className="text-[#6B6B6B]">
                          Last reviewed {s.lastReviewed}
                          {s.verificationNote ? `. ${s.verificationNote}` : "."}
                        </div>
                      </dl>
                    </li>
                  ))}
                </ol>
                <p className="text-[11px] text-[#6B6B6B]">
                  Sources are cited for transparency only. No endorsement by, or
                  affiliation with, any of these organisations is implied.
                </p>
              </section>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Helpers ─────────────────────────────────────────────────────────────

function clamp(v: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, v));
}

function describeBreakEven(b: BreakEven): {
  headline: string;
  unit?: string;
  detail: string;
  plain: string;
} {
  if (b.status === "reached") {
    const years = (b.month / 12).toFixed(1);
    return {
      headline: years,
      unit: "Years",
      detail: `Cumulative balance recovers in month ${b.month} after enrolment (${formatMonths(b.month)}).`,
      plain: `month ${b.month} (${years} yrs from enrolment)`,
    };
  }
  if (b.status === "not_reached") {
    return {
      headline: "Not reached",
      detail: "Not reached within 10 years under these assumptions.",
      plain: "Not reached within 10 years",
    };
  }
  return {
    headline: "No recovery required",
    detail: "The modelled cumulative balance never falls below zero.",
    plain: "No investment recovery required",
  };
}

function KeyFigure({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-[#D9CFB8]/60 bg-[#FDFCF7] p-2.5">
      <dt className="text-[10px] leading-tight text-[#6B6B6B]">{label}</dt>
      <dd className="mt-1 font-mono text-sm font-bold text-[#103B47]">{value}</dd>
    </div>
  );
}

function RangeField(props: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  display: string;
  ticks: [string, string, string];
  hint?: string;
}) {
  const id = useId();
  return (
    <div>
      <div className="flex justify-between items-center gap-3 text-xs font-semibold mb-2">
        <label htmlFor={id} className="text-[#103B47]">
          {props.label}
        </label>
        <span className="shrink-0 text-[#103B47] text-sm font-mono font-bold bg-[#F5EFE0] border border-[#D9CFB8]/70 px-2.5 py-1 rounded-md">
          {props.display}
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={props.min}
        max={props.max}
        step={props.step}
        value={props.value}
        aria-valuetext={props.display}
        onChange={(e) => props.onChange(Number(e.target.value))}
        className="w-full accent-[#1D5A6C] cursor-pointer h-2 bg-[#F5EFE0] rounded-lg"
      />
      <div className="flex justify-between text-[11px] font-mono text-[#6B6B6B] mt-1">
        {props.ticks.map((t, i) => (
          <span key={i}>{t}</span>
        ))}
      </div>
      {props.hint && <p className="mt-1 text-[11px] text-[#6B6B6B]">{props.hint}</p>}
    </div>
  );
}

function NumberField(props: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  suffix?: string;
  onCommit: (v: number) => void;
}) {
  const [draft, setDraft] = useState(String(props.value));
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!focused) setDraft(String(props.value));
  }, [props.value, focused]);

  return (
    <label className="flex items-center gap-1 rounded-md border border-[#D9CFB8] bg-[#F5EFE0] px-2 py-1">
      <span className="sr-only">{props.label}</span>
      <input
        type="number"
        inputMode="decimal"
        min={props.min}
        max={props.max}
        step={props.step}
        value={draft}
        onFocus={() => setFocused(true)}
        onChange={(e) => {
          setDraft(e.target.value);
          const v = Number(e.target.value);
          if (e.target.value.trim() !== "" && Number.isFinite(v) && v >= props.min && v <= props.max) {
            props.onCommit(v);
          }
        }}
        onBlur={() => {
          setFocused(false);
          const v = Number(draft);
          const next = Number.isFinite(v) && draft.trim() !== "" ? clamp(v, props.min, props.max) : props.value;
          if (next !== props.value) props.onCommit(next);
          setDraft(String(next));
        }}
        className="w-16 bg-transparent text-right text-sm font-mono font-bold text-[#103B47] outline-none"
      />
      {props.suffix && <span className="text-sm font-mono font-bold text-[#103B47]">{props.suffix}</span>}
    </label>
  );
}

/** Bars of the cumulative net position at the end of each year (same engine output as the table). */
function NetPositionChart({ years }: { years: YearSnapshot[] }) {
  const [active, setActive] = useState<number | null>(null);
  const W = 600;
  const H = 220;
  const padL = 8;
  const padR = 8;
  const padT = 16;
  const padB = 28;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const values = years.map((y) => y.netPosition);
  const maxV = Math.max(0, ...values);
  const minV = Math.min(0, ...values);
  const span = maxV - minV || 1;
  const yOf = (v: number) => padT + ((maxV - v) / span) * plotH;
  const zeroY = yOf(0);
  const slot = plotW / Math.max(1, years.length);
  const barW = Math.min(36, slot - 8);
  const shown = years.find((y) => y.year === active) ?? years[years.length - 1];

  return (
    <figure>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-3 text-[#6B6B6B]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: POSITIVE }} />
            Ahead of no-EMBA path
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: NEGATIVE }} />
            Investment not yet recovered
          </span>
        </div>
        {shown && (
          <p className="font-mono text-[#103B47]" aria-live="polite">
            Year {shown.year}: <strong>{formatInr(shown.netPosition, { signed: true })}</strong>
          </p>
        )}
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-auto"
        role="img"
        aria-label={`Cumulative net position by year: ${years
          .map((y) => `year ${y.year} ${formatInr(y.netPosition, { signed: true })}`)
          .join(", ")}`}
        onMouseLeave={() => setActive(null)}
      >
        <line x1={padL} x2={W - padR} y1={zeroY} y2={zeroY} stroke="#B9B2A3" strokeWidth={1} />
        <text x={W - padR} y={zeroY - 4} textAnchor="end" fontSize={10} fill="#6B6B6B">
          ₹0
        </text>
        {years.map((y, i) => {
          const cx = padL + slot * i + slot / 2;
          const x = cx - barW / 2;
          const top = yOf(Math.max(0, y.netPosition));
          const bottom = yOf(Math.min(0, y.netPosition));
          const h = Math.max(1, bottom - top);
          const positive = y.netPosition >= 0;
          const rr = Math.min(4, h, barW / 2);
          // Rounded data end away from the zero baseline.
          const d = positive
            ? `M${x},${bottom} V${top + rr} Q${x},${top} ${x + rr},${top} H${x + barW - rr} Q${x + barW},${top} ${x + barW},${top + rr} V${bottom} Z`
            : `M${x},${top} V${bottom - rr} Q${x},${bottom} ${x + rr},${bottom} H${x + barW - rr} Q${x + barW},${bottom} ${x + barW},${bottom - rr} V${top} Z`;
          const isActive = active === y.year;
          return (
            <g key={y.year}>
              <path
                d={d}
                fill={positive ? POSITIVE : NEGATIVE}
                opacity={active === null || isActive ? 1 : 0.45}
              />
              {/* Hit target larger than the mark; keyboard focusable */}
              <rect
                x={padL + slot * i}
                y={padT}
                width={slot}
                height={plotH}
                fill="transparent"
                tabIndex={0}
                role="button"
                aria-label={`Year ${y.year}: ${formatInr(y.netPosition, { signed: true })}`}
                onMouseEnter={() => setActive(y.year)}
                onFocus={() => setActive(y.year)}
                onBlur={() => setActive(null)}
                className="cursor-pointer outline-none focus:stroke-[#103B47]"
              />
              <text x={cx} y={H - 8} textAnchor="middle" fontSize={11} fill="#6B6B6B">
                Y{y.year}
              </text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}
