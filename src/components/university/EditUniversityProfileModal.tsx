"use client";

import { useEffect, useState } from "react";
import {
  Building2,
  X,
  Save,
  Loader2,
  Award,
  MapPin,
  Coins,
  CheckCircle2,
  ShieldCheck,
  Lock,
} from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import { UniversityMediaUploader } from "@/components/admin/UniversityMediaUploader";
import type { FieldSource, FieldSources } from "@/lib/dataSources";

interface EditUniversityProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialData: {
    id?: string;
    name: string;
    city: string;
    country: string;
    rankingGlobal: number | string;
    rankingNational: number | string;
    tuitionFeeRangeINR: string;
    ieltsMinScore: number | string;
    acceptanceRate: number | string;
    postStudyWorkMonths: number | string;
    intakes: string[];
    // Entry requirements; "" / null = not stated
    ieltsMinBand: number | string;
    toeflMinScore: number | string;
    pteMinScore: number | string;
    duolingoMinScore: number | string;
    minPercentage: number | string;
    maxBacklogs: number | string;
    greGmatRequired: boolean | null;
    apsRequired: boolean | null;
    fourYearDegreeRequired: boolean | null;
    // Campus details; null / "" = not provided
    accommodationAvailable: boolean | null;
    campusAreaAcres: number | string;
    onCampusWorkPermitted: boolean | null;
    logoUrl?: string;
    bannerUrl?: string;
    // Where the requirements are published; "" = not stated
    requirementsSourceUrl?: string;
    requirementsVerifiedOn?: string; // YYYY-MM-DD
    // About & contact; "" = not provided
    details?: Record<DetailKey, string>;
  };
  onSave: (updated: any) => void;
  /** Images save on upload, separately from the form */
  onMediaChange?: () => void;
}

// About & contact fields: [form key, API field, label, placeholder, input type]
const DETAIL_FIELDS = [
  ["websiteUrl", "website_url", "Official Website", "https://www.example.edu", "url"],
  ["admissionsEmail", "admissions_email", "Admissions Email", "admissions@example.edu", "email"],
  ["admissionsPhone", "admissions_phone", "Admissions Phone", "+44 20 1234 5678", "tel"],
  ["establishedYear", "established_year", "Year Founded", "1890", "number"],
  ["totalStudents", "total_students", "Total Students", "25000", "number"],
  ["internationalStudentsPct", "international_students_pct", "International Students (%)", "30", "number"],
] as const;
export type DetailKey =
  | (typeof DETAIL_FIELDS)[number][0]
  | "about"
  | "address";

type YesNo = "" | "yes" | "no";
const toYesNo = (v: boolean | null): YesNo =>
  v === null ? "" : v ? "yes" : "no";
const fromYesNo = (v: YesNo): boolean | null =>
  v === "" ? null : v === "yes";

// Numeric entry requirements: [form key, API field, label, placeholder, step]
const SCORE_FIELDS = [
  ["ieltsMinBand", "ielts_min_band", "IELTS Min. Section Band", "6.0", "0.5"],
  ["toeflMinScore", "toefl_min_score", "Min. TOEFL iBT", "90", "1"],
  ["pteMinScore", "pte_min_score", "Min. PTE Academic", "65", "1"],
  ["duolingoMinScore", "duolingo_min_score", "Min. Duolingo", "115", "1"],
  ["minPercentage", "min_percentage", "Min. Previous Score (%)", "60", "0.1"],
  ["maxBacklogs", "max_backlogs", "Max. Backlogs Allowed", "5", "1"],
] as const;
type ScoreKey = (typeof SCORE_FIELDS)[number][0];

const YES_NO_FIELDS = [
  ["greGmatRequired", "gre_gmat_required", "GRE / GMAT Required"],
  ["apsRequired", "aps_required", "APS Certificate Required"],
  ["fourYearDegreeRequired", "four_year_degree_required", "4-Year Bachelor's Required"],
] as const;
type YesNoKey = (typeof YES_NO_FIELDS)[number][0];

const CAMPUS_YES_NO_FIELDS = [
  ["accommodationAvailable", "accommodation_available", "Hostel / Accommodation"],
  ["onCampusWorkPermitted", "on_campus_work_permitted", "On-Campus Work Permitted"],
] as const;
type CampusYesNoKey = (typeof CAMPUS_YES_NO_FIELDS)[number][0];

