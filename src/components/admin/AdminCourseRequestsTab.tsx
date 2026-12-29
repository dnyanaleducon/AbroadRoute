"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  Check,
  CheckCircle2,
  Loader2,
  Plus,
  RefreshCw,
  X,
} from "lucide-react";
import { getAuthHeaders } from "@/lib/supabase/client";
import { formatCurrency } from "@/lib/utils";
import {
  COURSE_LEVELS,
  COURSE_STATUS_LABELS,
  type CourseStatus,
  type UniversityCourse,
} from "@/lib/universityCourses";
import type { Program, University } from "@/types";
import { ExcelImportExport } from "@/components/admin/ExcelImportExport";
import { IMPORT_SPECS, toImportRefs } from "@/lib/excelImport/specs";

const inputClass =
  "w-full rounded-xl border border-ink-200 px-3.5 py-2.5 text-xs text-ink-900 placeholder-ink-400 focus:border-[#1D5A6C] focus:outline-none focus:ring-1 focus:ring-[#1D5A6C]";
const labelClass = "block text-xs font-bold text-ink-700 mb-1";

// Add-course form as typed; empty string = not set
interface CourseForm {
  universityId: string;
  name: string;
  programId: string;
  level: string;
  duration: string;
  yearlyTuitionINR: string;
  disciplines: string;
  description: string;
}

const emptyCourseForm = (): CourseForm => ({
  universityId: "",
  name: "",
  programId: "",
  level: "",
  duration: "",
  yearlyTuitionINR: "",
  disciplines: "",
  description: "",
});

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
  /** For adding courses: the university and program pickers */
  universitiesList?: University[];
  programsList?: Program[];
}

