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
  pending: "bg-gold-100 text-gold-800",
  approved: "bg-sage-100 text-sage-800",
  rejected: "bg-copper-100 text-copper-700",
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
              ? "border-sage-200 bg-sage-50 text-sage-800"
              : "border-copper-200 bg-copper-50 text-copper-700"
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
            className="text-ink-400 hover:text-ink-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="rounded-3xl border border-ink-200 bg-white p-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-ink-100 pb-4 mb-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amethyst-50 text-amethyst-700">
              <BookOpen className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-ink-900">
                Course Requests
              </h3>
              <p className="text-[11px] text-ink-500">
                Courses proposed by universities from their portal. A course
                appears on the university&apos;s public profile only after you
                approve it; edits by the university come back here for review.
              </p>
            </div>
          </div>
          <button
            onClick={loadCourses}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-ink-200 px-4 py-2.5 text-xs font-bold text-ink-700 hover:bg-ink-50 cursor-pointer shrink-0"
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
                  ? "bg-[#1D5A6C] text-white"
                  : "bg-ink-100 text-ink-600 hover:bg-ink-200"
              }`}
            >
              {f.label} ({counts[f.value] ?? 0})
            </button>
          ))}
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-12 text-xs text-ink-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading course requests…
          </div>
        ) : visible.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-ink-200 bg-ink-50 py-12 text-center text-xs text-ink-500">
            No {filter === "all" ? "" : `${FILTERS.find((f) => f.value === filter)?.label.toLowerCase()} `}
            course requests.
          </div>
        ) : (
          <div className="space-y-3">
            {visible.map((c) => (
              <div
                key={c.id}
                className="rounded-2xl border border-ink-200 p-4 text-xs"
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-ink-900">
                        {c.name}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${STATUS_STYLES[c.status]}`}
                      >
                        {COURSE_STATUS_LABELS[c.status]}
                      </span>
                    </div>
                    <p className="mt-0.5 font-semibold text-ink-700">
                      {c.universityName ?? "Unknown university"}
                    </p>
                    <p className="mt-1 text-[11px] text-ink-500">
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
                            className="rounded-md bg-ink-100 px-2 py-0.5 text-[11px] font-semibold text-ink-700"
                          >
                            {d}
                          </span>
                        ))}
                      </div>
                    )}
                    {c.description && (
                      <p className="mt-2 whitespace-pre-line text-ink-600">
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
                      className="w-full rounded-xl border border-ink-200 px-3 py-2 text-xs text-ink-900 placeholder-ink-400 focus:border-[#1D5A6C] focus:outline-none"
                    />
                    <div className="flex flex-wrap gap-2">
                      {c.status !== "approved" && (
                        <button
                          onClick={() => review(c, "approved")}
                          disabled={busyId === c.id}
                          className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-sage-600 px-3 py-2 font-bold text-white hover:bg-sage-700 disabled:opacity-50 cursor-pointer"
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
                          className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-copper-200 bg-copper-50 px-3 py-2 font-bold text-copper-700 hover:bg-copper-100 disabled:opacity-50 cursor-pointer"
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
