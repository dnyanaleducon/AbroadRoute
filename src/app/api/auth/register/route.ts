import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/lib/supabase/server";
import { verifyOtp } from "@/lib/claims/otpStore";
import {
  normalizeIndianMobile,
  phoneAccountEmail,
  signupOtpKey,
} from "@/lib/auth/phoneAccount";
import { SIGNUP_NOTICE, SIGNUP_UPDATES_NOTICE } from "@/lib/consent/notices";
import { consentMeta, recordConsent, type Verification } from "@/lib/consent/server";

/**
 * Records the sign-up consent (SIGNUP_NOTICE, required) and the optional WhatsApp updates box
 * (granted or denied) against the new account. Returns false if it could not be recorded, in
 * which case the caller removes the account: no account exists without its consent record.
 */
async function recordSignupConsent(
  request: Request,
  user: { id: string; phone?: string | null; email?: string | null; role: string },
  marketingOptIn: boolean,
  verification: Verification,
): Promise<boolean> {
  try {
    await recordConsent(
      {
        type: "account",
        id: user.id,
        phone: user.phone ?? null,
        email: user.email ?? null,
        actor: user.role === "student" ? "student" : user.role === "buyer" ? "partner" : "university",
        source: "signup",
        formSource: "signup",
        context: { role: user.role },
      },
      [
        { notice: SIGNUP_NOTICE, ticked: true },
        { notice: SIGNUP_UPDATES_NOTICE, ticked: marketingOptIn },
      ],
      consentMeta(request, verification),
    );
    return true;
  } catch {
    return false;
  }
}

const CONSENT_FAILED =
  "We couldn't create your account right now. Please try again in a moment.";

const OTP_ERRORS: Record<string, string> = {
  missing: "Please request a verification code first.",
  expired: "That code has expired. Please request a new one.",
  too_many_attempts: "Too many wrong attempts. Please request a new code.",
  mismatch: "That code is incorrect. Please check WhatsApp and try again.",
};

/**
 * Creates a student account keyed by its WhatsApp number once the OTP
 * sent by /api/auth/whatsapp-otp checks out. The number is the verified
 * identity, so the account is created confirmed and can sign in at once
 * with the number and password.
 */
