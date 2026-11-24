"use client";

import { useEffect, useRef, useState } from "react";
import { LeadConsentCheckbox } from "@/components/ui/ConsentText";
import { LEAD_NOTICE, newSubmissionId } from "@/lib/consent/notices";
import { X, CheckCircle, Loader2, ArrowRight } from "lucide-react";
import { fetchLiveCountries, fetchLivePrograms } from "@/lib/supabase/dataFetchers";
import { useAuth } from "@/lib/auth/AuthContext";
import { Country, Program } from "@/types";

// Signup stores the number as "+91XXXXXXXXXX"; the leads API wants the 10 digits
function accountPhone(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const digits = raw.replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "");
  return /^[6-9]\d{9}$/.test(digits) ? digits : "";
}

// Counsellor review for a logged-in student: name, email and phone come
// from their account, so only the target country and program are asked
export function ProfileReviewModal({
  onClose,
  defaultCountry,
  defaultProgram,
}: {
  onClose: () => void;
  defaultCountry?: string;
  defaultProgram?: string;
}) {
  const { user } = useAuth();
  const savedPhone = accountPhone(user?.phone ?? user?.user_metadata?.phone);

  const [countries, setCountries] = useState<Country[]>([]);
  const [programs, setPrograms] = useState<Program[]>([]);
  const [countryTarget, setCountryTarget] = useState(defaultCountry ?? "");
  const [programTarget, setProgramTarget] = useState(defaultProgram ?? "");
  // Only shown when the account has no usable mobile number
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [consent, setConsent] = useState(false);
  // One id per submission, kept across retries so the server never saves it twice
  const submissionId = useRef("");

  useEffect(() => {
    fetchLiveCountries().then((c) => {
      if (!c) return;
      setCountries(c);
      // Callers may pass a country id rather than its slug
      setCountryTarget((current) => c.find((x) => x.id === current)?.slug ?? current);
    });
    fetchLivePrograms().then((p) => p && setPrograms(p));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    const finalPhone = savedPhone || phone.replace(/\D/g, "");
    if (!/^[6-9]\d{9}$/.test(finalPhone)) {
      setErrorMsg("Please enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.");
      return;
    }

    if (!consent) {
      setErrorMsg("Please accept the consent to continue.");
      return;
    }

    setLoading(true);
    submissionId.current ||= newSubmissionId();
    try {
      const res = await fetch("/api/leads/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          consent,
          submissionId: submissionId.current,
          formSource: "profile-review",
          fullName: user?.name || user?.email.split("@")[0] || "",
          email: user?.email ?? "",
          phone: finalPhone,
          countryTarget: countryTarget || undefined,
          programTarget,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Submission failed");
      setSubmitted(true);
      submissionId.current = "";
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-950/70 p-4 backdrop-blur-xs">
      <div className="relative w-full max-w-md rounded-3xl border border-[#D9CFB8] bg-[#FDFCF7] p-6 shadow-2xl sm:p-8">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-5 top-5 flex h-8 w-8 items-center justify-center rounded-full bg-[#F5EFE0] text-[#6B6B6B] hover:bg-[#D9CFB8] cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>

        {submitted ? (
          <div className="py-6 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#A8CDBD]/20 text-[#1D5A6C]">
              <CheckCircle className="h-8 w-8" />
            </div>
            <h3 className="mt-4 text-xl font-extrabold text-[#103B47]">Request received</h3>
            <p className="mt-2 text-xs leading-relaxed text-[#6B6B6B]">
              A counsellor will review your profile and contact you at{" "}
              <span className="font-semibold text-[#103B47]">{user?.email}</span> within 24 hours.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-6 min-h-[44px] rounded-xl bg-[#103B47] px-6 py-2.5 text-xs font-bold text-white hover:bg-[#1D5A6C] cursor-pointer"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 text-xs">
            <div>
              <h3 className="text-xl font-extrabold text-[#103B47]">Get a counsellor review</h3>
              <p className="mt-1 text-[#6B6B6B]">
                We&apos;ll use the details on your account ({user?.email}).
              </p>
            </div>

            {errorMsg && (
              <div className="rounded-xl bg-copper-50 p-2.5 font-medium text-copper-700">{errorMsg}</div>
            )}

            <div>
              <label className="block font-bold text-[#103B47]">Target Country</label>
              <select
                value={countryTarget}
                onChange={(e) => setCountryTarget(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#D9CFB8] bg-white px-3 py-2.5 text-[#103B47] focus:border-[#1D5A6C] focus:outline-none"
              >
                <option value="">Select country</option>
                {countries.map((c) => (
                  <option key={c.id} value={c.slug}>
                    {[c.flagEmoji, c.name].filter(Boolean).join(" ")}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-[#103B47]">Program / Degree *</label>
              <select
                required
                value={programTarget}
                onChange={(e) => setProgramTarget(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#D9CFB8] bg-white px-3 py-2.5 text-[#103B47] focus:border-[#1D5A6C] focus:outline-none"
              >
                <option value="">Select program</option>
                {programs.map((p) => (
                  <option key={p.id} value={p.slug}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            {!savedPhone && (
              <div>
                <label className="block font-bold text-[#103B47]">Mobile Number (India) *</label>
                <input
                  type="tel"
                  required
                  maxLength={10}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="9876543210"
                  className="mt-1 w-full rounded-xl border border-[#D9CFB8] bg-white px-3 py-2.5 text-[#103B47] focus:border-[#1D5A6C] focus:outline-none"
                />
              </div>
            )}

            <LeadConsentCheckbox
              notice={LEAD_NOTICE}
              checked={consent}
              onChange={setConsent}
            />

            <button
              type="submit"
              disabled={loading}
              className="min-h-[44px] w-full flex items-center justify-center gap-2 rounded-xl bg-[#D89A3E] py-3 font-bold text-[#103B47] shadow-md hover:bg-[#EBC783] transition disabled:opacity-50 cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Submitting…
                </>
              ) : (
                <>
                  Request Review
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
