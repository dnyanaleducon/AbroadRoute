// Pure helpers for WhatsApp messages (no server-only import, so tests can load them).

/**
 * The number in the form WhatsApp expects (country code + number, digits
 * only), or null if it can't be one. A bare 10-digit Indian mobile (or one
 * with a leading 0) gets 91 in front; anything else must carry its
 * country code ("+44 20 …").
 */
export function toWhatsAppNumber(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = String(raw).trim();
  const digits = trimmed.replace(/\D/g, "");
  if (!trimmed.startsWith("+")) {
    if (/^[6-9]\d{9}$/.test(digits)) return `91${digits}`;
    if (/^0[6-9]\d{9}$/.test(digits)) return `91${digits.slice(1)}`;
  }
  return /^[1-9]\d{7,14}$/.test(digits) ? digits : null;
}

/**
 * A template variable as WhatsApp accepts it: no newlines or tabs, no
 * more than 4 spaces in a row, never empty, at most 1024 characters.
 */
export function templateText(value: string | null | undefined, fallback = "-"): string {
  const clean = String(value ?? "")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/ {2,}/g, " ")
    .trim()
    .slice(0, 1024);
  return clean || fallback;
}
