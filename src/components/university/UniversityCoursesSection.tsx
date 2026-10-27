"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  Check,
  Clock,
  Loader2,
  Pencil,
  Plus,
  Save,
  Trash2,
  X,
} from "lucide-react";
import { getAuthHeaders } from "@/lib/supabase/client";
import { formatCurrency } from "@/lib/utils";
import { NotProvided, show } from "@/components/tools/NotProvided";
import {
  COURSE_LEVELS,
  COURSE_STATUS_LABELS,
  type CourseStatus,
  type UniversityCourse,
} from "@/lib/universityCourses";

interface Props {
  programsCatalog: { id: string; name: string }[];
  // Program id -> disciplines listed for it
  disciplineOptions: Record<string, string[]>;
}

interface CourseForm {
  name: string;
  programId: string;
  level: string;
  duration: string;
  tuition: string;
  disciplines: string[];
  description: string;
}

const emptyForm = (): CourseForm => ({
  name: "",
  programId: "",
  level: "",
  duration: "",
  tuition: "",
  disciplines: [],
  description: "",
});

const toForm = (c: UniversityCourse): CourseForm => ({
  name: c.name,
  programId: c.programId ?? "",
  level: c.level ?? "",
  duration: c.duration ?? "",
  tuition: c.yearlyTuitionINR === null ? "" : String(c.yearlyTuitionINR),
  disciplines: c.disciplines,
  description: c.description ?? "",
});

const STATUS_STYLES: Record<CourseStatus, string> = {
  pending: "bg-amber-50 text-amber-800 border-amber-200",
  approved: "bg-emerald-50 text-emerald-800 border-emerald-200",
  rejected: "bg-rose-50 text-rose-700 border-rose-200",
};

const inputClass =
  "w-full rounded-xl border border-slate-200 py-2 px-3 text-slate-800 focus:border-[#102C57] focus:outline-none bg-white";
const labelClass = "block font-bold text-slate-700 mb-1";

