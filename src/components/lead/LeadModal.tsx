"use client";

import { useState, useEffect, useRef } from "react";
import { LeadConsentCheckbox } from "@/components/ui/ConsentText";
import { LEAD_NOTICE, newSubmissionId } from "@/lib/consent/notices";
import {
  X,
  CheckCircle,
  ShieldCheck,
  ArrowRight,
  Loader2,
} from "lucide-react";
import { AIStar } from "@/components/ui/BrandSignatures";
import {
  fetchLiveCountries,
  fetchLivePrograms,
} from "@/lib/supabase/dataFetchers";
import { Country, Program } from "@/types";
import { useSiteStats } from "@/lib/useSiteStats";

interface LeadModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultCountry?: string;
}

function safeJsonStringify(obj: Record<string, any>): string {
  try {
    // Strings and numbers as text, booleans kept as booleans (the API checks
    // consent === true, so "true" would be refused); anything else is left out.
    const clean: Record<string, string | boolean> = {};
    for (const k in obj) {
      const v = obj[k];
      if (typeof v === "boolean") {
        clean[k] = v;
      } else if (typeof v === "string" || typeof v === "number") {
        clean[k] = String(v);
      }
    }
    return JSON.stringify(clean);
  } catch {
    return "{}";
  }
}

// Next few Fall / Spring intakes, worked out from today's date
function upcomingIntakes(count = 4): string[] {
  const now = new Date();
  let year = now.getFullYear();
  // After June the next open intake is Spring of the following year
  let term: "Spring" | "Fall" = now.getMonth() < 6 ? "Fall" : "Spring";
  if (term === "Spring") year += 1;
  const list: string[] = [];
  while (list.length < count) {
    list.push(`${term} ${year}`);
    if (term === "Fall") {
      term = "Spring";
      year += 1;
    } else {
      term = "Fall";
    }
  }
  return list;
}

