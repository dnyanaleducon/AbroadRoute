/**
 * Consent and agreement notices (DPDP). Shared by the forms that show them and the server routes
 * that record them, so what a person sees and what is stored are the same string.
 *
 * Each notice is also a row in public.consent_notices (supabase/migrations/0041_consent_ledger.sql)
 * and the database refuses a submission unless version, text and document match that row exactly.
 * To change wording: add a new version in a migration (and retire the old row), then change the
 * version and text here together. Never edit a published version's text in place.
 *
 * Purpose keys are stable identifiers stored in consent_events: never rename one, add a new key.
 */

export type ConsentNotice = {
  version: string;
  /** The checkbox wording exactly as shown. `{university}` is filled in when displayed. */
  text: string;
  /** The agreement body shown with the box, when there is one. */
  document?: string;
  /** What ticking the box authorises, one decision recorded per key. */
  purposes: string[];
  /** The box must be ticked (every purpose granted). */
  required: boolean;
};

export const LEAD_NOTICE: ConsentNotice = {
  version: "LEAD-2026-11-v1",
  text: "I agree to AbroadRoute's Terms and Conditions and Privacy Policy and consent to be contacted by AbroadRoute or its partner universities about my enquiry and related offers via WhatsApp, SMS, email or phone.",
  purposes: [
    "ENQUIRY_RESPONSE",
    "ABROADROUTE_OFFERS",
    "PARTNER_UNIVERSITY_CONTACT",
    "CHANNEL_WHATSAPP",
    "CHANNEL_SMS_EMAIL",
    "CHANNEL_PHONE",
  ],
  required: true,
};

export const SIGNUP_NOTICE: ConsentNotice = {
  version: "SIGNUP-2026-11-v1",
  text: "I agree to the Terms & Privacy Policy, consenting to academic data processing under the DPDP Act 2023.",
  purposes: ["ACCOUNT_SERVICES", "ACADEMIC_DATA_PROCESSING"],
  required: true,
};

export const SIGNUP_UPDATES_NOTICE: ConsentNotice = {
  version: "SIGNUP-UPDATES-2026-11-v1",
  text: "Send scholarship deadlines, intake alerts, and visa updates via WhatsApp (Optional).",
  purposes: ["WHATSAPP_UPDATES"],
  required: false,
};

/** The B2B agreement terms shown above the partner checkboxes, as [heading, body] pairs. */
export const B2B_MSA_HEADING = "Terms of B2B Lead Delivery & Data Protection:";
export const B2B_MSA_TERMS: [string, string][] = [
  [
    "1. 100% OTP Verification Guarantee:",
    "AbroadRoute guarantees that all leads dispatched to the Buyer have completed mandatory SMS/WhatsApp OTP mobile verification at the point of inquiry submission.",
  ],
  [
    "2. 24-Hour Dispute Resolution:",
    "If a student provided an unreachable phone number or is fundamentally mismatched with the buyer's targeting criteria, the Buyer may file a 1-click dispute within 72 hours. Approved disputes are 100% credited back to the Buyer's wallet within 24 hours.",
  ],
  [
    "3. Data Privacy & DPDP Compliance:",
    "In accordance with India's Digital Personal Data Protection (DPDP) Act, Buyer agrees to contact the student exclusively for international admissions advisory and shall not resell or distribute student data to unauthorized third parties.",
  ],
  [
    "4. Exclusivity & Fair Practice:",
    "Shared leads are distributed to a maximum of 3 verified consultants; Semi-Exclusive leads to a maximum of 2; Exclusive leads are dispatched exclusively to 1 buyer.",
  ],
];

export const B2B_MSA_NOTICE: ConsentNotice = {
  version: "B2B-MSA-2026-11-v1",
  text: "I have read and accept the AbroadRoute B2B Master Service Agreement and commercial terms.",
  document: [B2B_MSA_HEADING, ...B2B_MSA_TERMS.map(([h, b]) => `${h} ${b}`)].join("\n"),
  purposes: ["B2B_MSA"],
  required: true,
};

export const B2B_SLA_NOTICE: ConsentNotice = {
  version: "B2B-SLA-2026-11-v1",
  text: "I agree to the 24-Hour Lead Response SLA and DPDP compliant student data handling guidelines.",
  purposes: ["B2B_SLA"],
  required: true,
};

export const UNIVERSITY_CLAIM_NOTICE: ConsentNotice = {
  version: "UNIVERSITY-CLAIM-2026-11-v1",
  text: "I declare and confirm that I am an authorized representative of {university} empowered to manage course listings, student admissions inquiries, and partnership terms on AbroadRoute.",
  purposes: ["AUTHORISED_REPRESENTATIVE"],
  required: true,
};

/** Phrases in notice text that link to the policy they name. */
export const CONSENT_LINKS: Record<string, string> = {
  "Terms and Conditions": "/terms-of-service",
  Terms: "/terms-of-service",
  "Privacy Policy": "/privacy-policy",
  "DPDP Act 2023": "/dpdp-consent",
};

/** One decision per purpose of a notice: all granted when ticked, all denied when not. */
export function noticeDecisions(notice: ConsentNotice, ticked: boolean) {
  return notice.purposes.map((purpose) => ({
    purpose,
    action: ticked ? ("grant" as const) : ("deny" as const),
  }));
}

/** A fresh id for one form submission; reused on retry so the server never stores it twice. */
export function newSubmissionId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) =>
        (Number(c) ^ (Math.random() * 16) >> (Number(c) / 4)).toString(16),
      );
}
