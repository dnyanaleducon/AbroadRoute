import { NextResponse } from "next/server";
import { checkClaimEmailDomain } from "@/lib/claims/domainCheck";
import { createOtp, otpKey, OTP_TTL_MS } from "@/lib/claims/otpStore";
import { rateLimit } from "@/lib/rateLimit";
import {
  isEmailConfigured,
  sendClaimVerificationCode,
} from "@/lib/email/sendEmail";

/**
 * Issues a verification code for a university profile claim and emails it
 * to the official address (needs RESEND_API_KEY and EMAIL_FROM).
 *
 * Without email configured, CLAIM_OTP_DEV_MODE="true" returns the code to
 * show on screen for testing. Otherwise this endpoint refuses rather than
 * pretending a code was sent. Turn the flag off once email works: returning
 * the code lets anyone pass verification for any university.
 */
const DEV_MODE = process.env.CLAIM_OTP_DEV_MODE === "true";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { universityId, universityName, officialEmail } = body;

    if (!officialEmail || !universityName) {
      return NextResponse.json(
        { error: "Official email and university name are required." },
        { status: 400 },
      );
    }

    if (!/^\S+@\S+\.\S+$/.test(String(officialEmail))) {
      return NextResponse.json(
        { error: "Please enter a valid institutional email address." },
        { status: 400 },
      );
    }

    // At most 3 codes per email and 10 per IP every 10 minutes
    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    if (
      !(await rateLimit(`claim-otp:email:${String(officialEmail).toLowerCase()}`, 3, 10 * 60_000)) ||
      !(await rateLimit(`claim-otp:ip:${ip}`, 10, 10 * 60_000))
    ) {
      return NextResponse.json(
        { error: "Too many verification requests. Please try again in a few minutes." },
        { status: 429 },
      );
    }

    // Reject a mismatched domain before issuing a code, so the applicant
    // finds out now rather than after typing in an OTP.
    const domainError = await checkClaimEmailDomain(
      universityId,
      universityName,
      officialEmail,
    );
    if (domainError) {
      return NextResponse.json({ error: domainError }, { status: 400 });
    }

    if (isEmailConfigured()) {
      const { code } = await createOtp(otpKey(officialEmail, universityId));
      try {
        await sendClaimVerificationCode(
          String(officialEmail).trim(),
          String(universityName),
          code,
          OTP_TTL_MS / 60_000,
        );
      } catch (mailErr) {
        console.error("Claim verification email failed:", mailErr);
        return NextResponse.json(
          {
            error:
              "We couldn't send the verification email. Please check the address and try again.",
          },
          { status: 502 },
        );
      }
      return NextResponse.json({
        success: true,
        delivered: "email",
        expiresInSeconds: OTP_TTL_MS / 1000,
      });
    }

    if (!DEV_MODE) {
      return NextResponse.json(
        {
          error:
            "Email verification for claims isn't available yet. Please contact us to verify your university account.",
        },
        { status: 503 },
      );
    }

    const { code } = await createOtp(otpKey(officialEmail, universityId));
    return NextResponse.json({
      success: true,
      delivered: "devDisplay",
      devOtp: code,
      expiresInSeconds: OTP_TTL_MS / 1000,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to send verification code." },
      { status: 500 },
    );
  }
}
