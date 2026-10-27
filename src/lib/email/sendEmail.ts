// ============================================================
// Transactional email through Resend's REST API (no SDK needed).
// Requires RESEND_API_KEY and EMAIL_FROM, e.g.
//   EMAIL_FROM="AbroadRoute <no-reply@yourdomain.com>"
// The sender's domain must be verified in the Resend dashboard.
// ============================================================

import { supabaseAdmin } from "@/lib/supabase/server";

export function isEmailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

export async function sendEmail(options: {
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<void> {
  if (!isEmailConfigured()) {
    throw new Error("Email delivery is not configured.");
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM,
      to: [options.to],
      subject: options.subject,
      html: options.html,
      text: options.text,
    }),
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`Resend error ${res.status}: ${detail}`);
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export async function sendClaimVerificationCode(
  to: string,
  universityName: string,
  code: string,
  expiresInMinutes: number,
): Promise<void> {
  const uni = escapeHtml(universityName);
  await sendEmail({
    to,
    subject: `${code} is your AbroadRoute verification code`,
    text:
      `Your verification code for claiming ${universityName} on AbroadRoute is ${code}.\n\n` +
      `It expires in ${expiresInMinutes} minutes. If you didn't request this, you can ignore this email.`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;color:#103B47">
        <h2 style="margin:0 0 12px">Verify your university claim</h2>
        <p style="font-size:14px;line-height:1.5">
          Use this code to confirm your request to claim <strong>${uni}</strong> on AbroadRoute:
        </p>
        <p style="font-size:32px;font-weight:bold;letter-spacing:8px;margin:20px 0;font-family:monospace">${code}</p>
        <p style="font-size:12px;color:#6B6B6B;line-height:1.5">
          This code expires in ${expiresInMinutes} minutes. If you didn't request it, you can ignore this email.
        </p>
      </div>`,
  });
}

// ------------------------------------------------------------
// Notifications. Best effort: callers use notify() so a failed or
// unconfigured email never fails the action that triggered it.
// ------------------------------------------------------------

/** Runs `send` when email is configured; logs instead of throwing. */
export async function notify(
  label: string,
  send: () => Promise<void>,
): Promise<void> {
  if (!isEmailConfigured()) return;
  try {
    await send();
  } catch (err) {
    console.error(`${label} failed:`, err);
  }
}

const siteUrl = () =>
  (process.env.NEXT_PUBLIC_APP_URL || "https://abroadroute.com").replace(/\/$/, "");

/** Where to email a university: its owner's login, else its official address. */
export async function universityContactEmail(
  universityId: string,
): Promise<{ email: string; universityName: string } | null> {
  const { data: uni } = await supabaseAdmin
    .from("universities")
    .select("name, claimed_by_user_id, official_email_address")
    .eq("id", universityId)
    .maybeSingle();
  if (!uni) return null;

  let email: string | null = null;
  if (uni.claimed_by_user_id) {
    const { data } = await supabaseAdmin.auth.admin.getUserById(
      uni.claimed_by_user_id,
    );
    email = data?.user?.email ?? null;
  }
  email = email || uni.official_email_address || null;
  return email ? { email, universityName: uni.name } : null;
}

// Shared layout: heading, paragraphs (already escaped HTML), optional button
function layout(heading: string, paragraphs: string[], button?: { label: string; href: string }) {
  const body = paragraphs
    .map((p) => `<p style="font-size:14px;line-height:1.5">${p}</p>`)
    .join("");
  const cta = button
    ? `<p style="margin:20px 0"><a href="${button.href}" style="background:#103B47;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:bold;font-size:14px">${escapeHtml(button.label)}</a></p>`
    : "";
  return `
      <div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;color:#103B47">
        <h2 style="margin:0 0 12px">${escapeHtml(heading)}</h2>
        ${body}${cta}
        <p style="font-size:12px;color:#6B6B6B;line-height:1.5">AbroadRoute</p>
      </div>`;
}

export async function sendClaimReceived(
  to: string,
  applicantName: string,
  universityName: string,
): Promise<void> {
  await sendEmail({
    to,
    subject: `We received your claim for ${universityName}`,
    text:
      `Hi ${applicantName},\n\nThanks for claiming ${universityName} on AbroadRoute. ` +
      `Our team will review your request and email you once it's decided.`,
    html: layout("Claim received", [
      `Hi ${escapeHtml(applicantName)},`,
      `Thanks for claiming <strong>${escapeHtml(universityName)}</strong> on AbroadRoute. Our team will review your request and email you once it's decided.`,
    ]),
  });
}

export async function sendClaimDecision(
  to: string,
  applicantName: string,
  universityName: string,
  approved: boolean,
  reason: string | null = null,
): Promise<void> {
  const portal = `${siteUrl()}/portal/university`;
  const reasonText = reason ? `\n\nReason: ${reason}` : "";
  await sendEmail({
    to,
    subject: approved
      ? `Your claim for ${universityName} is approved`
      : `Update on your claim for ${universityName}`,
    text: approved
      ? `Hi ${applicantName},\n\nYour claim for ${universityName} is approved. Sign in to manage your profile: ${portal}`
      : `Hi ${applicantName},\n\nWe couldn't approve your claim for ${universityName}.${reasonText}\n\nYou can submit a new claim with updated details, or contact us if you think this is a mistake.`,
    html: approved
      ? layout(
          "Claim approved",
          [
            `Hi ${escapeHtml(applicantName)},`,
            `Your claim for <strong>${escapeHtml(universityName)}</strong> is approved. You can now manage its profile, programs, courses and student inquiries.`,
          ],
          { label: "Open University Portal", href: portal },
        )
      : layout("Claim not approved", [
          `Hi ${escapeHtml(applicantName)},`,
          `We couldn't approve your claim for <strong>${escapeHtml(universityName)}</strong>.`,
          ...(reason ? [`<strong>Reason:</strong> ${escapeHtml(reason)}`] : []),
          `You can submit a new claim with updated details, or contact us if you think this is a mistake.`,
        ]),
  });
}

export async function sendNewInquiryToUniversity(
  to: string,
  universityName: string,
  studentName: string,
  programName: string | null,
): Promise<void> {
  const portal = `${siteUrl()}/portal/university`;
  const about = programName ? ` about ${programName}` : "";
  await sendEmail({
    to,
    subject: `New student inquiry for ${universityName}`,
    text: `${studentName} sent an inquiry${about} through your AbroadRoute page. View it in your portal: ${portal}`,
    html: layout(
      "New student inquiry",
      [
        `<strong>${escapeHtml(studentName)}</strong> sent an inquiry${escapeHtml(about)} through the ${escapeHtml(universityName)} page on AbroadRoute.`,
      ],
      { label: "View Inquiry", href: portal },
    ),
  });
}

export async function sendInquiryConfirmation(
  to: string,
  studentName: string,
  universityName: string,
): Promise<void> {
  await sendEmail({
    to,
    subject: `Your inquiry to ${universityName} was sent`,
    text: `Hi ${studentName},\n\nYour inquiry was sent to ${universityName}. They will contact you using the details you shared.`,
    html: layout("Inquiry sent", [
      `Hi ${escapeHtml(studentName)},`,
      `Your inquiry was sent to <strong>${escapeHtml(universityName)}</strong>. They will contact you using the details you shared.`,
    ]),
  });
}

export async function sendTeamInvite(
  to: string,
  universityName: string,
  inviterEmail: string | null,
): Promise<void> {
  const portal = `${siteUrl()}/portal/university`;
  const by = inviterEmail ? ` by ${inviterEmail}` : "";
  await sendEmail({
    to,
    subject: `You're invited to manage ${universityName} on AbroadRoute`,
    text:
      `You were invited${by} to help manage ${universityName} on AbroadRoute.\n\n` +
      `Sign in or create an account with this email address (${to}) and confirm it, then open the University Portal: ${portal}`,
    html: layout(
      "You're invited",
      [
        `You were invited${escapeHtml(by)} to help manage <strong>${escapeHtml(universityName)}</strong> on AbroadRoute.`,
        `Sign in or create an account with this email address (<strong>${escapeHtml(to)}</strong>) and confirm it. The portal will open for you automatically.`,
      ],
      { label: "Open University Portal", href: portal },
    ),
  });
}

const CHANGE_FIELD_NAMES: Record<string, string> = {
  name: "university name",
  city: "city",
  country: "country",
  living_costs: "city living costs",
  other: "profile",
};

export async function sendChangeRequestDecision(
  to: string,
  universityName: string,
  change: {
    field: string;
    requestedValue: string;
    approved: boolean;
    adminNote: string | null;
  },
): Promise<void> {
  const portal = `${siteUrl()}/portal/university`;
  const what = CHANGE_FIELD_NAMES[change.field] ?? "profile";
  const outcome = change.approved ? "approved and applied" : "not approved";
  await sendEmail({
    to,
    subject: `Your ${what} change request was ${change.approved ? "approved" : "not approved"}`,
    text:
      `Your request to change the ${what} of ${universityName} to "${change.requestedValue}" was ${outcome}.` +
      (change.adminNote ? `\n\nNote from our team: ${change.adminNote}` : "") +
      `\n\nView your profile: ${portal}`,
    html: layout(
      change.approved ? "Change approved" : "Change not approved",
      [
        `Your request to change the ${escapeHtml(what)} of <strong>${escapeHtml(universityName)}</strong> to <strong>${escapeHtml(change.requestedValue)}</strong> was ${outcome}.`,
        ...(change.adminNote
          ? [`Note from our team: ${escapeHtml(change.adminNote)}`]
          : []),
      ],
      { label: "Open University Portal", href: portal },
    ),
  });
}

export async function sendCourseDecision(
  to: string,
  universityName: string,
  courseName: string,
  approved: boolean,
  adminNote: string | null,
): Promise<void> {
  const portal = `${siteUrl()}/portal/university`;
  const outcome = approved ? "approved and is now live" : "not approved";
  await sendEmail({
    to,
    subject: `Course ${approved ? "approved" : "not approved"}: ${courseName}`,
    text:
      `The course "${courseName}" for ${universityName} was ${outcome}.` +
      (adminNote ? `\n\nNote from our team: ${adminNote}` : "") +
      `\n\nManage your courses: ${portal}`,
    html: layout(
      approved ? "Course approved" : "Course not approved",
      [
        `The course <strong>${escapeHtml(courseName)}</strong> for ${escapeHtml(universityName)} was ${outcome}.`,
        ...(adminNote
          ? [`Note from our team: ${escapeHtml(adminNote)}`]
          : []),
      ],
      { label: "Manage Courses", href: portal },
    ),
  });
}
