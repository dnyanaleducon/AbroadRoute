"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Building2,
  X,
  Plus,
  Trash2,
  DollarSign,
  Award,
  ShieldCheck,
  ArrowRight,
  Sparkles,
  Search,
  Calendar,
  Layers,
  SlidersHorizontal,
  Trees,
} from "lucide-react";
import type { CompareUniversity } from "@/lib/compareTypes";
import { useHomeModals } from "@/components/home/HomeClientContext";
import { CountryFlag } from "@/components/ui/CountryFlag";
import { NotProvided } from "./NotProvided";
import { ProfileReviewModal } from "./ProfileReviewModal";
import { useAuth } from "@/lib/auth/AuthContext";

const MAX_COMPARE = 5;
const MAX_SCHOLARSHIPS_SHOWN = 3;
// Universities kept across the login round trip for shortlist help
const SAVED_SELECTION_KEY = "compare-universities-selection";
const LOGIN_HREF = "/login?redirect=/compare/universities";

const locationOf = (uni: CompareUniversity) =>
  [uni.city, uni.countryName].filter(Boolean).join(", ");

export function UniversityCompareClient() {
  const homeModals = useHomeModals();
  const { isLoggedIn, isLoading: authLoading } = useAuth();
  const router = useRouter();
  const [reviewOpen, setReviewOpen] = useState(false);
  const [allUniversities, setAllUniversities] = useState<CompareUniversity[]>(
    [],
  );
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [selectedSlugs, setSelectedSlugs] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [isSelectorOpen, setIsSelectorOpen] = useState(false);
  const [highlightDifferences, setHighlightDifferences] = useState(false);

  useEffect(() => {
    async function loadUniversities() {
      try {
        const res = await fetch("/api/compare/universities");
        const json = await res.json();
        if (!res.ok || !Array.isArray(json.universities)) {
          throw new Error(json.error || "Failed to load universities");
        }
        const list: CompareUniversity[] = json.universities;
        setAllUniversities(list);
        // The visitor's picks from before logging in, else the top-ranked
        // universities (API returns them ranked)
        let saved: string[] = [];
        try {
          const raw = sessionStorage.getItem(SAVED_SELECTION_KEY);
          sessionStorage.removeItem(SAVED_SELECTION_KEY);
          const parsed = raw ? JSON.parse(raw) : null;
          if (Array.isArray(parsed)) {
            saved = parsed
              .filter((slug) => list.some((u) => u.slug === slug))
              .slice(0, MAX_COMPARE);
          }
        } catch {
          // Storage unavailable or corrupt: use the defaults
        }
        setSelectedSlugs(
          saved.length > 0
            ? saved
            : list.slice(0, MAX_COMPARE).map((u) => u.slug),
        );
      } catch (err) {
        console.warn("Compare universities fetch error:", err);
        setLoadError(true);
      } finally {
        setIsLoading(false);
      }
    }
    loadUniversities();
  }, []);

  const activeUnis = selectedSlugs
    .map((slug) => allUniversities.find((u) => u.slug === slug))
    .filter(Boolean) as CompareUniversity[];

  // Pre-fill the review's country when every compared university shares one
  const sharedCountry = activeUnis.every(
    (u) => u.countryId && u.countryId === activeUnis[0]?.countryId,
  )
    ? (activeUnis[0]?.countryId ?? undefined)
    : undefined;

  // Shortlist help is for signed-in students; visitors log in first and
  // come back to the same comparison
  const requestShortlistHelp = () => {
    if (isLoggedIn) {
      setReviewOpen(true);
      return;
    }
    try {
      sessionStorage.setItem(SAVED_SELECTION_KEY, JSON.stringify(selectedSlugs));
    } catch {
      // Storage unavailable: the visitor re-adds universities
    }
    router.push(LOGIN_HREF);
  };

  const addUniversity = (slug: string) => {
    if (
      activeUnis.length < MAX_COMPARE &&
      !activeUnis.some((u) => u.slug === slug)
    ) {
      setSelectedSlugs([...activeUnis.map((u) => u.slug), slug]);
      setIsSelectorOpen(false);
      setSearchQuery("");
    }
  };

  const removeUniversity = (slug: string) => {
    if (activeUnis.length > 1) {
      setSelectedSlugs(
        activeUnis.filter((u) => u.slug !== slug).map((u) => u.slug),
      );
    }
  };

  const availableUnis = allUniversities.filter((u) => {
    const q = searchQuery.toLowerCase();
    return (
      !activeUnis.some((au) => au.slug === u.slug) &&
      (u.name.toLowerCase().includes(q) ||
        (u.countryName ?? "").toLowerCase().includes(q) ||
        (u.city ?? "").toLowerCase().includes(q))
    );
  });

  return (
    <div className="min-h-screen bg-[#FDFCF7] pb-20 pt-8 sm:pt-12">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Header Breadcrumb & Hero */}
        <div className="mb-8 text-center sm:text-left">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#D89A3E]/30 bg-[#D89A3E]/10 px-3.5 py-1 text-xs font-bold text-[#103B47]">
            <Sparkles className="h-3.5 w-3.5 text-[#D89A3E]" />
            <span>
              Interactive Decision Utility • Compare Up to 5 Global Universities
              Side-by-Side
            </span>
          </div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-[#103B47] sm:text-4xl lg:text-5xl">
            University Comparison Matrix
          </h1>
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-slate-600 sm:text-base font-sans font-normal">
            Compare QS global rankings, annual tuition in INR, degree programs
            offered, intake windows, scholarship schemes, post-study work
            rights and campus life side-by-side.
          </p>
        </div>

        {isLoading || loadError || activeUnis.length === 0 ? (
          <div className="rounded-3xl border border-[#D9CFB8]/80 bg-white p-10 text-center text-sm text-slate-500 shadow-sm">
            {isLoading
              ? "Loading universities..."
              : loadError
                ? "Universities could not be loaded right now. Please try again later."
                : "No universities are available to compare yet."}
          </div>
        ) : (
          <>
            {/* Top Controls Bar */}
            <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#D9CFB8]/80 bg-white p-4 shadow-2xs">
              <div className="flex items-center gap-4 text-xs font-bold text-[#103B47]">
                <div className="flex items-center gap-1.5">
                  <Building2 className="h-4 w-4 text-[#D89A3E]" />
                  <span>
                    Comparing {activeUnis.length} of {MAX_COMPARE} Universities
                  </span>
                </div>

                {/* Highlight Differences Toggle */}
                <button
                  onClick={() => setHighlightDifferences(!highlightDifferences)}
                  className={`flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3.5 py-1.5 transition cursor-pointer ${
                    highlightDifferences
                      ? "border-[#D89A3E] bg-[#D89A3E]/15 text-[#103B47] font-bold"
                      : "border-[#D9CFB8] bg-[#FDFCF7] text-slate-700 hover:bg-white"
                  }`}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5 text-[#D89A3E]" />
                  <span>
                    {highlightDifferences
                      ? "Differences Highlighted ✓"
                      : "Highlight Differences"}
                  </span>
                </button>
              </div>

              <div className="flex items-center gap-3">
                {activeUnis.length < MAX_COMPARE && (
                  <button
                    onClick={() => setIsSelectorOpen(true)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#103B47] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#1D5A6C] cursor-pointer"
                  >
                    <Plus className="h-4 w-4 text-[#D89A3E]" />
                    <span>
                      Add University ({MAX_COMPARE - activeUnis.length} left)
                    </span>
                  </button>
                )}
                <button
                  disabled={authLoading}
                  onClick={requestShortlistHelp}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#D89A3E] px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-[#c4872f] cursor-pointer active:scale-98"
                >
                  <span>Get Expert Shortlist Help</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Modal / Dropdown overlay to Add University */}
            {isSelectorOpen && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs">
                <div className="relative w-full max-w-lg rounded-3xl border border-[#D9CFB8] bg-[#FDFCF7] p-6 shadow-2xl animate-in fade-in zoom-in-95">
                  <div className="flex items-center justify-between border-b border-[#D9CFB8]/60 pb-4">
                    <h3 className="text-base font-display font-bold text-[#103B47]">
                      Select University to Compare
                    </h3>
                    <button
                      onClick={() => setIsSelectorOpen(false)}
                      className="rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 min-h-[44px] min-w-[44px] flex items-center justify-center cursor-pointer"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>

                  <div className="mt-4 relative">
                    <Search className="absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Search university or country..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl border border-[#D9CFB8] bg-white py-2.5 pl-10 pr-4 text-xs sm:text-sm focus:border-[#103B47] focus:outline-none focus:ring-1 focus:ring-[#103B47]"
                    />
                  </div>

                  <div className="mt-4 max-h-72 space-y-1.5 overflow-y-auto pr-1">
                    {availableUnis.length === 0 ? (
                      <p className="py-6 text-center text-xs text-slate-400">
                        No matching universities found.
                      </p>
                    ) : (
                      availableUnis.map((uni) => (
                        <button
                          key={uni.id}
                          onClick={() => addUniversity(uni.slug)}
                          className="flex w-full items-center justify-between rounded-xl p-3 text-left transition hover:bg-white border border-[#D9CFB8]/50 bg-white/60 cursor-pointer min-h-[44px]"
                        >
                          <div>
                            <p className="text-xs font-bold text-[#103B47]">
                              {uni.name}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {locationOf(uni) || "Location not provided"}
                              {uni.rankingGlobal !== null &&
                                ` • Rank #${uni.rankingGlobal}`}
                            </p>
                          </div>
                          <span className="rounded-lg bg-[#D89A3E]/15 border border-[#D89A3E]/30 px-2.5 py-1 text-[11px] font-bold text-[#103B47] hover:bg-[#D89A3E] hover:text-slate-950 transition">
                            + Add
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Comparison Table Grid */}
            <div className="overflow-x-auto rounded-3xl border border-[#D9CFB8]/80 bg-white shadow-sm">
              <table className="w-full min-w-[800px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#D9CFB8]/70 bg-[#FDFCF7]">
                    <th className="w-52 p-4 font-bold uppercase tracking-wider text-slate-400">
                      Criteria / Parameters
                    </th>
                    {activeUnis.map((uni) => (
                      <th key={uni.id} className="p-4 align-top w-64">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-1.5 mb-1">
                              {uni.countryId && (
                                <CountryFlag
                                  code={uni.countryId}
                                  countryName={uni.countryName ?? undefined}
                                  size="sm"
                                />
                              )}
                              <span className="text-[10px] font-bold text-slate-500 uppercase">
                                {uni.countryName ?? uni.countryId ?? (
                                  <NotProvided />
                                )}
                              </span>
                            </div>
                            <Link
                              href={`/universities/${uni.slug}`}
                              className="font-display font-bold text-[#103B47] hover:text-[#D89A3E] transition text-sm leading-snug block"
                            >
                              {uni.name}
                            </Link>
                            <p className="mt-0.5 text-[11px] text-slate-500 font-normal">
                              {uni.city ?? <NotProvided />}
                            </p>
                          </div>
                          {activeUnis.length > 1 && (
                            <button
                              onClick={() => removeUniversity(uni.slug)}
                              className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition shrink-0 cursor-pointer"
                              title="Remove from comparison"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D9CFB8]/40 text-slate-700">
                  {/* 1. Global & National Ranking */}
                  <tr className={highlightDifferences ? "bg-[#D89A3E]/10" : ""}>
                    <td className="bg-[#FDFCF7]/60 p-4 font-bold text-[#103B47]">
                      <div className="flex items-center gap-1.5">
                        <Award className="h-4 w-4 text-[#D89A3E]" />
                        <span>Global Ranking (QS / THE)</span>
                      </div>
                    </td>
                    {activeUnis.map((uni) => (
                      <td
                        key={uni.id}
                        className="p-4 font-extrabold text-slate-900 text-sm"
                      >
                        {uni.rankingGlobal !== null ? (
                          <span className="rounded-lg bg-[#D89A3E]/15 border border-[#D89A3E]/30 px-2.5 py-1 text-[#103B47] font-mono font-black">
                            #{uni.rankingGlobal} Global
                          </span>
                        ) : (
                          <NotProvided />
                        )}
                        {uni.rankingNational !== null && (
                          <span className="ml-2 text-[11px] font-semibold text-slate-500 block sm:inline font-mono">
                            (#{uni.rankingNational} National)
                          </span>
                        )}
                      </td>
                    ))}
                  </tr>

                  {/* 2. Tuition Fee (INR / yr) */}
                  <tr className={highlightDifferences ? "bg-[#D89A3E]/10" : ""}>
                    <td className="bg-[#FDFCF7]/60 p-4 font-bold text-[#103B47]">
                      <div className="flex items-center gap-1.5">
                        <DollarSign className="h-4 w-4 text-emerald-600" />
                        <span>Tuition Fee (Annual INR)</span>
                      </div>
                    </td>
                    {activeUnis.map((uni) => (
                      <td
                        key={uni.id}
                        className="p-4 font-bold font-mono text-[#103B47] text-sm"
                      >
                        {uni.tuitionFeeRangeINR ?? <NotProvided />}
                      </td>
                    ))}
                  </tr>

                  {/* 3. Programs Offered */}
                  <tr>
                    <td className="bg-[#FDFCF7]/60 p-4 font-bold text-[#103B47]">
                      <div className="flex items-center gap-1.5">
                        <Layers className="h-4 w-4 text-[#1D5A6C]" />
                        <span>Programs Offered</span>
                      </div>
                    </td>
                    {activeUnis.map((uni) => (
                      <td key={uni.id} className="p-4">
                        {uni.programs.length > 0 || uni.courses.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {uni.programs.map((prog) => (
                              <span
                                key={prog.id}
                                className="rounded-md bg-[#1D5A6C]/10 border border-[#1D5A6C]/20 px-2 py-0.5 text-[10px] font-bold text-[#103B47]"
                              >
                                {prog.name}
                              </span>
                            ))}
                            {/* Specific courses the university lists */}
                            {uni.courses.map((course) => (
                              <span
                                key={course.id}
                                className="rounded-md bg-[#D89A3E]/10 border border-[#D89A3E]/25 px-2 py-0.5 text-[10px] font-bold text-[#103B47]"
                              >
                                {course.name}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <NotProvided />
                        )}
                      </td>
                    ))}
                  </tr>

                  {/* 4. Intake Semesters */}
                  <tr>
                    <td className="bg-[#FDFCF7]/60 p-4 font-bold text-[#103B47]">
                      <div className="flex items-center gap-1.5">
                        <Calendar className="h-4 w-4 text-[#1D5A6C]" />
                        <span>Intake Semesters</span>
                      </div>
                    </td>
                    {activeUnis.map((uni) => (
                      <td
                        key={uni.id}
                        className="p-4 text-slate-800 font-semibold"
                      >
                        {uni.intakes.length > 0 ? (
                          <div className="flex items-center gap-1.5">
                            <span className="inline-block h-2 w-2 rounded-full bg-[#D89A3E]"></span>
                            <span>{uni.intakes.join(", ")}</span>
                          </div>
                        ) : (
                          <NotProvided />
                        )}
                      </td>
                    ))}
                  </tr>

                  {/* 5. Scholarships & Financial Aid */}
                  <tr>
                    <td className="bg-[#FDFCF7]/60 p-4 font-bold text-[#103B47]">
                      <div className="flex items-center gap-1.5">
                        <Award className="h-4 w-4 text-[#D89A3E]" />
                        <span>Scholarships & Grants</span>
                      </div>
                    </td>
                    {activeUnis.map((uni) => (
                      <td key={uni.id} className="p-4 text-slate-700 text-xs">
                        {uni.scholarships.length > 0 ? (
                          <div className="rounded-xl bg-[#FDFCF7] border border-[#D9CFB8]/60 p-2.5 space-y-1.5">
                            {uni.scholarships
                              .slice(0, MAX_SCHOLARSHIPS_SHOWN)
                              .map((s) => (
                                <div key={s.id}>
                                  <span className="font-bold text-[#103B47] block text-[11px]">
                                    {s.name}
                                  </span>
                                  {s.awardSummary && (
                                    <p className="text-[11px] text-slate-600 leading-relaxed">
                                      {s.awardSummary}
                                    </p>
                                  )}
                                </div>
                              ))}
                            {uni.scholarships.length >
                              MAX_SCHOLARSHIPS_SHOWN && (
                              <Link
                                href="/scholarships"
                                className="block text-[11px] font-bold text-[#D89A3E] hover:underline"
                              >
                                +
                                {uni.scholarships.length -
                                  MAX_SCHOLARSHIPS_SHOWN}{" "}
                                more
                              </Link>
                            )}
                          </div>
                        ) : (
                          <NotProvided />
                        )}
                      </td>
                    ))}
                  </tr>

                  {/* 6. Post-Study Work Permit (PSW) */}
                  <tr className={highlightDifferences ? "bg-[#D89A3E]/10" : ""}>
                    <td className="bg-[#FDFCF7]/60 p-4 font-bold text-[#103B47]">
                      <div className="flex items-center gap-1.5">
                        <ShieldCheck className="h-4 w-4 text-[#D89A3E]" />
                        <span>Post-Study Work Rights</span>
                      </div>
                    </td>
                    {activeUnis.map((uni) => (
                      <td
                        key={uni.id}
                        className="p-4 font-bold font-mono text-[#D89A3E] text-xs"
                      >
                        {uni.postStudyWorkMonths !== null ? (
                          `${uni.postStudyWorkMonths} Months (${Math.round(uni.postStudyWorkMonths / 12)} Years)`
                        ) : (
                          <NotProvided />
                        )}
                      </td>
                    ))}
                  </tr>

                  {/* 7. Campus & Student Life */}
                  <tr className={highlightDifferences ? "bg-[#D89A3E]/10" : ""}>
                    <td className="bg-[#FDFCF7]/60 p-4 font-bold text-[#103B47]">
                      <div className="flex items-center gap-1.5">
                        <Trees className="h-4 w-4 text-emerald-600" />
                        <span>Campus &amp; Student Life</span>
                      </div>
                    </td>
                    {activeUnis.map((uni) => (
                      <td key={uni.id} className="p-4 space-y-1.5">
                        <div className="text-[11px] text-slate-600">
                          Hostel / Accommodation:{" "}
                          {uni.accommodationAvailable === null ? (
                            <NotProvided />
                          ) : (
                            <strong className="text-[#103B47]">
                              {uni.accommodationAvailable ? "Available" : "Not available"}
                            </strong>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-600">
                          Campus Area:{" "}
                          {uni.campusAreaAcres !== null ? (
                            <strong className="font-mono text-[#103B47]">
                              {uni.campusAreaAcres.toLocaleString("en-IN")} acres
                            </strong>
                          ) : (
                            <NotProvided />
                          )}
                        </div>
                        <div className="text-[11px] text-slate-600">
                          On-Campus Work:{" "}
                          {uni.onCampusWorkPermitted === null ? (
                            <NotProvided />
                          ) : (
                            <strong className="text-[#103B47]">
                              {uni.onCampusWorkPermitted ? "Permitted" : "Not permitted"}
                            </strong>
                          )}
                        </div>
                      </td>
                    ))}
                  </tr>

                  {/* 8. Action CTAs */}
                  <tr className="bg-[#FDFCF7]/40">
                    <td className="bg-[#FDFCF7]/60 p-4 font-bold text-[#103B47]">
                      <span>Admissions Action</span>
                    </td>
                    {activeUnis.map((uni) => (
                      <td key={uni.id} className="p-4">
                        <div className="space-y-2">
                          <Link
                            href={`/universities/${uni.slug}`}
                            className="block w-full min-h-[40px] leading-[38px] rounded-xl border border-[#103B47] text-center text-xs font-bold text-[#103B47] hover:bg-[#103B47] hover:text-white transition cursor-pointer"
                          >
                            View Full Profile
                          </Link>
                          <button
                            onClick={() =>
                              homeModals.openLeadModal(
                                uni.countryName ?? undefined,
                              )
                            }
                            className="block w-full min-h-[40px] rounded-xl bg-[#D89A3E] text-center text-xs font-bold text-slate-950 hover:bg-[#c4872f] transition shadow-2xs cursor-pointer active:scale-98"
                          >
                            Apply / Shortlist
                          </button>
                        </div>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {reviewOpen && (
        <ProfileReviewModal
          onClose={() => setReviewOpen(false)}
          defaultCountry={sharedCountry}
        />
      )}
    </div>
  );
}
