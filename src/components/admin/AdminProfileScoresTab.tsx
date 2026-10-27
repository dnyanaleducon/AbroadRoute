"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ExternalLink,
  Gauge,
  Loader2,
  Mail,
  RefreshCw,
  Search,
} from "lucide-react";
import { getAuthHeaders } from "@/lib/supabase/client";
import { COMPLETE_PROFILE_MIN } from "@/lib/profileCompleteness";
import type { ProfileScoreRow } from "@/app/api/admin/profile-scores/route";

type LevelFilter = "all" | "Basic" | "Good" | "Complete";

const LEVEL_STYLES: Record<string, string> = {
  Basic: "bg-rose-100 text-rose-700",
  Good: "bg-amber-100 text-amber-800",
  Complete: "bg-emerald-100 text-emerald-800",
};

const BAR_COLORS: Record<string, string> = {
  Basic: "bg-rose-500",
  Good: "bg-amber-500",
  Complete: "bg-emerald-600",
};

// Ready-to-send nudge listing the university's biggest missing items
function reminderMailto(row: ProfileScoreRow): string | null {
  if (!row.contactEmail) return null;
  const steps = row.nextSteps
    .slice(0, 3)
    .map((s) => `- ${s.title} (+${s.points}%)`)
    .join("\n");
  const body =
    `Hello,\n\nYour ${row.name} profile on AbroadRoute is ${row.percent}% complete. ` +
    `Students compare universities on these details, and complete profiles ` +
    `(${COMPLETE_PROFILE_MIN}% and up) earn a Complete Profile badge on their page.\n\n` +
    `Your biggest next steps:\n${steps}\n\n` +
    `You can add these from your University Portal.\n\nThank you,\nThe AbroadRoute team`;
  return `mailto:${row.contactEmail}?subject=${encodeURIComponent(
    `Complete your ${row.name} profile on AbroadRoute`,
  )}&body=${encodeURIComponent(body)}`;
}