export function AdminCourseRequestsTab({
  onReviewed,
  universitiesList = [],
  programsList = [],
}: Props) {
  const [addForm, setAddForm] = useState<CourseForm | null>(null);
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  // Catalog universities (database ids) for the picker, by name
  const universityOptions = useMemo(
    () =>
      universitiesList
        .filter((u) => UUID_RE.test(u.id))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [universitiesList],
  );
  const importRefs = useMemo(
    () => toImportRefs({ programs: programsList, universities: universitiesList }),
    [programsList, universitiesList],
  );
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

  const updateAdd = <K extends keyof CourseForm>(key: K, value: CourseForm[K]) =>
    setAddForm((prev) => (prev ? { ...prev, [key]: value } : prev));

  const addCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addForm) return;
    setAdding(true);
    setAddError(null);
    try {
      const tuition = addForm.yearlyTuitionINR.trim();
      const res = await fetch("/api/admin/course-requests", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(await getAuthHeaders()),
        },
        body: JSON.stringify({
          universityId: addForm.universityId,
          name: addForm.name,
          programId: addForm.programId || null,
          level: addForm.level || null,
          duration: addForm.duration || null,
          yearlyTuitionINR: tuition === "" ? null : Number(tuition),
          disciplines: addForm.disciplines
            .split(",")
            .map((d) => d.trim())
            .filter(Boolean),
          description: addForm.description || null,
        }),
      });
      const data = await res.json();
      if (!data.success) {
        setAddError(data.error);
        return;
      }
      setCourses((prev) => [data.course, ...prev]);
      setStatusMessage({
        type: "success",
        text: `"${data.course.name}" is now live on ${data.course.universityName ?? "the university"}'s profile.`,
      });
      setAddForm(null);
    } catch {
      setAddError("Failed to add course");
    } finally {
      setAdding(false);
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
                Courses & Requests
              </h3>
              <p className="text-[11px] text-ink-500">
                Courses proposed by universities from their portal appear on
                the public profile only after you approve them; their edits come
                back here for review. Courses you add yourself go live straight
                away.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <ExcelImportExport
              spec={IMPORT_SPECS.courses}
              refs={importRefs}
              onImported={loadCourses}
            />
            <button
              onClick={loadCourses}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-ink-200 px-4 py-2.5 text-xs font-bold text-ink-700 hover:bg-ink-50 cursor-pointer shrink-0"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
            <button
              onClick={() => {
                setAddError(null);
                setAddForm(emptyCourseForm());
              }}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-[#1D5A6C] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#103B47] cursor-pointer shrink-0"
            >
              <Plus className="h-4 w-4" />
              Add Course
            </button>
          </div>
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

      {addForm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink-950/60 p-4"
          onClick={() => !adding && setAddForm(null)}
        >
          <form
            onSubmit={addCourse}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl border border-ink-200 bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-ink-100 pb-4 mb-5">
              <h3 className="text-sm font-bold text-ink-900">Add Course</h3>
              <button
                type="button"
                onClick={() => setAddForm(null)}
                className="text-ink-400 hover:text-ink-600 cursor-pointer"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className={labelClass}>
                  University <span className="text-copper-500">*</span>
                </label>
                <select
                  required
                  value={addForm.universityId}
                  onChange={(e) => updateAdd("universityId", e.target.value)}
                  className={inputClass}
                >
                  <option value="">Select…</option>
                  {universityOptions.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                      {u.country ? ` (${u.country})` : ""}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className={labelClass}>
                  Course Name <span className="text-copper-500">*</span>
                </label>
                <input
                  required
                  maxLength={255}
                  value={addForm.name}
                  onChange={(e) => updateAdd("name", e.target.value)}
                  placeholder="e.g. MSc Robotics"
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Program Stream</label>
                <select
                  value={addForm.programId}
                  onChange={(e) => updateAdd("programId", e.target.value)}
                  className={inputClass}
                >
                  <option value="">Not in a listed stream</option>
                  {programsList.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClass}>Level</label>
                <select
                  value={addForm.level}
                  onChange={(e) => updateAdd("level", e.target.value)}
                  className={inputClass}
                >
                  <option value="">Not stated</option>
                  {COURSE_LEVELS.map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClass}>Duration</label>
                <input
                  maxLength={32}
                  value={addForm.duration}
                  onChange={(e) => updateAdd("duration", e.target.value)}
                  placeholder="e.g. 2 years"
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Yearly Tuition (₹)</label>
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={addForm.yearlyTuitionINR}
                  onChange={(e) => updateAdd("yearlyTuitionINR", e.target.value)}
                  className={inputClass}
                />
              </div>
              <div className="sm:col-span-2">
                <label className={labelClass}>Disciplines</label>
                <input
                  value={addForm.disciplines}
                  onChange={(e) => updateAdd("disciplines", e.target.value)}
                  placeholder="Separate with commas, e.g. Robotics, Control Systems"
                  className={inputClass}
                />
              </div>
              <div className="sm:col-span-2">
                <label className={labelClass}>Description</label>
                <textarea
                  rows={3}
                  maxLength={2000}
                  value={addForm.description}
                  onChange={(e) => updateAdd("description", e.target.value)}
                  className={inputClass}
                />
              </div>
            </div>

            {addError && (
              <p className="mt-4 flex items-center gap-2 rounded-xl bg-copper-50 p-3 text-xs font-semibold text-copper-700">
                <AlertCircle className="h-4 w-4 shrink-0" /> {addError}
              </p>
            )}

            <div className="mt-6 flex items-center justify-end gap-2 border-t border-ink-100 pt-4">
              <p className="mr-auto text-[11px] text-ink-500">
                Goes live on the university&apos;s profile straight away.
              </p>
              <button
                type="button"
                onClick={() => setAddForm(null)}
                className="rounded-xl border border-ink-200 px-4 py-2.5 text-xs font-bold text-ink-600 hover:bg-ink-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={adding}
                className="flex items-center gap-1.5 rounded-xl bg-[#1D5A6C] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#103B47] disabled:opacity-60 cursor-pointer"
              >
                {adding && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Add Course
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