export function UniversityCoursesSection({
  programsCatalog,
  disciplineOptions,
}: Props) {
  const [courses, setCourses] = useState<UniversityCourse[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  // null = closed; editingId null with a form open = adding
  const [form, setForm] = useState<CourseForm | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [customDiscipline, setCustomDiscipline] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadCourses = useCallback(async () => {
    try {
      const res = await fetch("/api/university-portal/courses", {
        headers: await getAuthHeaders(),
        cache: "no-store",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to load courses.");
      }
      setCourses(json.courses);
    } catch (err: any) {
      setNotice(err?.message || "Failed to load courses.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCourses();
  }, [loadCourses]);

  const update = <K extends keyof CourseForm>(key: K, value: CourseForm[K]) =>
    setForm((prev) => (prev ? { ...prev, [key]: value } : prev));

  const openAdd = () => {
    setEditingId(null);
    setForm(emptyForm());
    setCustomDiscipline("");
    setFormError(null);
  };

  const openEdit = (c: UniversityCourse) => {
    setEditingId(c.id);
    setForm(toForm(c));
    setCustomDiscipline("");
    setFormError(null);
  };

  const closeForm = () => {
    setForm(null);
    setEditingId(null);
  };

  const toggleDiscipline = (name: string) =>
    setForm((prev) =>
      prev
        ? {
            ...prev,
            disciplines: prev.disciplines.includes(name)
              ? prev.disciplines.filter((d) => d !== name)
              : [...prev.disciplines, name],
          }
        : prev,
    );

  const addCustomDiscipline = () => {
    const name = customDiscipline.trim();
    if (!name || !form) return;
    if (!form.disciplines.includes(name)) {
      update("disciplines", [...form.disciplines, name]);
    }
    setCustomDiscipline("");
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setFormError(null);

    let tuition: number | null = null;
    if (form.tuition.trim() !== "") {
      const n = Number(form.tuition);
      if (!Number.isInteger(n) || n < 0) {
        setFormError("Yearly tuition must be a whole number of rupees.");
        return;
      }
      tuition = n;
    }

    setSaving(true);
    try {
      const res = await fetch(
        editingId
          ? `/api/university-portal/courses/${editingId}`
          : "/api/university-portal/courses",
        {
          method: editingId ? "PATCH" : "POST",
          headers: {
            "Content-Type": "application/json",
            ...(await getAuthHeaders()),
          },
          body: JSON.stringify({
            name: form.name,
            programId: form.programId || null,
            level: form.level || null,
            duration: form.duration || null,
            yearlyTuitionINR: tuition,
            disciplines: form.disciplines,
            description: form.description || null,
          }),
        },
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to save course.");
      }
      const saved: UniversityCourse = json.course;
      setCourses((prev) =>
        editingId
          ? prev.map((c) => (c.id === editingId ? saved : c))
          : [saved, ...prev],
      );
      setNotice(
        editingId
          ? "Course updated and sent for admin review. It is hidden until approved."
          : "Course submitted for admin review. It will appear on your profile once approved.",
      );
      closeForm();
    } catch (err: any) {
      setFormError(err?.message || "Failed to save course.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (c: UniversityCourse) => {
    if (!confirm(`Delete the course "${c.name}"? This cannot be undone.`)) {
      return;
    }
    setDeletingId(c.id);
    try {
      const res = await fetch(`/api/university-portal/courses/${c.id}`, {
        method: "DELETE",
        headers: await getAuthHeaders(),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to delete course.");
      }
      setCourses((prev) => prev.filter((x) => x.id !== c.id));
    } catch (err: any) {
      setNotice(err?.message || "Failed to delete course.");
    } finally {
      setDeletingId(null);
    }
  };

  // Catalog disciplines for the chosen stream, plus any added by hand
  const catalogDisciplines = form?.programId
    ? (disciplineOptions[form.programId] ?? [])
    : [];
  const disciplineChoices = form
    ? [
        ...catalogDisciplines,
        ...form.disciplines.filter((d) => !catalogDisciplines.includes(d)),
      ]
    : [];

  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4 mb-5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-50 text-[#102C57]">
            <BookOpen className="h-4 w-4 text-[#EA5C2B]" />
          </div>
          <div>
            <h3 className="text-sm font-black text-[#102C57]">
              Your Courses
            </h3>
            <p className="text-[11px] text-slate-500">
              Add specific courses you offer, such as &ldquo;MSc
              Robotics&rdquo;. Each course is reviewed by our team and appears
              on your public profile once approved.
            </p>
          </div>
        </div>
        <button
          onClick={openAdd}
          className="flex items-center justify-center gap-1.5 rounded-xl bg-[#102C57] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#0c2242] cursor-pointer shrink-0"
        >
          <Plus className="h-4 w-4 text-[#EA5C2B]" />
          Request New Course
        </button>
      </div>

      {notice && (
        <div className="mb-4 flex items-start justify-between gap-3 rounded-xl border border-indigo-100 bg-indigo-50/60 p-3 text-xs font-semibold text-[#102C57]">
          <span>{notice}</span>
          <button
            onClick={() => setNotice(null)}
            className="text-slate-400 hover:text-slate-600"
            aria-label="Dismiss"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-10 text-xs text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading courses…
        </div>
      ) : courses.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 py-10 text-center text-xs text-slate-500">
          No courses submitted yet. Use &ldquo;Request New Course&rdquo; to add
          one.
        </div>
      ) : (
        <div className="space-y-3">
          {courses.map((c) => (
            <div
              key={c.id}
              className="rounded-2xl border border-slate-200 p-4 text-xs"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-sm font-black text-[#102C57]">
                      {c.name}
                    </h4>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${STATUS_STYLES[c.status]}`}
                    >
                      {c.status === "pending" && <Clock className="h-3 w-3" />}
                      {c.status === "approved" && <Check className="h-3 w-3" />}
                      {c.status === "rejected" && (
                        <AlertCircle className="h-3 w-3" />
                      )}
                      {COURSE_STATUS_LABELS[c.status]}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {[c.programName ?? "Other stream", c.level, c.duration]
                      .filter(Boolean)
                      .join(" • ")}
                    {" • "}
                    {show(c.yearlyTuitionINR, (v) => `${formatCurrency(v)}/yr`)}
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
                  {c.status === "rejected" && (
                    <p className="mt-2 rounded-lg bg-rose-50 px-2.5 py-1.5 text-[11px] text-rose-700">
                      <strong>Reviewer note:</strong>{" "}
                      {c.adminNote ?? <NotProvided />} Edit the course to send
                      it for review again.
                    </p>
                  )}
                  {c.status === "approved" && c.adminNote && (
                    <p className="mt-2 text-[11px] text-slate-500">
                      <strong>Reviewer note:</strong> {c.adminNote}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2 self-start shrink-0">
                  <button
                    onClick={() => openEdit(c)}
                    className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5 text-[#EA5C2B]" />
                    Edit
                  </button>
                  <button
                    onClick={() => handleDelete(c)}
                    disabled={deletingId === c.id}
                    className="flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50 cursor-pointer"
                  >
                    {deletingId === c.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" />
                    )}
                    Delete
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {form && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleSave}
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-black text-[#102C57]">
                {editingId ? "Edit Course" : "Request New Course"}
              </h3>
              <button
                type="button"
                onClick={closeForm}
                className="rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3.5">
              <div>
                <label className={labelClass}>Course Name *</label>
                <input
                  required
                  maxLength={255}
                  value={form.name}
                  onChange={(e) => update("name", e.target.value)}
                  placeholder="e.g. MSc Robotics and Autonomous Systems"
                  className={inputClass}
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className={labelClass}>Program Stream</label>
                  <select
                    value={form.programId}
                    onChange={(e) =>
                      setForm((prev) =>
                        prev
                          ? { ...prev, programId: e.target.value, disciplines: [] }
                          : prev,
                      )
                    }
                    className={inputClass}
                  >
                    <option value="">Other / not listed</option>
                    {programsCatalog.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelClass}>Level</label>
                  <select
                    value={form.level}
                    onChange={(e) => update("level", e.target.value)}
                    className={inputClass}
                  >
                    <option value="">Select level</option>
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
                    value={form.duration}
                    onChange={(e) => update("duration", e.target.value)}
                    placeholder="e.g. 2 Years"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Yearly Tuition (INR)</label>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={form.tuition}
                    onChange={(e) => update("tuition", e.target.value)}
                    placeholder="Leave blank if not known"
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <label className={labelClass}>Disciplines</label>
                {disciplineChoices.length > 0 && (
                  <div className="mb-2 flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                    {disciplineChoices.map((d) => {
                      const selected = form.disciplines.includes(d);
                      return (
                        <button
                          key={d}
                          type="button"
                          onClick={() => toggleDiscipline(d)}
                          aria-pressed={selected}
                          className={`flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                            selected
                              ? "border-[#102C57] bg-[#102C57] text-white"
                              : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                          }`}
                        >
                          {selected && <Check className="h-3 w-3" />}
                          {d}
                        </button>
                      );
                    })}
                  </div>
                )}
                <div className="flex gap-2">
                  <input
                    maxLength={128}
                    value={customDiscipline}
                    onChange={(e) => setCustomDiscipline(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addCustomDiscipline();
                      }
                    }}
                    placeholder="Add a discipline, e.g. Robotics"
                    className={`${inputClass} flex-1`}
                  />
                  <button
                    type="button"
                    onClick={addCustomDiscipline}
                    disabled={!customDiscipline.trim()}
                    className="flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add
                  </button>
                </div>
              </div>

              <div>
                <label className={labelClass}>Description</label>
                <textarea
                  rows={3}
                  maxLength={2000}
                  value={form.description}
                  onChange={(e) => update("description", e.target.value)}
                  placeholder="What the course covers, entry requirements, intakes…"
                  className={inputClass}
                />
              </div>

              <p className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] text-amber-800">
                {editingId
                  ? "Saving changes sends this course back for admin review. It stays hidden from your public profile until approved."
                  : "New courses are reviewed by our team before they appear on your public profile."}
              </p>

              {formError && (
                <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 font-semibold text-rose-700">
                  {formError}
                </p>
              )}
            </div>

            <div className="mt-5 flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={closeForm}
                className="rounded-xl border border-slate-200 px-4 py-2 font-bold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || !form.name.trim()}
                className="flex items-center gap-1.5 rounded-xl bg-[#102C57] px-5 py-2 font-bold text-white hover:bg-[#0c2242] disabled:opacity-50 cursor-pointer"
              >
                {saving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#EA5C2B]" />
                ) : (
                  <Save className="h-3.5 w-3.5 text-[#EA5C2B]" />
                )}
                {editingId ? "Save & Resubmit" : "Submit for Review"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
