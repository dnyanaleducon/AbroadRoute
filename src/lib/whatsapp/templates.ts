import "server-only";
import {
  isWhatsAppConfigured,
  sendWhatsAppTemplate,
  templateText,
  toWhatsAppNumber,
} from "@/lib/whatsapp/client";

// ============================================================
// WhatsApp notifications sent alongside the emails in
// src/lib/email/sendEmail.ts. Each needs a template with exactly this
// name, category and body, approved in Meta WhatsApp Manager
// (language: WHATSAPP_TEMPLATE_LANG, default "en"). A static "Visit
// website" button may be added to any of them; it needs no code here.
//
// Sent only when WHATSAPP_NOTIFICATIONS_ENABLED="true", so the switch
// can be flipped once the templates are approved.
// ============================================================

export const WHATSAPP_TEMPLATES = {
  leadReceived: {
    name: "abroadroute_lead_received",
    category: "UTILITY",
    body: "Hi {{1}}, thanks for your enquiry with AbroadRoute. An admission counsellor will contact you within 24 hours.",
  },
  inquirySent: {
    name: "abroadroute_inquiry_sent",
    category: "UTILITY",
    body: "Hi {{1}}, your inquiry was sent to {{2}} through AbroadRoute. They will contact you using the details you shared.",
  },
  universityNewInquiry: {
    name: "abroadroute_university_new_inquiry",
    category: "UTILITY",
    body: "New student inquiry for {{1}}: {{2}} asked about {{3}} through your AbroadRoute page. Open the University Portal to view and respond.",
  },
  courseDecision: {
    name: "abroadroute_course_decision",
    category: "UTILITY",
    body: "The course {{1}} for {{2}} was {{3}} on AbroadRoute. Note from our team: {{4}}. You can manage your courses in the University Portal.",
  },
  changeDecision: {
    name: "abroadroute_change_decision",
    category: "UTILITY",
    body: "Your request to change the {{1}} of {{2}} to \"{{3}}\" was {{4}}. Note from our team: {{5}}. You can view your profile in the University Portal.",
  },
  deadlineReminder: {
    name: "abroadroute_deadline_reminder",
    category: "UTILITY",
    body: "Reminder from AbroadRoute: the {{1}} deadline for {{2}} ({{3}} intake) is {{4}}, on {{5}}. Open the Deadline Tracker on AbroadRoute to see what to do next.",
  },
} as const;

export function isWhatsAppNotifyEnabled(): boolean {
  return (
    isWhatsAppConfigured() &&
    process.env.WHATSAPP_NOTIFICATIONS_ENABLED === "true"
  );
}

/**
 * Runs `send` when WhatsApp notifications are on; logs instead of
 * throwing, so a failed or unapproved template never fails the action
 * that triggered it.
 */
export async function notifyWhatsApp(
  label: string,
  send: () => Promise<unknown>,
): Promise<void> {
  if (!isWhatsAppNotifyEnabled()) return;
  try {
    await send();
  } catch (err) {
    console.error(`${label} failed:`, err);
  }
}

/** Sends a catalog template to `phone`; does nothing if it isn't a usable number. */
async function sendTemplate(
  template: keyof typeof WHATSAPP_TEMPLATES,
  phone: string | null | undefined,
  body: string[],
): Promise<string | null> {
  const to = toWhatsAppNumber(phone);
  if (!to) return null;
  return sendWhatsAppTemplate({
    to,
    name: WHATSAPP_TEMPLATES[template].name,
    body,
  });
}

const firstName = (fullName: string) =>
  templateText(fullName.trim().split(/\s+/)[0], "there");

// ---------- students ----------

export function sendLeadReceivedWhatsApp(phone: string, fullName: string) {
  return sendTemplate("leadReceived", phone, [firstName(fullName)]);
}

export function sendInquirySentWhatsApp(
  phone: string,
  fullName: string,
  universityName: string,
) {
  return sendTemplate("inquirySent", phone, [firstName(fullName), universityName]);
}

export function sendDeadlineReminderWhatsApp(
  phone: string,
  d: {
    what: string;
    universityName: string;
    intake: string;
    when: string;
    date: string;
  },
) {
  return sendTemplate("deadlineReminder", phone, [
    d.what,
    d.universityName,
    d.intake,
    d.when,
    d.date,
  ]);
}

// ---------- universities ----------

export function sendNewInquiryWhatsApp(
  phone: string,
  universityName: string,
  studentName: string,
  programName: string | null,
) {
  return sendTemplate("universityNewInquiry", phone, [
    universityName,
    studentName,
    programName || "admissions",
  ]);
}

export function sendCourseDecisionWhatsApp(
  phone: string,
  universityName: string,
  courseName: string,
  approved: boolean,
  adminNote: string | null,
) {
  return sendTemplate("courseDecision", phone, [
    courseName,
    universityName,
    approved ? "approved and is now live" : "not approved",
    templateText(adminNote, "none"),
  ]);
}

const CHANGE_FIELD_NAMES: Record<string, string> = {
  name: "university name",
  city: "city",
  country: "country",
  living_costs: "city living costs",
  other: "profile",
};

export function sendChangeDecisionWhatsApp(
  phone: string,
  universityName: string,
  change: {
    field: string;
    requestedValue: string;
    approved: boolean;
    adminNote: string | null;
  },
) {
  return sendTemplate("changeDecision", phone, [
    CHANGE_FIELD_NAMES[change.field] ?? "profile",
    universityName,
    change.requestedValue,
    change.approved ? "approved and applied" : "not approved",
    templateText(change.adminNote, "none"),
  ]);
}
