import "server-only";
import { isIP } from "node:net";
import { supabaseAdmin } from "@/lib/supabase/server";
import { noticeDecisions, type ConsentNotice } from "@/lib/consent/notices";

/**
 * Recording consent (DPDP), the capture layer of the Distance MBA College ledger:
 * supabase/migrations/0041_consent_ledger.sql. Every decision is stored server-side with the
 * database clock, the visitor's IP and the header it came from, user agent, the browser's
 * submission id, Vercel's request id and how the person was verified, append-only and
 * hash-chained.
 */

export type IpSource = "vercel_forwarded_for" | "x_forwarded_for" | "x_real_ip" | "unavailable";
export type Verification = "none" | "whatsapp_otp" | "email_otp" | "signed_in_confirmed_email";

/** Headers in order of trust. On Vercel, x-vercel-forwarded-for is set by Vercel's edge and cannot come from the visitor. */
const IP_HEADERS: [string, IpSource][] = [
  ["x-vercel-forwarded-for", "vercel_forwarded_for"],
  ["x-forwarded-for", "x_forwarded_for"],
  ["x-real-ip", "x_real_ip"],
];

/**
 * The visitor's IP address and the header it came from, read from request headers only (never
 * from the form). The first address of the first header present is taken, and only if it is a
 * valid IPv4 / IPv6 address; otherwise the IP is null with source "unavailable".
 * If a proxy or CDN is ever put in front of Vercel, review this order: x-forwarded-for can then
 * carry addresses the visitor chose.
 */
export function clientIpInfo(req: Request): { ip: string | null; source: IpSource } {
  for (const [header, source] of IP_HEADERS) {
    const value = req.headers.get(header);
    if (!value) continue;
    const ip = value.split(",")[0].trim();
    return isIP(ip) ? { ip, source } : { ip: null, source: "unavailable" };
  }
  return { ip: null, source: "unavailable" };
}

export type ConsentMeta = {
  ip: string | null;
  ip_source: IpSource;
  user_agent: string | null;
  request_id: string | null;
  verification: Verification;
};

/** Where and how a request was made, for every consent event it records. */
export function consentMeta(req: Request, verification: Verification): ConsentMeta {
  const { ip, source } = clientIpInfo(req);
  return {
    ip,
    ip_source: source,
    user_agent: req.headers.get("user-agent")?.slice(0, 500) ?? null,
    // Vercel's id for the request (also in its logs), to correlate a consent event with platform logs
    request_id: req.headers.get("x-vercel-id")?.slice(0, 120) ?? null,
    verification,
  };
}

export const isUuid = (v: unknown): v is string =>
  typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

/** The notice as the database checks it: version, exact wording and agreement body. */
const noticeRef = (n: ConsentNotice) => ({
  version: n.version,
  text: n.text,
  ...(n.document ? { document: n.document } : {}),
});

/** Logs the reason a consent write failed, pointing at the migration when it is the cause. */
function explain(context: string, error: { message: string; hint?: string; code?: string }) {
  if (error.hint === "missing_columns" || error.code === "PGRST202" || /consent_|record_consent|submit_lead_with_consent/.test(error.message)) {
    console.error(`${context}: run supabase/migrations/0041_consent_ledger.sql (and any earlier pending ones)`, error.message);
  } else {
    console.error(`${context}:`, error.message, error.hint ?? "");
  }
}

/**
 * Saves a lead and one consent event per purpose of the lead notice in one database
 * transaction: both are stored or neither is. A repeat of the same submission_id returns the
 * original lead with duplicate = true.
 */
export async function submitLeadWithConsent(
  lead: Record<string, unknown>,
  notice: ConsentNotice,
  meta: ConsentMeta,
): Promise<{ lead_id: string; duplicate: boolean }> {
  const { data, error } = await supabaseAdmin.rpc("submit_lead_with_consent", {
    p_lead: { ...lead, consent_notice_version: notice.version, ip: meta.ip, ip_source: meta.ip_source, user_agent: meta.user_agent },
    p_notice: noticeRef(notice),
    p_events: noticeDecisions(notice, true),
    p_meta: meta,
  });
  if (error) {
    explain("Lead not saved", error);
    throw new Error("consent_write_failed");
  }
  return data as { lead_id: string; duplicate: boolean };
}

export type ConsentSubject = {
  type: "account" | "buyer" | "university_claim";
  id: string;
  phone?: string | null;
  email?: string | null;
  actor: "student" | "partner" | "university";
  source: "signup" | "partner_onboarding" | "university_claim";
  formSource?: string | null;
  submissionId?: string | null;
  /** Extra facts the decision depends on, e.g. the university a claim declaration names. */
  context?: Record<string, unknown>;
};

/**
 * Records the decisions on one or more notices for an account, partner or claim, all or
 * nothing. `ticked` per notice: a required notice must be ticked (the database refuses
 * otherwise); an optional one records grant or deny.
 */
export async function recordConsent(
  subject: ConsentSubject,
  decisions: { notice: ConsentNotice; ticked: boolean }[],
  meta: ConsentMeta,
): Promise<void> {
  const { error } = await supabaseAdmin.rpc("record_consent", {
    p_subject: {
      type: subject.type,
      id: subject.id,
      phone: subject.phone ?? null,
      email: subject.email?.trim().toLowerCase() ?? null,
      actor: subject.actor,
      source: subject.source,
      form_source: subject.formSource ?? null,
      submission_id: isUuid(subject.submissionId) ? subject.submissionId : null,
      context: subject.context ?? {},
    },
    p_decisions: decisions.map(({ notice, ticked }) => ({
      notice: noticeRef(notice),
      events: noticeDecisions(notice, ticked),
    })),
    p_meta: meta,
  });
  if (error) {
    explain(`Consent not recorded (${subject.source})`, error);
    throw new Error("consent_write_failed");
  }
}
