"use client";

import { useRef, useState } from "react";
import { LeadConsentCheckbox } from "@/components/ui/ConsentText";
import { LEAD_NOTICE, newSubmissionId } from "@/lib/consent/notices";
import { CheckCircle2, ArrowRight, Loader2, ShieldCheck } from "lucide-react";

interface ProgramOption {
  id: string;
  slug: string;
  name: string;
}

interface CountryInquiryFormProps {
  countryName: string;
  countrySlug: string;
  availablePrograms: ProgramOption[];
}

export function CountryInquiryForm({
  countryName,
  countrySlug,
  availablePrograms,
}: CountryInquiryFormProps) {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [targetProgram, setTargetProgram] = useState(
    availablePrograms[0]?.slug ?? "",
  );
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [consent, setConsent] = useState(false);
  // One id per submission, kept across retries so the server never saves it twice
  const submissionId = useRef("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    const cleanPhone = phone.replace(/\D/g, "");
    if (!cleanPhone.match(/^[6-9]\d{9}$/)) {
      setErrorMsg(
        "Please enter a valid 10-digit Indian mobile number (e.g. 9876543210).",
      );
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
          formSource: "country-inquiry",
          fullName: fullName.trim(),
          email: email.trim(),
          phone: cleanPhone,
          countryTarget: countrySlug || undefined,
          programTarget: targetProgram,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Submission failed");

      setSubmitted(true);
      submissionId.current = "";
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to submit guidance request.");
    } finally {
      setLoading(false);
    }
  };

  if (submitted) {
    return (
      <div className="rounded-2xl border border-sage-200 bg-sage-50/70 p-6 text-center shadow-lg">
        <CheckCircle2 className="mx-auto h-10 w-10 text-sage-600" />
        <h3 className="mt-2 text-sm font-bold text-[#103B47] font-display">
          Guidance Request Submitted!
        </h3>
        <p className="mt-1 text-xs text-ink-600 leading-relaxed font-sans">
          Thank you, <strong className="text-[#103B47]">{fullName}</strong>. An
          expert advisor for{" "}
          <strong className="text-[#1D5A6C]">{countryName}</strong> will contact
          you via WhatsApp/Phone within 24 hours.
        </p>
        <div className="mt-4 rounded-xl bg-white p-3 border border-sage-100 text-[11px] text-ink-500">
          Your request is saved securely. You can track it in your{" "}
          <a
            href="/dashboard/student"
            className="font-bold text-[#D89A3E] underline"
          >
            Student Dashboard
          </a>
          .
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-[#D9CFB8] bg-white p-6 shadow-xl sticky top-24">
      <div className="flex items-center gap-2">
        <span className="text-sm font-bold text-[#D89A3E]">✦</span>
        <h3 className="text-sm font-bold text-[#103B47] font-display">
          Free {countryName} Counselling
        </h3>
      </div>
      <p className="mt-1 text-xs text-ink-500 font-sans">
        Get personalized shortlist, tuition waivers, and visa guidance.
      </p>

      {errorMsg && (
        <div className="mt-3 rounded-lg border border-copper-200 bg-copper-50 p-2.5 text-xs font-semibold text-copper-700">
          {errorMsg}
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-4 space-y-3.5 text-xs">
        <div>
          <label className="block text-[11px] font-semibold text-[#103B47] mb-1 font-mono">
            Full Name
          </label>
          <input
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Your name"
            className="w-full min-h-[44px] rounded-xl border border-[#D9CFB8] px-3.5 py-2 text-xs text-ink-800 focus:outline-none focus:border-[#1D5A6C] focus:ring-1 focus:ring-[#1D5A6C]"
          />
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-[#103B47] mb-1 font-mono">
            Email Address
          </label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="student@example.com"
            className="w-full min-h-[44px] rounded-xl border border-[#D9CFB8] px-3.5 py-2 text-xs text-ink-800 focus:outline-none focus:border-[#1D5A6C] focus:ring-1 focus:ring-[#1D5A6C]"
          />
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-[#103B47] mb-1 font-mono">
            WhatsApp / Phone (+91)
          </label>
          <input
            type="tel"
            required
            maxLength={10}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="9876543210"
            className="w-full min-h-[44px] rounded-xl border border-[#D9CFB8] px-3.5 py-2 text-xs text-ink-800 focus:outline-none focus:border-[#1D5A6C] focus:ring-1 focus:ring-[#1D5A6C]"
          />
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-[#103B47] mb-1 font-mono">
            Target Program
          </label>
          <select
            value={targetProgram}
            onChange={(e) => setTargetProgram(e.target.value)}
            className="w-full min-h-[44px] rounded-xl border border-[#D9CFB8] px-3.5 py-2 text-xs text-ink-800 focus:outline-none focus:border-[#1D5A6C] bg-white cursor-pointer"
          >
            {availablePrograms.map((p) => (
              <option key={p.id} value={p.slug}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        <LeadConsentCheckbox
          notice={LEAD_NOTICE}
          checked={consent}
          onChange={setConsent}
        />

        <button
          type="submit"
          disabled={loading}
          className="mt-2 w-full min-h-[44px] rounded-xl bg-[#D89A3E] py-3 text-xs font-bold text-[#103B47] shadow-md hover:bg-[#EBC783] active:scale-98 transition flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin text-[#103B47]" />
              <span>Submitting...</span>
            </>
          ) : (
            <>
              <span>Get Free {countryName} Guidance</span>
              <ArrowRight className="h-3.5 w-3.5 text-[#103B47]" />
            </>
          )}
        </button>
      </form>

      <div className="mt-4 pt-4 border-t border-[#D9CFB8]/40 flex items-center justify-center gap-1 text-[10px] text-ink-400">
        <ShieldCheck className="h-3.5 w-3.5 text-sage-600" />
        <span>Verified Advisors • No Spam Guarantee</span>
      </div>
    </div>
  );
}

export default CountryInquiryForm;
