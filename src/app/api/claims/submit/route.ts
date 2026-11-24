import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import { checkClaimEmailDomain } from "@/lib/claims/domainCheck";
import { verifyOtp, otpKey, MAX_ATTEMPTS } from "@/lib/claims/otpStore";
import { getRequestUser, hasConfirmedEmail } from "@/lib/supabase/requestAuth";
import { notify, sendClaimReceived } from "@/lib/email/sendEmail";
import { UNIVERSITY_CLAIM_NOTICE } from "@/lib/consent/notices";
import { consentMeta, recordConsent } from "@/lib/consent/server";

const OTP_ERRORS: Record<string, string> = {
  missing:
    "No verification code is pending for this email. Please request a new code.",
  expired: "That verification code has expired. Please request a new one.",
  too_many_attempts: `Too many incorrect attempts (max ${MAX_ATTEMPTS}). Please request a new code.`,
  mismatch: "That verification code is incorrect. Please check and try again.",
};

export async function POST(request: Request) {
  try {
    // The claim is made by, and later granted to, the signed-in account.
    // Its email must be confirmed so nobody can claim as someone else.
    const user = await getRequestUser(request);
    if (!user) {
      return NextResponse.json(
        { error: "Please sign in to claim a university profile." },
        { status: 401 },
      );
    }
    if (!hasConfirmedEmail(user)) {
      return NextResponse.json(
        { error: "Please confirm your account email before claiming a profile." },
        { status: 403 },
      );
    }

    const body = await request.json();
    const {
      universityId,
      universityName,
      countryId,
      countrySlug,
      countryName,
      cityName,
      applicantName,
      officialEmail,
      designation,
      proofDocumentUrl,
      otp,
      agreementSigned,
      formSource,
    } = body;

    if (!officialEmail || !applicantName || !universityName) {
      return NextResponse.json(
        {
          error:
            "Applicant name, official email, and university name are required.",
        },
        { status: 400 },
      );
    }

    // The authorised-representative declaration (UNIVERSITY_CLAIM_NOTICE) is required.
    // Checked before the emailed code is used up.
    if (agreementSigned !== true) {
      return NextResponse.json(
        {
          error:
            "Please confirm you are an authorized representative of this university.",
        },
        { status: 400 },
      );
    }

    if (!otp) {
      return NextResponse.json(
        { error: "A verification code is required to submit a claim." },
        { status: 400 },
      );
    }

    // 0. Verify claim official email against university's official domain
    const domainError = await checkClaimEmailDomain(
      universityId,
      universityName,
      officialEmail,
    );
    if (domainError) {
      return NextResponse.json({ error: domainError }, { status: 400 });
    }

    // 0b. Verify the emailed code. Consumed on success, so a claim cannot
    // be replayed with the same OTP.
    const otpResult = await verifyOtp(otpKey(officialEmail, universityId), otp);
    if (!otpResult.ok) {
      return NextResponse.json(
        { error: OTP_ERRORS[otpResult.reason], otpFailed: true },
        { status: 400 },
      );
    }

    const finalCountryId = countryId || countrySlug || null;

    // The code is already used up, so a failed insert must be reported:
    // telling the applicant it worked would lose the claim silently.
    const { data, error } = await supabaseAdmin
      .from("university_claims")
      .insert({
        university_id: universityId,
        university_name: universityName,
        country_id: finalCountryId,
        // Only sent for institutions not yet in the catalog
        ...(cityName ? { city_name: String(cityName).trim() } : {}),
        user_id: user.id,
        applicant_name: applicantName,
        official_email: officialEmail,
        designation: designation || null,
        proof_document_url: proofDocumentUrl || "",
        verification_status: "pending",
        created_at: new Date().toISOString(),
      })
      .select("id")
      .single();
    if (error || !data) {
      console.error("Claim insert failed:", error);
      return NextResponse.json(
        {
          error:
            "We couldn't save your claim. Please request a new code and try again.",
        },
        { status: 500 },
      );
    }

    // Evidence of the declaration: who made it, for which university, when and from where.
    // Without it the claim is withdrawn again rather than kept unrecorded.
    try {
      await recordConsent(
        {
          type: "university_claim",
          id: data.id,
          email: String(officialEmail),
          actor: "university",
          source: "university_claim",
          formSource:
            formSource === "claim-modal" ? "claim-modal" : "claim-page",
          context: {
            university_id: universityId ?? null,
            university_name: String(universityName),
            user_id: user.id,
          },
        },
        [{ notice: UNIVERSITY_CLAIM_NOTICE, ticked: true }],
        // The official email was just verified with the emailed code
        consentMeta(request, "email_otp"),
      );
    } catch {
      await supabaseAdmin.from("university_claims").delete().eq("id", data.id);
      return NextResponse.json(
        {
          error:
            "We couldn't save your claim. Please request a new code and try again.",
        },
        { status: 500 },
      );
    }

    // Best effort: the claim is saved even if this email fails
    await notify("Claim received email", () =>
      sendClaimReceived(
        String(officialEmail).trim(),
        String(applicantName),
        String(universityName),
      ),
    );

    return NextResponse.json({
      success: true,
      claim: {
        id: data.id,
        universityName,
        applicantName,
        officialEmail,
        status: "pending",
        message:
          "Claim request submitted successfully. Admin review pending in /admin queue.",
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to submit claim request." },
      { status: 500 },
    );
  }
}
