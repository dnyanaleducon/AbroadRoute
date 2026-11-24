"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Mail,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  ArrowLeft,
  Loader2,
  AlertCircle,
  MessageCircle,
} from "lucide-react";
import { BrandLogo } from "@/components/ui/BrandSignatures";
import { normalizeIndianMobile } from "@/lib/auth/phoneAccount";

type Method = "whatsapp" | "email";

/** Ticks `seconds` down to 0 once a second. */
function useCountdown() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (seconds <= 0) return;
    const t = setTimeout(() => setSeconds((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [seconds]);
  return [seconds, setSeconds] as const;
}

export default function ForgotPasswordPage() {
  // Students reset with a WhatsApp code; partner and admin accounts by email
  const [method, setMethod] = useState<Method>("whatsapp");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // Email reset
  const [email, setEmail] = useState("");
  const [emailSent, setEmailSent] = useState(false);
  const [emailCooldown, setEmailCooldown] = useCountdown();

  // WhatsApp reset
  const [phone, setPhone] = useState("");
  const [codeSentTo, setCodeSentTo] = useState("");
  const [otp, setOtp] = useState("");
  const [devOtp, setDevOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [resetDone, setResetDone] = useState(false);
  const [codeCooldown, setCodeCooldown] = useCountdown();

  useEffect(() => {
    const param = new URLSearchParams(window.location.search).get("method");
    if (param === "email") setMethod("email");
  }, []);

  const switchMethod = (m: Method) => {
    setMethod(m);
    setError("");
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!email.trim()) {
      setError("Please enter your registered email address.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        setError(data.error || "Something went wrong. Please try again.");
        return;
      }
      setEmailSent(true);
      setEmailCooldown(60);
    } catch (err: any) {
      setError(
        err?.message ||
          "Failed to generate password reset request. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSendCode = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError("");

    const mobile = normalizeIndianMobile(phone);
    if (!mobile) {
      setError("Please enter your 10-digit WhatsApp number.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/whatsapp-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: mobile, purpose: "reset" }),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        setError(data.error || "Couldn't send the code. Please try again.");
        return;
      }
      setCodeSentTo(mobile);
      setOtp("");
      setDevOtp(data.devOtp || "");
      setCodeCooldown(30);
    } catch {
      setError("Couldn't send the code. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!/^\d{6}$/.test(otp.trim())) {
      setError("Please enter the 6-digit code sent to your WhatsApp.");
      return;
    }
    if (newPassword.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords don't match.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/reset-password-whatsapp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: codeSentTo,
          otp: otp.trim(),
          password: newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        setError(data.error || "Something went wrong. Please try again.");
        return;
      }
      setResetDone(true);
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const changeNumber = () => {
    setCodeSentTo("");
    setOtp("");
    setDevOtp("");
    setError("");
  };

  const finished = method === "email" ? emailSent : resetDone;

  const errorAlert = error && (
    <div className="mt-4 rounded-xl border border-copper-200 bg-copper-50 p-3 text-xs font-medium text-copper-700 flex items-start gap-2">
      <AlertCircle className="h-4 w-4 text-copper-600 shrink-0 mt-0.5" />
      <span>{error}</span>
    </div>
  );

  const inputBox =
    "relative rounded-lg border border-ink-200 bg-white transition focus-within:border-[#1D5A6C] focus-within:ring-2 focus-within:ring-[#1D5A6C]/10";
  const inputClass =
    "w-full rounded-lg py-2.5 px-3 text-xs text-ink-800 placeholder-ink-400 focus:outline-none";
  const labelClass = "block text-[11px] font-semibold text-ink-700 mb-1";
  const submitClass =
    "w-full rounded-xl bg-[#1D5A6C] py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#103B47] active:scale-[0.99] disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer";

  return (
    <div className="min-h-screen bg-[#FDFCF7] flex flex-col justify-between selection:bg-[#D89A3E]/20">
      {/* Top Navbar */}
      <header className="border-b border-[#D9CFB8]/60 bg-white/90 backdrop-blur-md sticky top-0 z-30 px-4 py-3.5 sm:px-8">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <BrandLogo variant="wordmark" theme="light" size="md" />
          <Link
            href="/login"
            className="text-xs font-semibold text-ink-500 hover:text-[#1D5A6C] flex items-center gap-1 transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Sign In</span>
          </Link>
        </div>
      </header>

      {/* Main Card */}
      <main className="flex-1 flex items-center justify-center py-10 px-4 sm:px-6">
        <div className="w-full max-w-md rounded-2xl border border-ink-200/80 bg-white p-6 sm:p-8 shadow-[0_4px_24px_rgba(0,0,0,0.03)]">
          {!finished ? (
            <>
              {/* Header */}
              <div className="text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-copper-50 border border-copper-200/60 text-[#D89A3E]">
                  {method === "email" ? (
                    <Mail className="h-6 w-6" />
                  ) : (
                    <MessageCircle className="h-6 w-6" />
                  )}
                </div>
                <h1 className="mt-3 text-2xl font-bold tracking-tight text-ink-900">
                  Forgot Password?
                </h1>
                <p className="mt-1.5 text-xs text-ink-500 leading-relaxed">
                  {method === "email"
                    ? "Enter your registered account email and we'll send you instructions to reset your password."
                    : "Enter your registered WhatsApp number and we'll send you a code to set a new password."}
                </p>
              </div>

              {/* Account type */}
              <div className="mt-5 grid grid-cols-2 gap-1 rounded-xl bg-ink-100 p-1 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => switchMethod("whatsapp")}
                  className={`rounded-lg py-2 transition cursor-pointer ${
                    method === "whatsapp"
                      ? "bg-white text-[#1D5A6C] shadow-xs"
                      : "text-ink-500 hover:text-ink-700"
                  }`}
                >
                  Student (WhatsApp)
                </button>
                <button
                  type="button"
                  onClick={() => switchMethod("email")}
                  className={`rounded-lg py-2 transition cursor-pointer ${
                    method === "email"
                      ? "bg-white text-[#1D5A6C] shadow-xs"
                      : "text-ink-500 hover:text-ink-700"
                  }`}
                >
                  Partner / Admin (Email)
                </button>
              </div>

              {errorAlert}

              {method === "email" ? (
                <form onSubmit={handleEmailSubmit} className="mt-5 space-y-4">
                  <div>
                    <label className={labelClass}>
                      Registered Email Address
                    </label>
                    <div className={inputBox}>
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="e.g. admissions@university.edu"
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className={submitClass}
                  >
                    {loading ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>Verifying account...</span>
                      </>
                    ) : (
                      <>
                        <span>Send Password Reset Link</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </>
                    )}
                  </button>
                </form>
              ) : !codeSentTo ? (
                <form onSubmit={handleSendCode} className="mt-5 space-y-4">
                  <div>
                    <label className={labelClass}>
                      Registered WhatsApp Number
                    </label>
                    <div className={`${inputBox} flex`}>
                      <span className="flex items-center pl-3 pr-2 text-xs font-mono font-semibold text-ink-500 border-r border-ink-200">
                        +91
                      </span>
                      <input
                        type="tel"
                        inputMode="numeric"
                        autoComplete="tel-national"
                        maxLength={10}
                        required
                        value={phone}
                        onChange={(e) =>
                          setPhone(e.target.value.replace(/\D/g, ""))
                        }
                        placeholder="9876543210"
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className={submitClass}
                  >
                    {loading ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>Sending code...</span>
                      </>
                    ) : (
                      <>
                        <span>Send Code on WhatsApp</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </>
                    )}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleResetPassword} className="mt-5 space-y-4">
                  <p className="text-[11px] text-ink-600 leading-relaxed">
                    If an account is registered to{" "}
                    <strong className="font-mono">+91 {codeSentTo}</strong>,
                    we&apos;ve sent a 6-digit code to it on WhatsApp. It expires
                    in 10 minutes.{" "}
                    <button
                      type="button"
                      onClick={changeNumber}
                      className="font-semibold text-[#D89A3E] hover:underline cursor-pointer"
                    >
                      Change number
                    </button>
                  </p>
                  {devOtp && (
                    <p className="text-[11px] font-mono text-gold-700">
                      Test mode (WhatsApp not configured): your code is{" "}
                      <strong>{devOtp}</strong>
                    </p>
                  )}

                  <div>
                    <label className={labelClass}>Verification Code</label>
                    <div className={inputBox}>
                      <input
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        required
                        value={otp}
                        onChange={(e) =>
                          setOtp(e.target.value.replace(/\D/g, ""))
                        }
                        placeholder="6-digit code"
                        className={`${inputClass} tracking-[0.3em] placeholder:tracking-normal`}
                      />
                    </div>
                  </div>

                  <div>
                    <label className={labelClass}>
                      New Password (Min. 8 characters)
                    </label>
                    <div className={inputBox}>
                      <input
                        type="password"
                        autoComplete="new-password"
                        required
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="••••••••••••"
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <div>
                    <label className={labelClass}>Confirm New Password</label>
                    <div className={inputBox}>
                      <input
                        type="password"
                        autoComplete="new-password"
                        required
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="••••••••••••"
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className={submitClass}
                  >
                    {loading ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>Updating password...</span>
                      </>
                    ) : (
                      <>
                        <span>Set New Password</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSendCode()}
                    disabled={loading || codeCooldown > 0}
                    className="w-full rounded-xl border border-ink-200 py-2 text-xs font-bold text-ink-700 hover:bg-ink-50 disabled:opacity-50 transition cursor-pointer"
                  >
                    {codeCooldown > 0
                      ? `Resend code in ${codeCooldown}s`
                      : "Resend Code"}
                  </button>
                </form>
              )}
            </>
          ) : method === "email" ? (
            /* Email sent */
            <div className="text-center py-2">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-sage-50 border border-sage-200/80 text-sage-600">
                <CheckCircle2 className="h-7 w-7" />
              </div>

              <h2 className="mt-4 text-xl font-black text-ink-900">
                Reset Link Verified!
              </h2>
              <p className="mt-1.5 text-xs text-ink-600 leading-relaxed">
                If an account exists for this email, we&apos;ve sent a password
                reset link to:
              </p>
              <p className="mt-1 text-xs font-bold text-[#1D5A6C] bg-ink-100 py-1.5 px-3 rounded-lg font-mono">
                {email}
              </p>
              <p className="mt-3 text-[11px] text-ink-500 leading-relaxed">
                Open the link in that email to choose a new password. It can
                only be used once and expires after a short time. Check your
                spam folder if you don&apos;t see it.
              </p>

              {errorAlert}

              <div className="mt-5 flex flex-col gap-2">
                <button
                  onClick={handleEmailSubmit}
                  disabled={loading || emailCooldown > 0}
                  className="w-full rounded-xl border border-ink-200 py-2 text-xs font-bold text-ink-700 hover:bg-ink-50 disabled:opacity-50 transition cursor-pointer"
                >
                  {emailCooldown > 0
                    ? `Resend in ${emailCooldown}s`
                    : "Resend Link"}
                </button>

                <Link
                  href="/login"
                  className="w-full rounded-xl bg-ink-100 py-2 text-xs font-semibold text-ink-700 hover:bg-ink-200 transition"
                >
                  Return to Sign In
                </Link>
              </div>
            </div>
          ) : (
            /* WhatsApp reset done */
            <div className="text-center py-2">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-sage-50 border border-sage-200/80 text-sage-600">
                <CheckCircle2 className="h-7 w-7" />
              </div>

              <h2 className="mt-4 text-xl font-black text-ink-900">
                Password Updated
              </h2>
              <p className="mt-1.5 text-xs text-ink-600 leading-relaxed">
                Your password has been changed. Sign in with your WhatsApp
                number and new password.
              </p>

              <div className="mt-5">
                <Link
                  href="/login"
                  className="block w-full rounded-xl bg-[#1D5A6C] py-2.5 text-xs font-bold text-white hover:bg-[#103B47] transition"
                >
                  Sign In →
                </Link>
              </div>
            </div>
          )}

          {/* Footer Back Link */}
          {!finished && (
            <div className="mt-6 text-center text-xs text-ink-500 border-t border-ink-100 pt-4">
              <span>Remembered your password? </span>
              <Link
                href="/login"
                className="font-bold text-[#D89A3E] hover:underline"
              >
                Sign in →
              </Link>
            </div>
          )}
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-ink-200/80 bg-white py-3 text-center text-[11px] text-ink-400 flex items-center justify-center gap-1.5">
        <ShieldCheck className="h-3.5 w-3.5 text-sage-600" />
        <span>
          Secured via Supabase Auth & DPDP Act 2023 End-to-End Encryption
        </span>
      </footer>
    </div>
  );
}