async function registerStudentByPhone(request: Request, body: any) {
  const { password, name, firstName, lastName, otp, marketingOptIn } = body;
  const mobile = normalizeIndianMobile(body.phone);

  if (!mobile) {
    return NextResponse.json(
      { error: "Please enter a valid 10-digit Indian WhatsApp number." },
      { status: 400 },
    );
  }
  if (!password || String(password).length < 8) {
    return NextResponse.json(
      { error: "Password must be at least 8 characters long." },
      { status: 400 },
    );
  }
  if (!otp) {
    return NextResponse.json(
      { error: "Please enter the code sent to your WhatsApp." },
      { status: 400 },
    );
  }

  const check = await verifyOtp(signupOtpKey(mobile), String(otp));
  if (!check.ok) {
    return NextResponse.json(
      { error: OTP_ERRORS[check.reason] },
      { status: 400 },
    );
  }

  const fullName = name || `${firstName || ""} ${lastName || ""}`.trim();
  const { data, error } = await supabaseAdmin.auth.admin.createUser({
    email: phoneAccountEmail(mobile),
    email_confirm: true,
    phone: `+91${mobile}`,
    phone_confirm: true,
    password: String(password),
    user_metadata: {
      name: fullName,
      first_name: firstName,
      last_name: lastName,
      role: "student",
      phone: `+91${mobile}`,
      whatsapp_verified: true,
      organization: null,
      country_slug: null,
      country_name: null,
      dpdp_consent: true,
      marketing_opt_in: !!marketingOptIn,
      shortlists: Array.isArray(body.shortlists) ? body.shortlists : [],
    },
  });

  if (error) {
    const msg = error.message.toLowerCase();
    if (msg.includes("already") || msg.includes("exists")) {
      return NextResponse.json(
        {
          error:
            "An account with this WhatsApp number already exists. Please sign in.",
        },
        { status: 409 },
      );
    }
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  // The number was verified by WhatsApp OTP just above
  const consentOk = await recordSignupConsent(
    request,
    { id: data.user.id, phone: mobile, role: "student" },
    !!marketingOptIn,
    "whatsapp_otp",
  );
  if (!consentOk) {
    await supabaseAdmin.auth.admin.deleteUser(data.user.id).catch((err) =>
      console.error("Could not remove account without consent record:", err),
    );
    return NextResponse.json({ error: CONSENT_FAILED }, { status: 500 });
  }

  return NextResponse.json({
    success: true,
    user: {
      id: data.user?.id,
      phone: `+91${mobile}`,
      name: fullName,
      role: "student",
    },
  });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      email,
      password,
      name,
      firstName,
      lastName,
      role,
      phone,
      organization,
      countrySlug,
      countryName,
      marketingOptIn,
    } = body;

    // Admin cannot be self-assigned at signup
    const SIGNUP_ROLES = ["student", "buyer", "university"];
    const safeRole = SIGNUP_ROLES.includes(role) ? role : "student";

    // The DPDP box is required (SIGNUP_NOTICE); checked here, not only in the browser
    if (body.dpdpConsent !== true) {
      return NextResponse.json(
        { error: "Consent under DPDP Act 2023 is required to continue." },
        { status: 400 },
      );
    }

    // Students sign up with a WhatsApp number verified by OTP, not an email
    if (safeRole === "student") {
      return registerStudentByPhone(request, body);
    }

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email and password are required." },
        { status: 400 },
      );
    }

    // Country and organisation: what the user entered, else the university
    // whose official email domain matches theirs; null when neither is known
    const emailDomain = email.includes("@")
      ? email.split("@")[1].toLowerCase().trim()
      : "";
    let matchedUni: {
      name: string;
      country_id: string | null;
      countries: { name: string } | null;
    } | null = null;
    if (emailDomain && (!countrySlug || !organization?.trim())) {
      const { data: uniMatch } = await supabaseAdmin
        .from("universities")
        .select("name, country_id, countries(name)")
        .eq("official_email_domain", emailDomain)
        .limit(1);
      matchedUni = (uniMatch?.[0] as any) ?? null;
    }

    const finalCountrySlug = countrySlug || matchedUni?.country_id || null;
    const finalCountryName = countryName || matchedUni?.countries?.name || null;
    const finalOrg = organization?.trim() || matchedUni?.name || null;

    // Normal sign-up: Supabase emails a confirmation link, and the account
    // can't sign in until the address is confirmed. (Creating users through
    // the admin API with email_confirm: true let anyone register with an
    // email they don't own.)
    const origin =
      process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin;
    const publicAuth = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    ).auth;
    const { data, error } = await publicAuth.signUp({
      email: email.trim(),
      password: password,
      options: {
        emailRedirectTo: `${origin}/login?verified=1`,
        data: {
          name: name || `${firstName || ""} ${lastName || ""}`.trim(),
          first_name: firstName,
          last_name: lastName,
          role: safeRole,
          phone: phone ? `+91${phone}` : "",
          organization: finalOrg,
          country_slug: finalCountrySlug,
          country_name: finalCountryName,
          dpdp_consent: true,
          marketing_opt_in: !!marketingOptIn,
          shortlists: Array.isArray(body.shortlists) ? body.shortlists : [],
        },
      },
    });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    // Supabase answers an already-registered email with a placeholder user that has no
    // identities (so the address is not revealed): no new account, nothing to record.
    const isNewAccount = Boolean(data.user?.id && data.user.identities?.length);
    if (isNewAccount) {
      // The email is not confirmed yet at this point
      const consentOk = await recordSignupConsent(
        request,
        {
          id: data.user!.id,
          email: email.trim(),
          phone: phone && /^d{10}$/.test(String(phone)) ? String(phone) : null,
          role: safeRole,
        },
        !!marketingOptIn,
        "none",
      );
      if (!consentOk) {
        await supabaseAdmin.auth.admin.deleteUser(data.user!.id).catch((err) =>
          console.error("Could not remove account without consent record:", err),
        );
        return NextResponse.json({ error: CONSENT_FAILED }, { status: 500 });
      }
    }

    if (isNewAccount && safeRole === "university" && finalOrg) {
      const uniSlug = finalOrg.toLowerCase().replace(/[^a-z0-9]+/g, "-");

      // Create claim entry in pending state for admin review
      const { error: claimErr } = await supabaseAdmin
        .from("university_claims")
        .insert({
          university_id: uniSlug,
          university_name: finalOrg,
          country_id: finalCountrySlug,
          user_id: data.user!.id,
          applicant_name: name || `${firstName || ""} ${lastName || ""}`.trim(),
          official_email: email.trim(),
          verification_status: "pending",
        });
      if (claimErr) {
        console.warn("university_claims insert error:", claimErr.message);
      }
    }

    return NextResponse.json({
      success: true,
      // False when the account must confirm its email before signing in
      emailConfirmed: Boolean(data.user?.email_confirmed_at),
      user: {
        id: data.user?.id,
        email: data.user?.email,
        name: data.user?.user_metadata?.name,
        role: data.user?.user_metadata?.role,
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Internal server error." },
      { status: 500 },
    );
  }
}
