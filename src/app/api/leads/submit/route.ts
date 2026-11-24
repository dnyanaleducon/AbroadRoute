import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { supabaseAdmin } from "@/lib/supabase/server";
import { LEAD_NOTICE } from "@/lib/consent/notices";
import { consentMeta, submitLeadWithConsent } from "@/lib/consent/server";
import {
  notify,
  sendInquiryConfirmation,
  sendNewInquiryToUniversity,
  universityContactEmail,
} from "@/lib/email/sendEmail";

/** Emails the university and the student about an inquiry from its page. */
async function notifyUniversityInquiry(
  universityId: string,
  lead: z.infer<typeof leadSchema>,
) {
  const [contact, programRes] = await Promise.all([
    universityContactEmail(universityId),
    supabaseAdmin
      .from("programs")
      .select("name")
      .eq("id", lead.programTarget)
      .maybeSingle(),
  ]);
  if (!contact) return;
  await Promise.all([
    notify("New inquiry email", () =>
      sendNewInquiryToUniversity(
        contact.email,
        contact.universityName,
        lead.fullName,
        programRes.data?.name ?? null,
      ),
    ),
    notify("Inquiry confirmation email", () =>
      sendInquiryConfirmation(lead.email, lead.fullName, contact.universityName),
    ),
  ]);
}

const leadSchema = z.object({
  fullName: z.string().min(2, "Full name must be at least 2 characters"),
  email: z.string().email("Invalid email address"),
  phone: z.string().regex(/^[6-9]\d{9}$/, "Please enter a valid 10-digit Indian mobile number"),
  countryTarget: z.string().optional(),
  programTarget: z.string().min(1, "Please select a study stream"),
  highestEducation: z.string().optional(),
  budgetRangeINR: z.string().optional(),
  intakeYear: z.string().optional(),
  // Set when the inquiry is made from a university's page
  universityId: z.string().uuid().optional(),
  // The consent box (LEAD_NOTICE) must be ticked; the wording recorded is the server's copy
  consent: z.literal(true, {
    errorMap: () => ({ message: "Please accept the consent to continue." }),
  }),
  // The browser's id for this submission: a retry with the same id is not saved twice
  submissionId: z.string().uuid().optional(),
  // Which form sent it: a short kebab-case label such as "lead-modal"
  formSource: z.string().regex(/^[a-z0-9-]{1,60}$/).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const validated = leadSchema.parse(body);

    // The lead and one consent event per purpose of the lead notice are saved in one
    // database transaction (supabase/migrations/0041): both are stored or neither is.
    let result: { lead_id: string; duplicate: boolean };
    try {
      result = await submitLeadWithConsent(
        {
          full_name: validated.fullName,
          email: validated.email,
          phone: validated.phone,
          // Only what the student entered; unanswered fields stay null
          country_target: validated.countryTarget || null,
          program_target: validated.programTarget,
          highest_education: validated.highestEducation || null,
          budget_range_inr: validated.budgetRangeINR || null,
          intake_year: validated.intakeYear || null,
          status: "raw",
          // Inquiry from a university page
          ...(validated.universityId
            ? { university_id: validated.universityId, university_status: "new" }
            : {}),
          submission_id: validated.submissionId ?? crypto.randomUUID(),
          form_source: validated.formSource ?? null,
        },
        LEAD_NOTICE,
        // Lead forms do not verify the number
        consentMeta(req, "none"),
      );
    } catch {
      // Don't tell the student we have their details when nothing was saved
      return NextResponse.json(
        { error: "We couldn't save your request. Please try again in a moment." },
        { status: 500 },
      );
    }

    // A retry of a submission that was already saved: confirm it, don't notify again
    if (validated.universityId && !result.duplicate) {
      await notifyUniversityInquiry(validated.universityId, validated).catch(
        (err) => console.error("Inquiry notifications failed:", err),
      );
    }

    return NextResponse.json({
      success: true,
      message: "Lead submitted successfully. An admission counsellor will reach out within 24 hours.",
      leadId: result.lead_id,
      duplicate: result.duplicate,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.errors[0].message }, { status: 400 });
    }
    return NextResponse.json({ error: "Failed to process inquiry" }, { status: 500 });
  }
}