export function LeadModal({ isOpen, onClose, defaultCountry }: LeadModalProps) {
  const siteStats = useSiteStats();
  const initialCountry = typeof defaultCountry === "string" ? defaultCountry : "";
  const [countriesList, setCountriesList] = useState<Country[]>([]);
  const [programsList, setProgramsList] = useState<Program[]>([]);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [countryTarget, setCountryTarget] = useState(initialCountry);
  // Nothing pre-selected: the student's own answers only
  const [programTarget, setProgramTarget] = useState("");
  const [budgetRangeINR, setBudgetRangeINR] = useState("");
  const [intakeYear, setIntakeYear] = useState("");

  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [consent, setConsent] = useState(false);
  // One id per submission, kept across retries so the server never saves it twice
  const submissionId = useRef("");

  useEffect(() => {
    fetchLiveCountries().then((c) => {
      if (c && c.length > 0) {
        setCountriesList(c);
        // A default given by name ("United Kingdom") becomes that country's slug; one we
        // don't list is dropped rather than sent (leads.country_target must be a country id)
        setCountryTarget((current) => {
          if (!current) return current;
          const key = current.trim().toLowerCase();
          const match = c.find(
            (country) => country.slug === key || country.name.toLowerCase() === key,
          );
          return match?.slug ?? "";
        });
      }
    });
    fetchLivePrograms().then((p) => {
      if (p && p.length > 0) setProgramsList(p);
    });
  }, []);

  useEffect(() => {
    if (isOpen) {
      setErrorMsg("");
      setSubmitted(false);
      if (typeof defaultCountry === "string" && defaultCountry) {
        setCountryTarget(defaultCountry);
      }
    }
  }, [isOpen, defaultCountry]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    if (!phone.match(/^[6-9]\d{9}$/)) {
      setErrorMsg(
        "Please enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.",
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
      const payload = {
        consent,
        submissionId: submissionId.current,
        formSource: "lead-modal",
        fullName: String(fullName || ""),
        email: String(email || ""),
        phone: String(phone || ""),
        countryTarget: countryTarget || undefined,
        programTarget,
        budgetRangeINR: budgetRangeINR || undefined,
        intakeYear: intakeYear || undefined,
      };

      const res = await fetch("/api/leads/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: safeJsonStringify(payload),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Submission failed");
      }

      setSubmitted(true);
      submissionId.current = "";
      setConsent(false);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Something went wrong. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-900/60 p-4 backdrop-blur-xs">
      <div className="relative w-full max-w-lg rounded-3xl border border-ink-200 bg-white p-6 shadow-2xl sm:p-8">
        <button
          onClick={onClose}
          className="absolute right-5 top-5 flex h-8 w-8 items-center justify-center rounded-full bg-ink-100 text-ink-500 hover:bg-ink-200"
        >
          <X className="h-4 w-4" />
        </button>

        {submitted ? (
          <div className="py-8 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-sage-50 text-sage-600">
              <CheckCircle className="h-8 w-8" />
            </div>
            <h3 className="mt-4 text-xl font-extrabold text-[#1D5A6C]">
              Application Profile Received!
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-ink-600">
              Thank you,{" "}
              <span className="font-semibold text-ink-900">{fullName}</span>.
              A certified university admissions counselor will review your
              profile for{" "}
              <span className="font-semibold text-ink-900">
                {(typeof countryTarget === "string"
                  ? countryTarget
                  : "GERMANY"
                ).toUpperCase()}
              </span>{" "}
              and connect via WhatsApp/Phone within 24 hours.
            </p>
            <button
              onClick={() => {
                setSubmitted(false);
                onClose();
              }}
              className="mt-6 rounded-xl bg-[#1D5A6C] px-6 py-2.5 text-xs font-bold text-white hover:bg-[#103B47]"
            >
              Done & Return to Site
            </button>
          </div>
        ) : (
          <div>
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-copper-100 text-[#D89A3E]">
                <AIStar className="h-3.5 w-3.5" />
              </span>
              <span className="text-xs font-bold uppercase tracking-wider text-[#D89A3E]">
                Fast Track Evaluation
              </span>
            </div>

            <h3 className="mt-2 text-xl font-black text-[#1D5A6C]">
              Get Matched with Top Global Universities
            </h3>
            <p className="mt-1 text-xs text-ink-500">
              Zero fee. Eligibility check across{" "}
              {siteStats.countries > 0 && siteStats.programs > 0
                ? `${siteStats.countries} destinations & ${siteStats.programs} study streams`
                : "our destinations & study streams"}
              .
            </p>

            {errorMsg && (
              <div className="mt-3 rounded-xl bg-copper-50 p-2.5 text-xs font-medium text-copper-700">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-3.5 text-xs">
              {/* Name */}
              <div>
                <label className="block font-bold text-ink-700">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Rahul Sharma"
                  className="mt-1 w-full rounded-xl border border-ink-200 px-3.5 py-2.5 text-ink-800 focus:border-[#1D5A6C] focus:outline-none"
                />
              </div>

              {/* Email & Phone */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block font-bold text-ink-700">
                    Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="mt-1 w-full rounded-xl border border-ink-200 px-3.5 py-2.5 text-ink-800 focus:border-[#1D5A6C] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-ink-700">
                    Mobile Number (India) *
                  </label>
                  <div className="mt-1 flex rounded-xl border border-ink-200 focus-within:border-[#1D5A6C]">
                    <span className="flex items-center rounded-l-xl bg-ink-50 px-2.5 text-ink-500 font-semibold">
                      🇮🇳 +91
                    </span>
                    <input
                      type="tel"
                      required
                      maxLength={10}
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="9876543210"
                      className="w-full rounded-r-xl px-3 py-2 text-ink-800 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Target Country & Program */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block font-bold text-ink-700">
                    Target Country
                  </label>
                  <select
                    value={countryTarget}
                    onChange={(e) => setCountryTarget(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-ink-200 bg-white px-3 py-2.5 text-ink-800 focus:border-[#1D5A6C] focus:outline-none"
                  >
                    <option value="">Select country</option>
                    {countriesList.map((c) => (
                      <option key={c.id} value={c.slug}>
                        {[c.flagEmoji, c.name].filter(Boolean).join(" ")}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-ink-700">
                    Program / Degree
                  </label>
                  <select
                    required
                    value={programTarget}
                    onChange={(e) => setProgramTarget(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-ink-200 bg-white px-3 py-2.5 text-ink-800 focus:border-[#1D5A6C] focus:outline-none"
                  >
                    <option value="">Select program</option>
                    {programsList.map((p) => (
                      <option key={p.id} value={p.slug}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Budget & Intake */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block font-bold text-ink-700">
                    Estimated Budget
                  </label>
                  <select
                    value={budgetRangeINR}
                    onChange={(e) => setBudgetRangeINR(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-ink-200 bg-white px-3 py-2.5 text-ink-800 focus:border-[#1D5A6C] focus:outline-none"
                  >
                    <option value="">Select budget</option>
                    <option value="under-15Lakhs">Under ₹15 Lakhs</option>
                    <option value="15-25Lakhs">₹15 - 25 Lakhs</option>
                    <option value="25-40Lakhs">₹25 - 40 Lakhs</option>
                    <option value="40Lakhs+">₹40 Lakhs +</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-ink-700">
                    Target Intake
                  </label>
                  <select
                    value={intakeYear}
                    onChange={(e) => setIntakeYear(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-ink-200 bg-white px-3 py-2.5 text-ink-800 focus:border-[#1D5A6C] focus:outline-none"
                  >
                    <option value="">Select intake</option>
                    {upcomingIntakes().map((intake) => (
                      <option key={intake} value={intake}>
                        {intake}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="pt-1">
                <LeadConsentCheckbox
                  notice={LEAD_NOTICE}
                  checked={consent}
                  onChange={setConsent}
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[#1D5A6C] py-3 text-xs font-bold text-white shadow-md transition hover:bg-[#103B47] disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Submitting Application...
                  </>
                ) : (
                  <>
                    Connect with Certified Counselor
                    <ArrowRight className="h-4 w-4 text-[#D89A3E]" />
                  </>
                )}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
