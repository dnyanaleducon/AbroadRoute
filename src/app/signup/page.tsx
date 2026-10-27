"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Compass,
  GraduationCap,
  Briefcase,
  Building2,
  Mail,
  Lock,
  Phone,
  User,
  ArrowRight,
} from "lucide-react";
import { useEffect } from "react";
import { useAuth, UserRole } from "@/lib/auth/AuthContext";
import { supabase } from "@/lib/supabase/client";
import {
  fetchLiveCountries,
  fetchLiveUniversities,
} from "@/lib/supabase/dataFetchers";
import { Country, University } from "@/types";
import { CountryFlag } from "@/components/ui/CountryFlag";
import { BrandLogo } from "@/components/ui/BrandSignatures";
import {
  normalizeIndianMobile,
  phoneAccountEmail,
} from "@/lib/auth/phoneAccount";

export default function SignupPage() {
  const router = useRouter();
  const { login } = useAuth();
  const [role, setRole] = useState<"student" | "buyer" | "university">(
    "student",
  );
  const [countriesList, setCountriesList] = useState<Country[]>([]);
  const [universitiesList, setUniversitiesList] = useState<University[]>([]);
  const [selectedCountrySlug, setSelectedCountrySlug] = useState("germany");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [organization, setOrganization] = useState("");
  const [password, setPassword] = useState("");
  const [dpdpConsent, setDpdpConsent] = useState(false);
  const [marketingOptIn, setMarketingOptIn] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  // Set once registered: the account must confirm its email before signing in
  const [verifyEmailSent, setVerifyEmailSent] = useState("");
  // Student sign-up: WhatsApp OTP for the number entered
  const [otp, setOtp] = useState("");
  const [otpSentTo, setOtpSentTo] = useState("");
  const [otpSending, setOtpSending] = useState(false);
  const [devOtp, setDevOtp] = useState("");
  const [resendIn, setResendIn] = useState(0);

  const isStudent = role === "student";

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  const handlePhoneChange = (val: string) => {
    const digits = val.replace(/\D/g, "");
    setPhone(digits);
    // A code only counts for the number it was sent to
    if (otpSentTo && digits !== otpSentTo) {
      setOtpSentTo("");
      setOtp("");
      setDevOtp("");
      setResendIn(0);
    }
  };

  const handleSendOtp = async () => {
    setError("");
    const mobile = normalizeIndianMobile(phone);
    if (!mobile) {
      setError("Please enter a valid 10-digit WhatsApp number.");
      return;
    }
    setOtpSending(true);
    try {
      const res = await fetch("/api/auth/whatsapp-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: mobile }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Couldn't send the code. Please try again.");
        return;
      }
      setOtpSentTo(mobile);
      setOtp("");
      setDevOtp(data.devOtp || "");
      setResendIn(30);
    } catch {
      setError("Couldn't send the code. Please try again.");
    } finally {
      setOtpSending(false);
    }
  };

  useEffect(() => {
    fetchLiveCountries().then((c) => {
      if (c && c.length > 0) setCountriesList(c);
    });
    fetchLiveUniversities().then((u) => {
      if (u && u.length > 0) setUniversitiesList(u);
    });
  }, []);

  const handleEmailChange = (val: string) => {
    setEmail(val);
    if (role === "university") {
      const lower = val.toLowerCase();
      if (
        lower.includes("holland") ||
        lower.includes("netherland") ||
        lower.endsWith(".nl")
      ) {
        setSelectedCountrySlug("netherlands");
      } else if (
        lower.includes("toronto") ||
        lower.includes("canada") ||
        lower.endsWith(".ca")
      ) {
        setSelectedCountrySlug("canada");
      } else if (
        lower.includes("oxford") ||
        lower.includes("cambridge") ||
        lower.endsWith(".ac.uk") ||
        lower.includes("uk.")
      ) {
        setSelectedCountrySlug("uk");
      } else if (
        lower.includes("melbourne") ||
        lower.includes("sydney") ||
        lower.endsWith(".edu.au")
      ) {
        setSelectedCountrySlug("australia");
      } else if (
        lower.includes("auckland") ||
        lower.includes("otago") ||
        lower.endsWith(".ac.nz")
      ) {
        setSelectedCountrySlug("new-zealand");
      } else if (
        lower.includes("stanford") ||
        lower.includes("harvard") ||
        lower.includes("mit.edu")
      ) {
        setSelectedCountrySlug("usa");
      } else if (lower.includes("tum.de") || lower.includes("germany")) {
        setSelectedCountrySlug("germany");
      } else if (lower.includes("ireland") || lower.endsWith(".ie")) {
        setSelectedCountrySlug("ireland");
      } else if (lower.includes("singapore") || lower.endsWith(".edu.sg")) {
        setSelectedCountrySlug("singapore");
      }
    }
  };

  const handleOrgChange = (val: string) => {
    setOrganization(val);
    if (role === "university") {
      const matched = universitiesList.find(
        (u) =>
          u.name.toLowerCase() === val.toLowerCase() ||
          u.slug === val.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      );
      if (matched?.countrySlug) {
        setSelectedCountrySlug(matched.countrySlug);
      } else {
        const lower = val.toLowerCase();
        if (
          lower.includes("holland") ||
          lower.includes("netherlands") ||
          lower.includes("amsterdam")
        ) {
          setSelectedCountrySlug("netherlands");
        } else if (
          lower.includes("toronto") ||
          lower.includes("canada") ||
          lower.includes("mcgill")
        ) {
          setSelectedCountrySlug("canada");
        } else if (
          lower.includes("oxford") ||
          lower.includes("cambridge") ||
          lower.includes("london")
        ) {
          setSelectedCountrySlug("uk");
        } else if (
          lower.includes("melbourne") ||
          lower.includes("sydney") ||
          lower.includes("monash")
        ) {
          setSelectedCountrySlug("australia");
        } else if (
          lower.includes("auckland") ||
          lower.includes("otago") ||
          lower.includes("zealand")
        ) {
          setSelectedCountrySlug("new-zealand");
        } else if (
          lower.includes("munich") ||
          lower.includes("tum") ||
          lower.includes("heidelberg")
        ) {
          setSelectedCountrySlug("germany");
        }
      }
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (
      !firstName.trim() ||
      !lastName.trim() ||
      (!isStudent && !email.trim()) ||
      !password
    ) {
      setError("Please fill in all required fields.");
      return;
    }

    const mobile = normalizeIndianMobile(phone);
    if (isStudent) {
      if (!mobile) {
        setError("Please enter a valid 10-digit WhatsApp number.");
        return;
      }
      if (otpSentTo !== mobile) {
        setError('Please verify your WhatsApp number. Tap "Send OTP" first.');
        return;
      }
      if (!/^\d{6}$/.test(otp.trim())) {
        setError("Please enter the 6-digit code sent to your WhatsApp.");
        return;
      }
    }

    if (password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }

    if (!dpdpConsent) {
      setError("Consent under DPDP Act 2023 is required to continue.");
      return;
    }

    setLoading(true);
    const fullName = `${firstName.trim()} ${lastName.trim()}`;

    try {
      // 1. Register; Supabase emails a confirmation link
      const matchedCountryObj = countriesList.find(
        (c) => c.slug === selectedCountrySlug,
      );

      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: isStudent ? undefined : email.trim(),
          otp: isStudent ? otp.trim() : undefined,
          password,
          name: fullName,
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          role,
          phone,
          organization: organization.trim(),
          countrySlug: selectedCountrySlug,
          countryName: matchedCountryObj?.name || null,
          marketingOptIn,
          shortlists: [],
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Registration failed. Please try again.");
        setLoading(false);
        return;
      }

      // 2. Sign in. Students sign in by WhatsApp number, which maps to an
      // internal account email. Others fail with "Email not confirmed" until
      // they open the confirmation link, so we ask them to check their inbox.
      const signInEmail =
        isStudent && mobile ? phoneAccountEmail(mobile) : email.trim();
      const { data: signIn, error: signInError } =
        await supabase.auth.signInWithPassword({
          email: signInEmail,
          password,
        });
      if (signInError || !signIn?.user) {
        if (
          data.emailConfirmed === false ||
          signInError?.message?.toLowerCase().includes("not confirmed")
        ) {
          setVerifyEmailSent(email.trim());
        } else {
          setError(
            signInError?.message || "Registration failed. Please try again.",
          );
        }
        setLoading(false);
        return;
      }

      // 3. Signed in: set up the app session
      login(
        signInEmail,
        role as UserRole,
        fullName,
        signIn.user.id,
        organization.trim(),
        matchedCountryObj?.name,
        {
          organization: organization.trim(),
          country_name: matchedCountryObj?.name ?? null,
          country_slug: selectedCountrySlug,
        },
      );

      // 4. Redirect to respective dashboard per W10
      if (role === "buyer") {
        router.push("/buyer/dashboard");
      } else if (role === "university") {
        router.push("/portal/university");
      } else {
        router.push("/dashboard/student");
      }
    } catch (err: any) {
      setError(err?.message || "Registration failed. Please try again.");
      setLoading(false);
    }
  };

  const currentCountry = countriesList.find(
    (c) => c.slug === selectedCountrySlug,
  );

  return (
    <div className="min-h-screen bg-[#FDFCF7] flex flex-col justify-between selection:bg-[#D89A3E]/20">
      {/* Top Navbar */}
      <header className="border-b border-[#D9CFB8]/60 bg-white/90 backdrop-blur-md sticky top-0 z-30 px-4 py-3.5 sm:px-8">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <BrandLogo variant="wordmark" theme="light" size="md" />
          <div className="flex items-center gap-2 text-xs font-mono">
            <span className="text-[#6B6B6B] hidden sm:inline">
              Already have an account?
            </span>
            <Link
              href="/login"
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-[#1D5A6C] bg-white px-4 py-2 font-bold text-[#1D5A6C] transition hover:bg-[#1D5A6C] hover:text-white"
            >
              <span>Sign in</span>
              <ArrowRight className="h-3 w-3 text-[#D89A3E]" />
            </Link>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 flex items-center justify-center py-8 px-4 sm:px-6">
        <div className="w-full max-w-md rounded-3xl border border-[#D9CFB8] bg-white p-6 sm:p-8 shadow-xl">
          {/* Header */}
          <div className="text-center">
            <h1 className="font-serif text-2xl sm:text-3xl font-bold tracking-tight text-[#103B47]">
              Create your account
            </h1>
            <p className="mt-1 text-xs text-[#6B6B6B] leading-relaxed">
              Join 50,000+ Indian students, verified consultancies, and
              universities worldwide.
            </p>
          </div>

          {/* Role Pill Selector */}
          <div className="mt-5 grid grid-cols-3 gap-1 rounded-xl bg-[#F5EFE0] border border-[#D9CFB8] p-1 text-xs font-semibold font-mono">
            <button
              type="button"
              onClick={() => setRole("student")}
              className={`min-h-[44px] flex items-center justify-center gap-1.5 rounded-lg py-2 transition-all cursor-pointer ${
                role === "student"
                  ? "bg-[#1D5A6C] text-white font-bold shadow-xs"
                  : "text-[#6B6B6B] hover:text-[#103B47]"
              }`}
            >
              <GraduationCap className="h-3.5 w-3.5 text-[#D89A3E]" />
              <span>Student</span>
            </button>
            <button
              type="button"
              onClick={() => setRole("buyer")}
              className={`min-h-[44px] flex items-center justify-center gap-1.5 rounded-lg py-2 transition-all cursor-pointer ${
                role === "buyer"
                  ? "bg-[#1D5A6C] text-white font-bold shadow-xs"
                  : "text-[#6B6B6B] hover:text-[#103B47]"
              }`}
            >
              <Briefcase className="h-3.5 w-3.5 text-[#A8CDBD]" />
              <span>Consultant</span>
            </button>
            <button
              type="button"
              onClick={() => setRole("university")}
              className={`min-h-[44px] flex items-center justify-center gap-1.5 rounded-lg py-2 transition-all cursor-pointer ${
                role === "university"
                  ? "bg-[#1D5A6C] text-white font-bold shadow-xs"
                  : "text-[#6B6B6B] hover:text-[#103B47]"
              }`}
            >
              <Building2 className="h-3.5 w-3.5 text-[#EBC783]" />
              <span>University</span>
            </button>
          </div>

          {/* Confirmation email sent */}
          {verifyEmailSent && (
            <div className="mb-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-800">
              We&apos;ve sent a confirmation link to{" "}
              <strong>{verifyEmailSent}</strong>. Open it to activate your
              account, then{" "}
              <Link href="/login" className="font-bold underline">
                sign in
              </Link>
              .
            </div>
          )}

          {/* Error Alert */}
          {error && (
            <div className="mb-3 rounded-xl border border-rose-200 bg-rose-50 p-2.5 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          {/* Registration Form */}
          <form onSubmit={handleRegister} className="space-y-3.5">
            {/* Name Fields */}
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-mono font-bold uppercase tracking-wider text-[#103B47] mb-1">
                  First Name
                </label>
                <div className="relative rounded-xl border border-[#D9CFB8] bg-[#FDFCF7] transition focus-within:border-[#1D5A6C] focus-within:ring-2 focus-within:ring-[#1D5A6C]/10">
                  <input
                    type="text"
                    required
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="Your name"
                    className="min-h-[44px] w-full rounded-xl py-2 px-3 text-xs text-[#103B47] font-semibold placeholder-[#6B6B6B]/60 focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-mono font-bold uppercase tracking-wider text-[#103B47] mb-1">
                  Last Name
                </label>
                <div className="relative rounded-xl border border-[#D9CFB8] bg-[#FDFCF7] transition focus-within:border-[#1D5A6C] focus-within:ring-2 focus-within:ring-[#1D5A6C]/10">
                  <input
                    type="text"
                    required
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="Your surname"
                    className="min-h-[44px] w-full rounded-xl py-2 px-3 text-xs text-[#103B47] font-semibold placeholder-[#6B6B6B]/60 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Email Field (students sign up with WhatsApp instead) */}
            {!isStudent && (
              <div>
                <label className="block text-[11px] font-mono font-bold uppercase tracking-wider text-[#103B47] mb-1">
                  {role === "university" ? "Institutional Email" : "Work Email"}
                </label>
                <div className="relative rounded-xl border border-[#D9CFB8] bg-[#FDFCF7] transition focus-within:border-[#1D5A6C] focus-within:ring-2 focus-within:ring-[#1D5A6C]/10">
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => handleEmailChange(e.target.value)}
                    placeholder={
                      role === "university"
                        ? "admissions@university.edu"
                        : "director@consultancy.com"
                    }
                    className="min-h-[44px] w-full rounded-xl py-2 px-3 text-xs text-[#103B47] font-semibold placeholder-[#6B6B6B]/60 focus:outline-none"
                  />
                </div>
              </div>
            )}

            {/* Conditional Org / University & Country Fields */}
            {role !== "student" && (
              <div className="space-y-3.5">
                {role === "university" && (
                  <div>
                    <label className="block text-[11px] font-mono font-bold uppercase tracking-wider text-[#103B47] mb-1">
                      Country of Institution{" "}
                      <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative flex items-center rounded-xl border border-[#D9CFB8] bg-[#FDFCF7] px-3 py-1.5 transition focus-within:border-[#1D5A6C] focus-within:ring-2 focus-within:ring-[#1D5A6C]/10 min-h-[44px]">
                      <CountryFlag
                        code={
                          countriesList.find(
                            (c) => c.slug === selectedCountrySlug,
                          )?.code || "DE"
                        }
                        name={
                          countriesList.find(
                            (c) => c.slug === selectedCountrySlug,
                          )?.name
                        }
                        size="sm"
                      />
                      <select
                        aria-label="Select country of institution"
                        value={selectedCountrySlug}
                        onChange={(e) => setSelectedCountrySlug(e.target.value)}
                        className="w-full bg-transparent text-xs font-bold text-[#103B47] focus:outline-none cursor-pointer pl-2"
                      >
                        {countriesList.map((c) => (
                          <option key={c.id} value={c.slug}>
                            {c.name} ({c.tier})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-mono font-bold uppercase tracking-wider text-[#103B47] mb-1">
                    {role === "buyer"
                      ? "Consultancy / Agency Name"
                      : "University / College Name"}
                  </label>
                  <div className="relative rounded-xl border border-[#D9CFB8] bg-[#FDFCF7] transition focus-within:border-[#1D5A6C] focus-within:ring-2 focus-within:ring-[#1D5A6C]/10">
                    <input
                      type="text"
                      required
                      list={
                        role === "university" ? "university-options" : undefined
                      }
                      value={organization}
                      onChange={(e) => handleOrgChange(e.target.value)}
                      placeholder={
                        role === "buyer"
                          ? "Apex Global Admissions"
                          : "e.g. Holland University, University of Toronto..."
                      }
                      className="min-h-[44px] w-full rounded-xl py-2 px-3 text-xs text-[#103B47] font-semibold placeholder-[#6B6B6B]/60 focus:outline-none"
                    />
                    {role === "university" && (
                      <datalist id="university-options">
                        {universitiesList.map((u) => (
                          <option key={u.id} value={u.name}>
                            {[u.city, u.country].filter(Boolean).join(", ")}
                          </option>
                        ))}
                      </datalist>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Phone Field */}
            <div>
              <label className="block text-[11px] font-mono font-bold uppercase tracking-wider text-[#103B47] mb-1">
                {isStudent ? (
                  <>
                    WhatsApp Number <span className="text-rose-500">*</span>
                  </>
                ) : (
                  "WhatsApp / Mobile Number"
                )}
              </label>
              <div className="relative flex rounded-xl border border-[#D9CFB8] bg-[#FDFCF7] transition focus-within:border-[#1D5A6C] focus-within:ring-2 focus-within:ring-[#1D5A6C]/10 min-h-[44px]">
                <span className="flex items-center pl-3 pr-2 text-xs font-mono font-semibold text-[#6B6B6B] border-r border-[#D9CFB8]/60">
                  +91
                </span>
                <input
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  maxLength={10}
                  required={isStudent}
                  value={phone}
                  onChange={(e) => handlePhoneChange(e.target.value)}
                  placeholder="9876543210"
                  className="w-full rounded-r-xl py-2 px-2.5 text-xs text-[#103B47] font-semibold placeholder-[#6B6B6B]/60 focus:outline-none"
                />
                {isStudent && (
                  <button
                    type="button"
                    onClick={handleSendOtp}
                    disabled={otpSending || resendIn > 0}
                    className="shrink-0 m-1 rounded-lg bg-[#1D5A6C] px-3 text-[11px] font-bold text-white transition hover:bg-[#103B47] disabled:opacity-50 cursor-pointer"
                  >
                    {otpSending
                      ? "Sending..."
                      : resendIn > 0
                        ? `Resend in ${resendIn}s`
                        : otpSentTo
                          ? "Resend OTP"
                          : "Send OTP"}
                  </button>
                )}
              </div>
              {isStudent && !otpSentTo && (
                <p className="mt-1 text-[10px] text-[#6B6B6B]">
                  We&apos;ll send a verification code to this number on
                  WhatsApp.
                </p>
              )}
            </div>

            {/* WhatsApp OTP */}
            {isStudent && otpSentTo && (
              <div>
                <label className="block text-[11px] font-mono font-bold uppercase tracking-wider text-[#103B47] mb-1">
                  WhatsApp Verification Code{" "}
                  <span className="text-rose-500">*</span>
                </label>
                <div className="relative rounded-xl border border-[#D9CFB8] bg-[#FDFCF7] transition focus-within:border-[#1D5A6C] focus-within:ring-2 focus-within:ring-[#1D5A6C]/10">
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    required
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                    placeholder="6-digit code"
                    className="min-h-[44px] w-full rounded-xl py-2 px-3 text-xs tracking-[0.3em] text-[#103B47] font-semibold placeholder-[#6B6B6B]/60 placeholder:tracking-normal focus:outline-none"
                  />
                </div>
                <p className="mt-1 text-[10px] text-[#6B6B6B]">
                  Code sent to +91 {otpSentTo} on WhatsApp. It expires in 10
                  minutes.
                </p>
                {devOtp && (
                  <p className="mt-1 text-[10px] font-mono text-amber-700">
                    Test mode (WhatsApp not configured): your code is{" "}
                    <strong>{devOtp}</strong>
                  </p>
                )}
              </div>
            )}

            {/* Password Field */}
            <div>
              <label className="block text-[11px] font-mono font-bold uppercase tracking-wider text-[#103B47] mb-1">
                Password (Min. 8 characters)
              </label>
              <div className="relative rounded-xl border border-[#D9CFB8] bg-[#FDFCF7] transition focus-within:border-[#1D5A6C] focus-within:ring-2 focus-within:ring-[#1D5A6C]/10">
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="min-h-[44px] w-full rounded-xl py-2 px-3 text-xs text-[#103B47] font-semibold placeholder-[#6B6B6B]/60 focus:outline-none"
                />
              </div>
            </div>

            {/* DPDP Consent */}
            <div className="space-y-2 pt-1">
              <label className="flex items-start gap-2 text-xs text-[#6B6B6B] cursor-pointer select-none">
                <input
                  type="checkbox"
                  required
                  checked={dpdpConsent}
                  onChange={(e) => setDpdpConsent(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-[#D9CFB8] text-[#1D5A6C] accent-[#1D5A6C] cursor-pointer shrink-0"
                />
                <span className="text-[11px] leading-tight text-[#6B6B6B]">
                  I agree to the{" "}
                  <span className="text-[#103B47] font-medium underline">
                    Terms
                  </span>{" "}
                  &{" "}
                  <span className="text-[#103B47] font-medium underline">
                    Privacy Policy
                  </span>
                  , consenting to academic data processing under the{" "}
                  <strong className="text-[#103B47] font-semibold">
                    DPDP Act 2023
                  </strong>
                  . <span className="text-rose-500 font-bold">*</span>
                </span>
              </label>

              <label className="flex items-start gap-2 text-xs text-[#6B6B6B] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={marketingOptIn}
                  onChange={(e) => setMarketingOptIn(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-[#D9CFB8] text-[#1D5A6C] accent-[#1D5A6C] cursor-pointer shrink-0"
                />
                <span className="text-[11px] leading-tight text-[#6B6B6B]">
                  Send scholarship deadlines, intake alerts, and visa updates
                  via WhatsApp (Optional).
                </span>
              </label>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={loading}
              className="min-h-[44px] mt-2 w-full rounded-xl bg-[#D89A3E] py-3 text-xs sm:text-sm font-bold text-[#103B47] shadow-md transition hover:bg-[#c4872d] active:scale-[0.99] disabled:opacity-50 cursor-pointer"
            >
              {loading
                ? "Creating account..."
                : `Create ${role === "student" ? "Student" : role === "buyer" ? "Consultant" : "University"} Account →`}
            </button>
          </form>

          {/* Micro Footer inside Card */}
          <div className="mt-5 text-center text-xs text-[#6B6B6B]">
            <span>Already have an account? </span>
            <Link
              href="/login"
              className="font-bold text-[#1D5A6C] hover:underline"
            >
              Sign in →
            </Link>
          </div>
        </div>
      </main>

      {/* Page Footer */}
      <footer className="border-t border-[#D9CFB8]/60 bg-white py-3.5 text-center text-xs font-mono text-[#6B6B6B]">
        © 2026 AbroadRoute
      </footer>
    </div>
  );
}
