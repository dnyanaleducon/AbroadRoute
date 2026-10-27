// ============================================================
// Student accounts registered with a WhatsApp number instead of an email.
//
// Supabase Auth still needs an email for password sign-in (phone sign-in
// would need an SMS provider configured in Supabase), so each such
// account gets an internal placeholder address derived from the number.
// It is never shown to the user or used as a contact address.
// ============================================================

const PHONE_ACCOUNT_DOMAIN = "wa.abroadroute.invalid";

/**
 * The 10-digit Indian mobile number in `input` ("98765 43210",
 * "+91-9876543210", "09876543210"), or null if it isn't one.
 */
export function normalizeIndianMobile(input: string): string | null {
  const digits = String(input || "").replace(/\D/g, "");
  const local =
    digits.length === 12 && digits.startsWith("91")
      ? digits.slice(2)
      : digits.length === 11 && digits.startsWith("0")
        ? digits.slice(1)
        : digits;
  return /^[6-9]\d{9}$/.test(local) ? local : null;
}

/** The internal sign-in email for the account with this 10-digit number. */
export function phoneAccountEmail(mobile10: string): string {
  return `91${mobile10}@${PHONE_ACCOUNT_DOMAIN}`;
}

/** Key for sign-up codes in the shared OTP store. */
export function signupOtpKey(mobile10: string): string {
  return `signup-wa::91${mobile10}`;
}

/** Key for password-reset codes in the shared OTP store. */
export function resetOtpKey(mobile10: string): string {
  return `reset-wa::91${mobile10}`;
}

export function isPhoneAccountEmail(email?: string | null): boolean {
  return Boolean(email?.toLowerCase().endsWith(`@${PHONE_ACCOUNT_DOMAIN}`));
}

/** The user's real email, or "" for a WhatsApp-number account. */
export function contactEmail(email?: string | null): string {
  return email && !isPhoneAccountEmail(email) ? email : "";
}
