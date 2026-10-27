"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  Check,
  CheckCircle2,
  Loader2,
  RefreshCw,
  X,
} from "lucide-react";
import { getAuthHeaders } from "@/lib/supabase/client";
import { formatCurrency } from "@/lib/utils";
import {
  COURSE_STATUS_LABELS,
  type CourseStatus,
  type UniversityCourse,
} from "@/lib/universityCourses";

const STATUS_STYLES: Record<CourseStatus, string> = {
  pending: "bg-amber-100 text-amber-800",
  approved: "bg-emerald-100 text-emerald-800",
  rejected: "bg-rose-100 text-rose-700",
};

const FILTERS: { value: CourseStatus | "all"; label: string }[] = [
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Live" },
  { value: "rejected", label: "Rejected" },
  { value: "all", label: "All" },
];

interface Props {
  /** Called after a review so the tab badge can refresh */
  onReviewed?: () => void;
}

export function AdminCourseRequestsTab({ onReviewed }: Props) {
  const [courses, setCourses] = useState<UniversityCourse[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<CourseStatus | "all">("pending");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const loadCourses = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/course-requests", {
        headers: await getAuthHeaders(),
        cache: "no-store",
      });
      const data = await res.json();
      if (data.success) setCourses(data.courses);
      else setStatusMessage({ type: "error", text: data.error });
    } catch {
      setStatusMessage({ type: "error", text: "Failed to load courses" });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCourses();
  }, [loadCourses]);

  const visible = useMemo(
    () => courses.filter((c) => filter === "all" || c.status === filter),
    [courses, filter],
  );

  const counts = useMemo(() => {
    const out: Record<string, number> = { all: courses.length };
    for (const c of courses) out[c.status] = (out[c.status] ?? 0) + 1;
    return out;
  }, [courses]);

  const review = async (c: UniversityCourse, status: CourseStatus) => {
    const adminNote = (notes[c.id] ?? c.adminNote ?? "").trim() || null;
    if (status === "rejected" && !adminNote) {
      setStatusMessage({
        type: "error",
        text: "Add a note explaining why, so the university can fix and resubmit.",
      });
      return;
    }
    setBusyId(c.id);
    try {
      const res = await fetch(`/api/admin/course-requests/${c.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...(await getAuthHeaders()),
        },
        body: JSON.stringify({ status, adminNote }),
      });
      const data = await res.json();
      if (!data.success) {
        setStatusMessage({ type: "error", text: data.error });
        return;
      }
      setCourses((prev) => prev.map((x) => (x.id === c.id ? data.course : x)));
      setStatusMessage({
        type: "success",
        text:
          status === "approved"
            ? `"${c.name}" is now live on ${c.universityName ?? "the university"}'s profile.`
            : status === "rejected"
              ? `"${c.name}" was rejected. The university can see your note.`
              : `"${c.name}" was moved back to pending and hidden.`,
      });
      onReviewed?.();
    } catch {
      setStatusMessage({ type: "error", text: "Failed to review course" });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {statusMessage && (
        <div
          className={`flex items-start justify-between gap-3 rounded-2xl border p-4 text-xs font-semibold ${
            statusMessage.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-700"
          }`}
        >
          <div className="flex items-start gap-2">
            {statusMessage.type === "success" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            <span>{statusMessage.text}</span>
          </div>
          <button
            onClick={() => setStatusMessage(null)}
            className="text-slate-400 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4 mb-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
              <BookOpen className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Course Requests
              </h3>
              <p className="text-[11px] text-slate-500">
                Courses proposed by universities from their portal. A course
                appears on the university&apos;s public profile only after you
                approve it; edits by the university come back here for review.
              </p>
            </div>
          </div>
          <button
            onClick={loadCourses}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5 mb-4">
          {FILTERS.map((f) => (
            <button
              key={f.value}
              onClick={() => setFilter(f.value)}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                filter === f.value
                  ? "bg-[#102C57] text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {f.label} ({counts[f.value] ?? 0})
            </button>
          ))}
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-12 text-xs text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading course requests…
          </div>
        ) : visible.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 py-12 text-center text-xs text-slate-500">
            No {filter === "all" ? "" : `${FILTERS.find((f) => f.value === filter)?.label.toLowerCase()} `}
            course requests.
          </div>
        ) : (
          <div className="space-y-3">
            {visible.map((c) => (
              <div
                key={c.id}
                className="rounded-2xl border border-slate-200 p-4 text-xs"
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-slate-900">
                        {c.name}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${STATUS_STYLES[c.status]}`}
                      >
                        {COURSE_STATUS_LABELS[c.status]}
                      </span>
                    </div>
                    <p className="mt-0.5 font-semibold text-slate-700">
                      {c.universityName ?? "Unknown university"}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      {[
                        c.programName ?? "Other stream",
                        c.level,
                        c.duration,
                        c.yearlyTuitionINR !== null &&
                          `${formatCurrency(c.yearlyTuitionINR)}/yr`,
                      ]
                        .filter(Boolean)
                        .join(" • ")}
                      {" • Submitted "}
                      {new Date(c.updatedAt).toLocaleDateString()}
                    </p>
                    {c.disciplines.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {c.disciplines.map((d) => (
                          <span
                            key={d}
                            className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700"
                          >
                            {d}
                          </span>
                        ))}
                      </div>
                    )}
                    {c.description && (
                      <p className="mt-2 whitespace-pre-line text-slate-600">
                        {c.description}
                      </p>
                    )}
                  </div>

                  <div className="w-full lg:w-72 shrink-0 space-y-2">
                    <textarea
                      rows={2}
                      maxLength={1000}
                      value={notes[c.id] ?? c.adminNote ?? ""}
                      onChange={(e) =>
                        setNotes((prev) => ({ ...prev, [c.id]: e.target.value }))
                      }
                      placeholder="Note to the university (required to reject)"
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:border-[#102C57] focus:outline-none"
                    />
                    <div className="flex flex-wrap gap-2">
                      {c.status !== "approved" && (
                        <button
                          onClick={() => review(c, "approved")}
                          disabled={busyId === c.id}
                          className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 font-bold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                        >
                          {busyId === c.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Check className="h-3.5 w-3.5" />
                          )}
                          Approve
                        </button>
                      )}
                      {c.status !== "rejected" && (
                        <button
                          onClick={() => review(c, "rejected")}
                          disabled={busyId === c.id}
                          className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50 cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                          {c.status === "approved" ? "Unpublish & Reject" : "Reject"}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
