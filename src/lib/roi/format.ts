/**
 * INR formatting for the EMBA ROI calculator. Formatting layer only — the
 * engine always works in raw rupees. Self-contained so it can be unit-tested
 * with `node --test`.
 */

const LAKH = 100_000;
const CRORE = 10_000_000;
const MINUS = "−"; // typographic minus, reads clearly next to ₹

function units(abs: number, unit: number): string {
  return (Math.round((abs * 100) / unit) / 100).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  });
}

/**
 * ₹ lakh / crore with up to 2 decimals. Handles negatives ("−₹3 Lakh").
 * `signed: true` prefixes "+" on positive values.
 */
export function formatInr(amount: number, opts: { signed?: boolean } = {}): string {
  const rounded = Math.round(amount);
  const abs = Math.abs(rounded);
  const sign = rounded < 0 ? MINUS : opts.signed && rounded > 0 ? "+" : "";
  let body: string;
  if (abs >= CRORE) body = `₹${units(abs, CRORE)} Cr`;
  else if (abs >= LAKH) body = `₹${units(abs, LAKH)} Lakh`;
  else body = `₹${abs.toLocaleString("en-IN")}`;
  return `${sign}${body}`;
}

/** Exact rupees with Indian digit grouping, e.g. ₹29,37,500. */
export function formatInrExact(amount: number): string {
  const rounded = Math.round(amount);
  const sign = rounded < 0 ? MINUS : "";
  return `${sign}₹${Math.abs(rounded).toLocaleString("en-IN")}`;
}

/** "10 yrs 9 mos" style duration from a month count. */
export function formatMonths(totalMonths: number): string {
  const y = Math.floor(totalMonths / 12);
  const m = totalMonths % 12;
  const parts: string[] = [];
  if (y > 0) parts.push(`${y} yr${y === 1 ? "" : "s"}`);
  if (m > 0 || y === 0) parts.push(`${m} mo${m === 1 ? "" : "s"}`);
  return parts.join(" ");
}

export function formatPercent(value: number): string {
  return `${value.toLocaleString("en-IN", { maximumFractionDigits: 2 })}%`;
}
