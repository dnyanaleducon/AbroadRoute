import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import { verifyOtp } from "@/lib/claims/otpStore";
import { normalizeIndianMobile, resetOtpKey } from "@/lib/auth/phoneAccount";
import { findPhoneAccountUserId } from "@/lib/auth/phoneAccountServer";

const OTP_ERRORS: Record<string, string> = {
  missing: "Please request a verification code first.",
  expired: "That code has expired. Please request a new one.",
  too_many_attempts: "Too many wrong attempts. Please request a new code.",
  mismatch: "That code is incorrect. Please check WhatsApp and try again.",
};

/**
 * Sets a new password for a student's WhatsApp-number account once the
 * reset code sent by /api/auth/whatsapp-otp (purpose "reset") checks out.
 */
export async function POST(request: Request) {
  try {
    const { phone, otp, password } = await request.json();
    const mobile = normalizeIndianMobile(phone);

    if (!mobile) {
      return NextResponse.json(
        { error: "Please enter a valid 10-digit Indian WhatsApp number." },
        { status: 400 },
      );
    }
    if (!otp) {
      return NextResponse.json(
        { error: "Please enter the code sent to your WhatsApp." },
        { status: 400 },
      );
    }
    if (typeof password !== "string" || password.length < 8) {
      return NextResponse.json(
        { error: "Password must be at least 8 characters long." },
        { status: 400 },
      );
    }

    const check = await verifyOtp(resetOtpKey(mobile), String(otp));
    if (!check.ok) {
      return NextResponse.json(
        { error: OTP_ERRORS[check.reason] },
        { status: 400 },
      );
    }

    const userId = await findPhoneAccountUserId(mobile);
    if (!userId) {
      return NextResponse.json(
        { error: "No account found for this WhatsApp number." },
        { status: 404 },
      );
    }

    const { error } = await supabaseAdmin.auth.admin.updateUserById(userId, {
      password,
    });
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error("POST /api/auth/reset-password-whatsapp error:", err);
    return NextResponse.json(
      { error: "Something went wrong. Please try again." },
      { status: 500 },
    );
  }
}