// Next to a field's label: who set it. Fields an admin overrode are
// read-only here; universities ask for changes via a change request.
function SourceTag({ source }: { source?: FieldSource }) {
  if (!source) return null;
  if (source.overridden) {
    return (
      <span className="ml-1 inline-flex items-center gap-0.5 rounded-sm bg-rose-50 px-1 text-[9px] font-bold text-rose-700">
        <Lock className="h-2.5 w-2.5" />
        Set by AbroadRoute
      </span>
    );
  }
  if (source.source === "admin") {
    return (
      <span className="ml-1 rounded-sm bg-indigo-50 px-1 text-[9px] font-bold text-indigo-700">
        Added by AbroadRoute
      </span>
    );
  }
  return null;
}

function numberOrNull(value: unknown): number | null {
  if (value === null || value === undefined || String(value).trim() === "") {
    return null;
  }
  const num = Number(value);
  return Number.isNaN(num) ? null : num;
}

export function EditUniversityProfileModal({
  isOpen,
  onClose,
  initialData,
  onSave,
  onMediaChange,
}: EditUniversityProfileModalProps) {
  const [name, setName] = useState(initialData.name || "");
  // Empty when the database has no value; nothing is pre-filled
  const [city, setCity] = useState(initialData.city ?? "");
  const [country, setCountry] = useState(initialData.country ?? "");
  const [rankingGlobal, setRankingGlobal] = useState(
    initialData.rankingGlobal ?? "",
  );
  const [rankingNational, setRankingNational] = useState(
    initialData.rankingNational ?? "",
  );
  const [tuitionFeeRangeINR, setTuitionFeeRangeINR] = useState(
    initialData.tuitionFeeRangeINR ?? "",
  );
  const [ieltsMinScore, setIeltsMinScore] = useState(
    initialData.ieltsMinScore ?? "",
  );
  const [acceptanceRate, setAcceptanceRate] = useState(
    initialData.acceptanceRate ?? "",
  );
  const [postStudyWorkMonths, setPostStudyWorkMonths] = useState(
    initialData.postStudyWorkMonths ?? "",
  );
  const [intakes, setIntakes] = useState(initialData.intakes.join(", "));
  const [scores, setScores] = useState<Record<ScoreKey, string>>(() => {
    const out = {} as Record<ScoreKey, string>;
    for (const [key] of SCORE_FIELDS) out[key] = String(initialData[key] ?? "");
    return out;
  });
  const [yesNo, setYesNo] = useState<Record<YesNoKey, YesNo>>(() => {
    const out = {} as Record<YesNoKey, YesNo>;
    for (const [key] of YES_NO_FIELDS) out[key] = toYesNo(initialData[key]);
    return out;
  });

  const [campusYesNo, setCampusYesNo] = useState<Record<CampusYesNoKey, YesNo>>(() => {
    const out = {} as Record<CampusYesNoKey, YesNo>;
    for (const [key] of CAMPUS_YES_NO_FIELDS) out[key] = toYesNo(initialData[key]);
    return out;
  });
  const [campusAreaAcres, setCampusAreaAcres] = useState(
    String(initialData.campusAreaAcres ?? ""),
  );

  const [sourceUrl, setSourceUrl] = useState(
    initialData.requirementsSourceUrl ?? "",
  );
  const [verifiedOn, setVerifiedOn] = useState(
    initialData.requirementsVerifiedOn ?? "",
  );
  const [details, setDetails] = useState<Record<DetailKey, string>>(() => ({
    about: "",
    address: "",
    websiteUrl: "",
    admissionsEmail: "",
    admissionsPhone: "",
    establishedYear: "",
    totalStudents: "",
    internationalStudentsPct: "",
    ...initialData.details,
  }));
  const setDetail = (key: DetailKey, value: string) =>
    setDetails((prev) => ({ ...prev, [key]: value }));
  const [logoUrl, setLogoUrl] = useState(initialData.logoUrl);
  const [bannerUrl, setBannerUrl] = useState(initialData.bannerUrl);

  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  // Who set each field (admin, university, admin override)
  const [sources, setSources] = useState<FieldSources>({});
  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    (async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) return;
      const res = await fetch("/api/universities/field-sources", {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      const json = await res.json().catch(() => ({}));
      if (active && res.ok && json.success) setSources(json.sources);
    })().catch(() => {});
    return () => {
      active = false;
    };
  }, [isOpen]);
  const locked = (field: string) => !!sources[field]?.overridden;
  const anyLocked = Object.values(sources).some((s) => s.overridden);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    if (!name.trim() || !city.trim()) {
      setErrorMsg("University name and city are required.");
      return;
    }

    setSaving(true);

    const updatedObj = {
      ...initialData,
      name: name.trim(),
      city: city.trim(),
      country: country.trim(),
      // Blank fields are sent as null, which clears them
      rankingGlobal: numberOrNull(rankingGlobal),
      rankingNational: numberOrNull(rankingNational),
      tuitionFeeRangeINR: String(tuitionFeeRangeINR).trim() || null,
      ieltsMinScore: numberOrNull(ieltsMinScore),
      acceptanceRate: numberOrNull(acceptanceRate),
      postStudyWorkMonths: numberOrNull(postStudyWorkMonths),
    };

    // Entry requirements: blank clears a requirement ("not stated")
    const requirements: Record<string, number | boolean | string | null> = {};
    for (const [key, field, label] of SCORE_FIELDS) {
      const raw = scores[key].trim();
      if (raw !== "" && Number.isNaN(Number(raw))) {
        setErrorMsg(`${label} must be a number.`);
        setSaving(false);
        return;
      }
      requirements[field] = raw === "" ? null : Number(raw);
    }
    for (const [key, field] of YES_NO_FIELDS) {
      requirements[field] = fromYesNo(yesNo[key]);
    }
    const source = sourceUrl.trim();
    if (source && !/^https?:\/\//i.test(source)) {
      setErrorMsg("Requirements source must be a link starting with https://");
      setSaving(false);
      return;
    }
    requirements.requirements_source_url = source || null;

    // About & contact: blank clears a field
    for (const [key, field, label, , type] of DETAIL_FIELDS) {
      const raw = details[key].trim();
      if (type === "number" && raw !== "" && Number.isNaN(Number(raw))) {
        setErrorMsg(`${label} must be a number.`);
        setSaving(false);
        return;
      }
      requirements[field] = raw === "" ? null : type === "number" ? Number(raw) : raw;
    }
    requirements.about = details.about.trim() || null;
    requirements.address = details.address.trim() || null;
    requirements.requirements_verified_on = verifiedOn || null;

    // Campus details: blank clears a field
    const area = campusAreaAcres.trim();
    if (area !== "" && !(Number(area) > 0)) {
      setErrorMsg("Campus Area must be a number greater than 0.");
      setSaving(false);
      return;
    }
    requirements.campus_area_acres = area === "" ? null : Number(area);
    for (const [key, field] of CAMPUS_YES_NO_FIELDS) {
      requirements[field] = fromYesNo(campusYesNo[key]);
    }

    try {
      // 1. Persist to Supabase via server API route
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        throw new Error("Your session has expired. Please sign in again.");
      }

      const res = await fetch("/api/universities", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          name: updatedObj.name,
          slug: (initialData.id || updatedObj.name).toLowerCase().replace(/[^a-z0-9]+/g, "-"),
          // City and country are locked here: never sent, so the stored
          // city id (cities.id) is not overwritten with a display name
          ranking_global: updatedObj.rankingGlobal,
          ranking_national: updatedObj.rankingNational,
          tuition_fee_range_inr: updatedObj.tuitionFeeRangeINR,
          ielts_min_score: updatedObj.ieltsMinScore,
          acceptance_rate: updatedObj.acceptanceRate,
          post_study_work_months: updatedObj.postStudyWorkMonths,
          intakes: intakes
            .split(",")
            .map((v) => v.trim())
            .filter(Boolean),
          ...requirements,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to save university profile.");
      }

      onSave(updatedObj);
      setSuccess(true);
      setTimeout(() => {
        setSuccess(false);
        onClose();
      }, 1200);
    } catch (err: any) {
      console.warn("University profile update error:", err);
      setErrorMsg(err?.message || "Failed to save university profile.");
    } finally {
      setSaving(false);
    }
  };

  // After all hooks so their order never changes between renders
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs overflow-y-auto">
      <div className="w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-[#102C57]">
              <Building2 className="h-5 w-5 text-[#EA5C2B]" />
            </div>
            <div>
              <h2 className="text-base font-black text-[#102C57]">
                Edit University Profile
              </h2>
              <p className="text-xs text-slate-500">
                Update official institutional details & criteria
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="mt-5 space-y-4 text-xs">
          {errorMsg && (
            <div className="rounded-xl bg-red-50 p-3 text-red-700 font-bold border border-red-200">
              {errorMsg}
            </div>
          )}

          {anyLocked && (
            <div className="flex gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-[11px] text-rose-800">
              <Lock className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              <span>
                Fields marked <strong>Set by AbroadRoute</strong> are managed
                by our team and can&apos;t be edited here. Send a change
                request if they need updating.
              </span>
            </div>
          )}

          {success && (
            <div className="flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-emerald-800 font-bold border border-emerald-200">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              <span>
                University profile updated successfully! Syncing live...
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block font-bold text-slate-700">
                  University Name
                </label>
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded-md">
                  <Lock className="h-2.5 w-2.5" /> Locked
                </span>
              </div>
              <input
                type="text"
                value={name}
                disabled
                readOnly
                className="w-full rounded-xl border border-slate-200 bg-slate-100/80 px-3 py-2 text-xs text-slate-500 font-semibold cursor-not-allowed select-none outline-none"
                placeholder="e.g. Technical University of Munich"
              />
              <p className="mt-1 text-[10px] text-slate-400">
                Locked after verification. Use Change Requests on your
                Overview tab to ask for a change.
              </p>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block font-bold text-slate-700">
                  City & Location
                </label>
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded-md">
                  <Lock className="h-2.5 w-2.5" /> Locked
                </span>
              </div>
              <input
                type="text"
                value={city ? `${city}${country ? `, ${country}` : ""}` : ""}
                disabled
                readOnly
                className="w-full rounded-xl border border-slate-200 bg-slate-100/80 px-3 py-2 text-xs text-slate-500 font-semibold cursor-not-allowed select-none outline-none"
                placeholder="e.g. Munich, Germany"
              />
              <p className="mt-1 text-[10px] text-slate-400">
                Locked after verification. Use Change Requests on your
                Overview tab to ask for a change.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                QS Global Rank
              {" "}<SourceTag source={sources["ranking_global"]} /></label>
              <input
                type="number"
                value={rankingGlobal}
                disabled={locked("ranking_global")}
                onChange={(e) => setRankingGlobal(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 font-semibold focus:border-[#102C57] focus:ring-1 focus:ring-[#102C57] outline-none"
                placeholder="28"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                National Rank
              {" "}<SourceTag source={sources["ranking_national"]} /></label>
              <input
                type="number"
                value={rankingNational}
                disabled={locked("ranking_national")}
                onChange={(e) => setRankingNational(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 font-semibold focus:border-[#102C57] focus:ring-1 focus:ring-[#102C57] outline-none"
                placeholder="1"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Min. IELTS (Overall)
              {" "}<SourceTag source={sources["ielts_min_score"]} /></label>
              <input
                type="text"
                value={ieltsMinScore}
                disabled={locked("ielts_min_score")}
                onChange={(e) => setIeltsMinScore(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 font-semibold focus:border-[#102C57] focus:ring-1 focus:ring-[#102C57] outline-none"
                placeholder="6.5"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Tuition Fee Range
              {" "}<SourceTag source={sources["tuition_fee_range_inr"]} /></label>
              <input
                type="text"
                value={tuitionFeeRangeINR}
                disabled={locked("tuition_fee_range_inr")}
                onChange={(e) => setTuitionFeeRangeINR(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 font-semibold focus:border-[#102C57] focus:ring-1 focus:ring-[#102C57] outline-none"
                placeholder="€0 (Public University) or ₹15-25L/yr"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Acceptance Rate %
              {" "}<SourceTag source={sources["acceptance_rate"]} /></label>
              <input
                type="text"
                value={acceptanceRate}
                disabled={locked("acceptance_rate")}
                onChange={(e) => setAcceptanceRate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 font-semibold focus:border-[#102C57] focus:ring-1 focus:ring-[#102C57] outline-none"
                placeholder="8"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                PSW Visa (Months)
              {" "}<SourceTag source={sources["post_study_work_months"]} /></label>
              <input
                type="text"
                value={postStudyWorkMonths}
                disabled={locked("post_study_work_months")}
                onChange={(e) => setPostStudyWorkMonths(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 font-semibold focus:border-[#102C57] focus:ring-1 focus:ring-[#102C57] outline-none"
                placeholder="18"
              />
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Intake Semesters
            {" "}<SourceTag source={sources["intakes"]} /></label>
            <input
              type="text"
              maxLength={300}
              value={intakes}
              disabled={locked("intakes")}
              onChange={(e) => setIntakes(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 font-semibold focus:border-[#102C57] focus:ring-1 focus:ring-[#102C57] outline-none"
              placeholder="e.g. Fall, Spring"
            />
            <p className="mt-1 text-[10px] text-slate-400">
              Separate intakes with commas. Leave blank if not stated.
            </p>
          </div>

          {initialData.id && (
            <div className="border-t border-slate-100 pt-4">
              <h3 className="font-black text-[#102C57]">Images</h3>
              <p className="mt-0.5 mb-2 text-[10px] text-slate-400">
                Shown on your university page. Images save as soon as they are
                uploaded or removed.
              </p>
              <div className="grid grid-cols-[auto_1fr] gap-4">
                <UniversityMediaUploader
                  slug={initialData.id}
                  kind="logo"
                  url={logoUrl}
                  onChange={(url) => {
                    setLogoUrl(url);
                    onMediaChange?.();
                  }}
                />
                <UniversityMediaUploader
                  slug={initialData.id}
                  kind="banner"
                  url={bannerUrl}
                  onChange={(url) => {
                    setBannerUrl(url);
                    onMediaChange?.();
                  }}
                />
              </div>
            </div>
          )}

          {/* About & contact: shown on the public university page */}
          <div className="border-t border-slate-100 pt-4">
            <h3 className="font-black text-[#102C57]">About &amp; Contact</h3>
            <p className="mt-0.5 text-[10px] text-slate-400">
              Shown on your university page. Leave a field blank if you
              don&apos;t want to share it.
            </p>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              About the University
            {" "}<SourceTag source={sources["about"]} /></label>
            <textarea
              rows={4}
              maxLength={5000}
              value={details.about}
              disabled={locked("about")}
              onChange={(e) => setDetail("about", e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-[#102C57] focus:ring-1 focus:ring-[#102C57] outline-none"
              placeholder="A short introduction for students: history, strengths, campus life."
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {DETAIL_FIELDS.map(([key, field, label, placeholder, type]) => (
              <div key={key}>
                <label className="block font-bold text-slate-700 mb-1">
                  {label}
                {" "}<SourceTag source={sources[field]} /></label>
                <input
                  type={type === "number" ? "text" : type}
                  inputMode={type === "number" ? "decimal" : undefined}
                  maxLength={type === "number" ? 12 : 255}
                  value={details[key]}
                  disabled={locked(field)}
                  onChange={(e) => setDetail(key, e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 font-semibold focus:border-[#102C57] focus:ring-1 focus:ring-[#102C57] outline-none"
                  placeholder={placeholder}
                />
              </div>
            ))}
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Campus Address
            {" "}<SourceTag source={sources["address"]} /></label>
            <textarea
              rows={2}
              maxLength={500}
              value={details.address}
              disabled={locked("address")}
              onChange={(e) => setDetail("address", e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-[#102C57] focus:ring-1 focus:ring-[#102C57] outline-none"
              placeholder="Main campus postal address"
            />
          </div>

          {/* Campus details: shown on the public page and in Compare */}
          <div className="border-t border-slate-100 pt-4">
            <h3 className="font-black text-[#102C57]">Campus &amp; Student Life</h3>
            <p className="mt-0.5 text-[10px] text-slate-400">
              Shown on your university page and in Compare Universities.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Campus Area (acres)
              {" "}<SourceTag source={sources["campus_area_acres"]} /></label>
              <input
                type="text"
                inputMode="decimal"
                maxLength={12}
                value={campusAreaAcres}
                disabled={locked("campus_area_acres")}
                onChange={(e) => setCampusAreaAcres(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 font-semibold focus:border-[#102C57] focus:ring-1 focus:ring-[#102C57] outline-none"
                placeholder="250"
              />
            </div>
            {CAMPUS_YES_NO_FIELDS.map(([key, field, label]) => (
              <div key={key}>
                <label className="block font-bold text-slate-700 mb-1">
                  {label}
                {" "}<SourceTag source={sources[field]} /></label>
                <select
                  value={campusYesNo[key]}
                  disabled={locked(field)}
                  onChange={(e) =>
                    setCampusYesNo((prev) => ({
                      ...prev,
                      [key]: e.target.value as YesNo,
                    }))
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 font-semibold focus:border-[#102C57] focus:ring-1 focus:ring-[#102C57] outline-none"
                >
                  <option value="">Not stated</option>
                  <option value="yes">Yes</option>
                  <option value="no">No</option>
                </select>
              </div>
            ))}
          </div>

          {/* Entry requirements: shown in Compare and the Eligibility Checker */}
          <div className="border-t border-slate-100 pt-4">
            <h3 className="font-black text-[#102C57]">Entry Requirements</h3>
            <p className="mt-0.5 text-[10px] text-slate-400">
              Used by Compare Courses and the Eligibility Checker. Leave a
              field blank if you don&apos;t set that requirement.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {SCORE_FIELDS.map(([key, field, label, placeholder, step]) => (
              <div key={key}>
                <label className="block font-bold text-slate-700 mb-1">
                  {label}
                {" "}<SourceTag source={sources[field]} /></label>
                <input
                  type="number"
                  min={0}
                  step={step}
                  value={scores[key]}
                  disabled={locked(field)}
                  onChange={(e) =>
                    setScores((prev) => ({ ...prev, [key]: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 font-semibold focus:border-[#102C57] focus:ring-1 focus:ring-[#102C57] outline-none"
                  placeholder={placeholder}
                />
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {YES_NO_FIELDS.map(([key, field, label]) => (
              <div key={key}>
                <label className="block font-bold text-slate-700 mb-1">
                  {label}
                {" "}<SourceTag source={sources[field]} /></label>
                <select
                  value={yesNo[key]}
                  disabled={locked(field)}
                  onChange={(e) =>
                    setYesNo((prev) => ({
                      ...prev,
                      [key]: e.target.value as YesNo,
                    }))
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 font-semibold focus:border-[#102C57] focus:ring-1 focus:ring-[#102C57] outline-none"
                >
                  <option value="">Not stated</option>
                  <option value="yes">Yes</option>
                  <option value="no">No</option>
                </select>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block font-bold text-slate-700 mb-1">
                Requirements Source
              {" "}<SourceTag source={sources["requirements_source_url"]} /></label>
              <input
                type="url"
                maxLength={500}
                value={sourceUrl}
                disabled={locked("requirements_source_url")}
                onChange={(e) => setSourceUrl(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 font-semibold focus:border-[#102C57] focus:ring-1 focus:ring-[#102C57] outline-none"
                placeholder="https:// your official admissions page"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Last Checked On
              {" "}<SourceTag source={sources["requirements_verified_on"]} /></label>
              <input
                type="date"
                value={verifiedOn}
                disabled={locked("requirements_verified_on")}
                onChange={(e) => setVerifiedOn(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 font-semibold focus:border-[#102C57] focus:ring-1 focus:ring-[#102C57] outline-none"
              />
            </div>
          </div>

          <div className="mt-6 flex justify-end gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-2 font-bold text-slate-600 hover:bg-slate-50 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-1.5 rounded-xl bg-[#102C57] px-5 py-2 font-bold text-white hover:bg-[#0c2242] transition cursor-pointer shadow-sm"
            >
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin text-[#EA5C2B]" />
                  <span>Saving Profile...</span>
                </>
              ) : (
                <>
                  <Save className="h-4 w-4 text-[#EA5C2B]" />
                  <span>Save Profile Changes</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