/** Every university's profile completeness, lowest first, for follow-up. */
export function AdminProfileScoresTab() {
  const [rows, setRows] = useState<ProfileScoreRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [claimedOnly, setClaimedOnly] = useState(true);
  const [level, setLevel] = useState<LevelFilter>("all");
  const [query, setQuery] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/profile-scores", {
        headers: await getAuthHeaders(),
        cache: "no-store",
      });
      const json = await res.json().catch(() => ({}));
      if (json.success) setRows(json.rows);
      else setError(json.error || "Failed to load profile scores");
    } catch {
      setError("Failed to load profile scores");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Unclaimed universities can't fill anything in, so they're hidden by default
  const scoped = useMemo(
    () => rows.filter((r) => !claimedOnly || r.claimedStatus === "verified"),
    [rows, claimedOnly],
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return scoped.filter(
      (r) =>
        (level === "all" || r.level === level) &&
        (!q ||
          r.name.toLowerCase().includes(q) ||
          (r.countryName ?? "").toLowerCase().includes(q) ||
          (r.contactEmail ?? "").toLowerCase().includes(q)),
    );
  }, [scoped, level, query]);

  const summary = useMemo(() => {
    const count = (l: string) => scoped.filter((r) => r.level === l).length;
    return {
      average: scoped.length
        ? Math.round(scoped.reduce((s, r) => s + r.percent, 0) / scoped.length)
        : null,
      Basic: count("Basic"),
      Good: count("Good"),
      Complete: count("Complete"),
    };
  }, [scoped]);

  return (
    <div className="space-y-6">
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4 mb-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
              <Gauge className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Profile Scores</h3>
              <p className="text-[11px] text-slate-500">
                Profile completeness of each university, scored exactly as
                their portal shows it. Lowest first, so you know whom to
                follow up with.
              </p>
            </div>
          </div>
          <button
            onClick={load}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>

        {/* Summary */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            {
              label: "Average Score",
              value: summary.average === null ? "No data" : `${summary.average}%`,
            },
            { label: "Complete", value: summary.Complete },
            { label: "Good", value: summary.Good },
            { label: "Basic", value: summary.Basic },
          ].map((t) => (
            <div key={t.label} className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
              <p className="text-[11px] font-bold text-slate-500">{t.label}</p>
              <p className="mt-1 text-2xl font-black text-[#102C57]">{t.value}</p>
            </div>
          ))}
        </div>

        {/* Filters */}
        <div className="mt-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-1.5">
            {(["all", "Basic", "Good", "Complete"] as LevelFilter[]).map((l) => (
              <button
                key={l}
                onClick={() => setLevel(l)}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                  level === l
                    ? "bg-[#102C57] text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {l === "all" ? "All levels" : l}
              </button>
            ))}
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={claimedOnly}
                onChange={(e) => setClaimedOnly(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300"
              />
              Claimed universities only
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search university, country, email"
                aria-label="Search universities"
                className="w-full rounded-xl border border-slate-200 py-2 pl-8 pr-3 text-xs text-slate-900 focus:border-[#102C57] focus:outline-none sm:w-64"
              />
            </div>
          </div>
        </div>

        {error && (
          <p className="mt-4 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </p>
        )}

        {/* Table */}
        <div className="mt-5 overflow-x-auto rounded-2xl border border-slate-200">
          <table className="w-full min-w-[860px] text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">University</th>
                <th className="px-4 py-3 w-48">Score</th>
                <th className="px-4 py-3">Biggest gaps</th>
                <th className="px-4 py-3">Contact</th>
                <th className="px-4 py-3">Last edit</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-slate-500">
                    <Loader2 className="mx-auto mb-2 h-4 w-4 animate-spin" />
                    Loading scores…
                  </td>
                </tr>
              ) : visible.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-slate-500">
                    No universities match.
                  </td>
                </tr>
              ) : (
                visible.map((r) => {
                  const mailto = reminderMailto(r);
                  return (
                    <tr key={r.id} className="align-top hover:bg-slate-50/60">
                      <td className="px-4 py-3">
                        <div className="font-bold text-slate-900">{r.name}</div>
                        <div className="text-[11px] text-slate-500">
                          {r.countryName ?? "No country"}
                          {r.claimedStatus !== "verified" && " · Not claimed"}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="w-10 font-black text-[#102C57]">{r.percent}%</span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${LEVEL_STYLES[r.level]}`}
                          >
                            {r.level}
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-1.5 rounded-full ${BAR_COLORS[r.level]}`}
                            style={{ width: `${r.percent}%` }}
                          />
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {r.missingCount === 0 ? (
                          <span className="font-semibold text-emerald-700">Nothing missing</span>
                        ) : (
                          <>
                            <ul className="space-y-0.5 text-slate-700">
                              {r.nextSteps.slice(0, 2).map((s) => (
                                <li key={s.title}>
                                  {s.title}{" "}
                                  <span className="font-bold text-[#B8451C]">+{s.points}%</span>
                                </li>
                              ))}
                            </ul>
                            {r.missingCount > 2 && (
                              <span className="text-[11px] text-slate-400">
                                and {r.missingCount - 2} more
                              </span>
                            )}
                          </>
                        )}
                      </td>
                      <td className="px-4 py-3 break-all text-slate-600">
                        {r.contactEmail ?? <span className="text-slate-400">No email on file</span>}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-slate-600">
                        {r.updatedAt ? new Date(r.updatedAt).toLocaleDateString() : "Never"}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-2">
                          <Link
                            href={`/universities/${r.slug}`}
                            target="_blank"
                            className="flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 font-bold text-slate-700 hover:bg-slate-50"
                          >
                            <ExternalLink className="h-3 w-3" />
                            Page
                          </Link>
                          {mailto && r.missingCount > 0 && (
                            <a
                              href={mailto}
                              className="flex items-center gap-1 rounded-lg bg-[#102C57] px-2.5 py-1.5 font-bold text-white hover:bg-[#0c2242]"
                            >
                              <Mail className="h-3 w-3" />
                              Email
                            </a>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-[11px] text-slate-400">
          Last edit is the last change to the university&apos;s main details;
          adding programs, scholarships or deadlines doesn&apos;t change it.
        </p>
      </div>
    </div>
  );
}
