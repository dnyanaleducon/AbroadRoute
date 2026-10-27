import { NextResponse } from "next/server";
import { createOtp, OTP_TTL_MS } from "@/lib/claims/otpStore";
import { rateLimit } from "@/lib/rateLimit";
import {
  normalizeIndianMobile,
  resetOtpKey,
  signupOtpKey,
} from "@/lib/auth/phoneAccount";
import { findPhoneAccountUserId } from "@/lib/auth/phoneAccountServer";
import {
  isWhatsAppOtpConfigured,
  sendWhatsAppOtp,
} from "@/lib/whatsapp/sendOtp";

/**
 * Sends a verification code to a student's WhatsApp number, for sign-up
 * (purpose "signup", checked by /api/auth/register) or a password reset
 * (purpose "reset", checked by /api/auth/reset-password-whatsapp).
 *
 * A reset gets the same reply whether or not the number has an account,
 * so this can't be used to discover registered numbers; the code is only
 * sent when it does.
 *
 * Without WhatsApp configured, WHATSAPP_OTP_DEV_MODE="true" returns the
 * code to show on screen for testing. Otherwise this endpoint refuses
 * rather than pretending a code was sent. Turn the flag off in production:
 * returning the code lets anyone register any number or reset its password.
 */
const DEV_MODE = process.env.WHATSAPP_OTP_DEV_MODE === "true";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const purpose = body?.purpose === "reset" ? "reset" : "signup";
    const mobile = normalizeIndianMobile(body?.phone);
    if (!mobile) {
      return NextResponse.json(
        { error: "Please enter a valid 10-digit Indian WhatsApp number." },
        { status: 400 },
      );
    }

    // At most 3 codes per number and 10 per IP every 10 minutes
    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      "unknown";
    if (
      !(await rateLimit(`${purpose}-otp:phone:${mobile}`, 3, 10 * 60_000)) ||
      !(await rateLimit(`${purpose}-otp:ip:${ip}`, 10, 10 * 60_000))
    ) {
      return NextResponse.json(
        {
          error:
            "Too many verification requests. Please try again in a few minutes.",
        },
        { status: 429 },
      );
    }

    if (!isWhatsAppOtpConfigured() && !DEV_MODE) {
      return NextResponse.json(
        {
          error:
            "WhatsApp verification isn't available right now. Please try again later.",
        },
        { status: 503 },
      );
    }

    const hasAccount = (await findPhoneAccountUserId(mobile)) !== null;
    const reply = {
      success: true,
      expiresInSeconds: OTP_TTL_MS / 1000,
    };

    if (purpose === "signup" && hasAccount) {
      return NextResponse.json(
        {
          error:
            "An account with this WhatsApp number already exists. Please sign in.",
        },
        { status: 409 },
      );
    }
    if (purpose === "reset" && !hasAccount) {
      return NextResponse.json(reply);
    }

    const key =
      purpose === "reset" ? resetOtpKey(mobile) : signupOtpKey(mobile);
    const { code } = await createOtp(key);

    if (!isWhatsAppOtpConfigured()) {
      return NextResponse.json({ ...reply, devOtp: code });
    }

    try {
      await sendWhatsAppOtp(mobile, code);
    } catch (sendErr) {
      console.error("WhatsApp OTP send failed:", sendErr);
      return NextResponse.json(
        {
          error:
            "We couldn't send the code on WhatsApp. Please check the number is on WhatsApp and try again.",
        },
        { status: 502 },
      );
    }
    return NextResponse.json(reply);
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to send verification code." },
      { status: 500 },
    );
  }
}
