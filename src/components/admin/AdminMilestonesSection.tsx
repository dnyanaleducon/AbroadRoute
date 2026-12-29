"use client";

import { EntrySourceBadges } from "@/components/admin/EntrySourceBadges";
import { ExcelImportExport } from "@/components/admin/ExcelImportExport";
import { IMPORT_SPECS, toImportRefs } from "@/lib/excelImport/specs";
import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ListChecks,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { Country, DeadlineMilestone, DeadlineType, University } from "@/types";
import { getAuthHeaders } from "@/lib/supabase/client";
import {
  DEADLINE_TYPES,
  deadlineTypeLabel,
  milestoneOffsetLabel,
} from "@/lib/deadlines";

interface AdminMilestonesSectionProps {
  countriesList: Country[];
  /** Admin only: names for milestones that universities set themselves */
  universitiesList?: University[];
  /** Set in the university portal: manage only this university's milestones */
  university?: { name: string };
}

const inputClass =
  "w-full rounded-xl border border-ink-200 px-3.5 py-2.5 text-xs text-ink-900 placeholder-ink-400 focus:border-[#1D5A6C] focus:outline-none focus:ring-1 focus:ring-[#1D5A6C]";
const labelClass = "block text-xs font-bold text-ink-700 mb-1";

// Form fields as typed; empty string = not set / all
interface MilestoneForm {
  countryId: string;
  deadlineType: DeadlineType | "";
  daysBefore: string;
  title: string;
  description: string;
  actionLabel: string;
  isActive: boolean;
  adminLocked: boolean; // admin override: university can't edit
}

const emptyForm = (): MilestoneForm => ({
  countryId: "",
  deadlineType: "",
  daysBefore: "",
  title: "",
  description: "",
  actionLabel: "",
  isActive: true,
  adminLocked: false,
});

const toForm = (m: DeadlineMilestone): MilestoneForm => ({
  countryId: m.countryId ?? "",
  deadlineType: m.deadlineType ?? "",
  daysBefore: String(m.daysBefore),
  title: m.title,
  description: m.description ?? "",
  actionLabel: m.actionLabel ?? "",
  isActive: m.isActive,
  adminLocked: m.source?.adminLocked ?? false,
});

const toBody = (f: MilestoneForm) => ({
  countryId: f.countryId || null,
  deadlineType: f.deadlineType || null,
  daysBefore: Number(f.daysBefore),
  title: f.title,
  description: f.description || null,
  actionLabel: f.actionLabel || null,
  isActive: f.isActive,
  adminLocked: f.adminLocked,
});

export function AdminMilestonesSection({
  countriesList,
  universitiesList = [],
  university,
}: AdminMilestonesSectionProps) {
  const apiBase = university
    ? "/api/university-portal/milestones"
    : "/api/admin/deadline-milestones";

  // Which set a milestone belongs to, e.g. "Germany · Application" or
  // "TU Munich · All types" for one a university set itself
  const scopeLabel = (m: DeadlineMilestone) =>
    [
      m.universityId
        ? (university?.name ??
          universitiesList.find((u) => u.id === m.universityId)?.name ??
          "A university")
        : (m.countryName ?? (m.countryId ? m.countryId : "All countries")),
      m.deadlineType ? deadlineTypeLabel(m.deadlineType) : "All types",
    ].join(" · ");

  const sortMilestones = (list: DeadlineMilestone[]) =>
    [...list].sort(
      (a, b) =>
        scopeLabel(a).localeCompare(scopeLabel(b)) ||
        b.daysBefore - a.daysBefore,
    );

  const [milestones, setMilestones] = useState<DeadlineMilestone[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusMessage, setStatusMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  // null = closed; editingId null with a form open = adding
  const [form, setForm] = useState<MilestoneForm | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const fetchMilestones = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(apiBase, {
        headers: await getAuthHeaders(),
      });
      const data = await res.json();
      if (data.success) setMilestones(sortMilestones(data.milestones));
      else setStatusMessage({ type: "error", text: data.error });
    } catch {
      setStatusMessage({ type: "error", text: "Failed to load milestones" });
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiBase]);

  useEffect(() => {
    fetchMilestones();
  }, [fetchMilestones]);

  const updateForm = <K extends keyof MilestoneForm>(
    key: K,
    value: MilestoneForm[K],
  ) => setForm((prev) => (prev ? { ...prev, [key]: value } : prev));

  const closeForm = () => {
    setForm(null);
    setEditingId(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    try {
      const res = await fetch(editingId ? `${apiBase}/${editingId}` : apiBase, {
        method: editingId ? "PATCH" : "POST",
        headers: {
          "Content-Type": "application/json",
          ...(await getAuthHeaders()),
        },
        body: JSON.stringify(toBody(form)),
      });
      const data = await res.json();
      if (!data.success) {
        setStatusMessage({ type: "error", text: data.error });
        return;
      }
      const saved: DeadlineMilestone = data.milestone;
      setMilestones((prev) =>
        sortMilestones(
          editingId
            ? prev.map((m) => (m.id === editingId ? saved : m))
            : [...prev, saved],
        ),
      );
      setStatusMessage({
        type: "success",
        text: editingId ? "Milestone updated." : "Milestone added.",
      });
      closeForm();
    } catch {
      setStatusMessage({ type: "error", text: "Failed to save milestone" });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (m: DeadlineMilestone) => {
    if (
      !window.confirm(
        `Delete the milestone "${milestoneOffsetLabel(m.daysBefore)}: ${m.title}"? This cannot be undone.`,
      )
    )
      return;
    try {
      const res = await fetch(`${apiBase}/${m.id}`, {
        method: "DELETE",
        headers: await getAuthHeaders(),
      });
      const data = await res.json();
      if (data.success) {
        setMilestones((prev) => prev.filter((x) => x.id !== m.id));
        setStatusMessage({ type: "success", text: "Milestone deleted." });
      } else {
        setStatusMessage({ type: "error", text: data.error });
      }
    } catch {
      setStatusMessage({ type: "error", text: "Failed to delete milestone" });
    }
  };

  return (
    <div className="rounded-3xl border border-ink-200 bg-white p-6 shadow-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-ink-100 pb-4 mb-5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amethyst-50 text-amethyst-700">
            <ListChecks className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-ink-900">
              Countdown Milestones
            </h3>
            <p className="text-[11px] text-ink-500">
              {university ? (
                <>
                  Steps students see under your deadlines in the Deadline
                  Tracker, dated N days before each deadline. Milestones for a
                  specific deadline type are used for that type; &ldquo;All
                  types&rdquo; covers the rest. Until you add any, students see
                  the general plan.
                </>
              ) : (
                <>
                  Steps shown under each deadline, dated N days before it. A
                  deadline uses the most specific matching set: its
                  university&apos;s own (set from the university portal), then
                  country + type, then country, then type, then &ldquo;All
                  countries · All types&rdquo;.
                </>
              )}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!university && (
            <ExcelImportExport
              spec={IMPORT_SPECS.milestones}
              refs={toImportRefs({ countries: countriesList })}
              onImported={fetchMilestones}
            />
          )}
          <button
            onClick={() => {
              setEditingId(null);
              setForm(emptyForm());
            }}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-[#1D5A6C] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#103B47] cursor-pointer shrink-0"
          >
            <Plus className="h-4 w-4" />
            Add Milestone
          </button>
        </div>
      </div>

      {statusMessage && (
        <div
          className={`mb-4 flex items-start justify-between gap-3 rounded-2xl border p-4 text-xs font-semibold ${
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

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-12 text-xs text-ink-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading milestones…
        </div>
      ) : milestones.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-ink-200 bg-ink-50 py-12 text-center text-xs text-ink-500">
          No milestones added yet.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-ink-200">
          <table className="w-full text-xs">
            <thead className="bg-ink-50 text-ink-500">
              <tr>
                <th className="px-3.5 py-2.5 text-left font-bold">
                  Applies to
                </th>
                <th className="px-3.5 py-2.5 text-left font-bold">When</th>
                <th className="px-3.5 py-2.5 text-left font-bold">Milestone</th>
                <th className="px-3.5 py-2.5 text-right font-bold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {milestones.map((m) => (
                <tr key={m.id} className={m.isActive ? "" : "opacity-50"}>
                  <td className="px-3.5 py-3 whitespace-nowrap text-ink-600">
                    {scopeLabel(m)}
                    {m.isActive ? "" : " · Hidden"}
                  </td>
                  <td className="px-3.5 py-3 whitespace-nowrap font-bold text-ink-900">
                    {milestoneOffsetLabel(m.daysBefore)}
                  </td>
                  <td className="px-3.5 py-3">
                    <div className="font-semibold text-ink-900">
                      {m.title}
                    </div>
                    {m.actionLabel && (
                      <div className="text-[11px] text-ink-500">
                        {m.actionLabel}
                      </div>
                    )}
                  </td>
                  <td className="px-3.5 py-3">
                    <div className="flex items-center justify-end gap-1.5">
                      <EntrySourceBadges
                        source={m.source}
                        portal={Boolean(university)}
                      />
                      {!(university && m.source?.adminLocked) && (
                        <>
                          <button
                            onClick={() => {
                              setEditingId(m.id);
                              setForm(toForm(m));
                            }}
                            className="rounded-lg p-1.5 text-ink-400 hover:bg-ink-100 hover:text-[#1D5A6C] cursor-pointer"
                            aria-label="Edit milestone"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => handleDelete(m)}
                            className="rounded-lg p-1.5 text-ink-400 hover:bg-copper-50 hover:text-copper-600 cursor-pointer"
                            aria-label="Delete milestone"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {form && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink-950/60 p-4"
          onClick={closeForm}
        >
          <form
            onSubmit={handleSave}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-3xl border border-ink-200 bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-ink-100 pb-4 mb-5">
              <h3 className="text-sm font-bold text-ink-900">
                {editingId ? "Edit Milestone" : "Add Milestone"}
              </h3>
              <button
                type="button"
                onClick={closeForm}
                className="text-ink-400 hover:text-ink-600 cursor-pointer"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* A university's milestones only cover its own deadlines */}
              {!university && (
                <div>
                  <label className={labelClass}>Country</label>
                  <select
                    value={form.countryId}
                    onChange={(e) => updateForm("countryId", e.target.value)}
                    className={inputClass}
                  >
                    <option value="">All countries</option>
                    {countriesList.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className={labelClass}>Deadline Type</label>
                <select
                  value={form.deadlineType}
                  onChange={(e) =>
                    updateForm(
                      "deadlineType",
                      e.target.value as DeadlineType | "",
                    )
                  }
                  className={inputClass}
                >
                  <option value="">All types</option>
                  {/* Visa deadlines aren't set by universities */}
                  {DEADLINE_TYPES.filter(
                    (t) => !university || t.value !== "visa",
                  ).map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClass}>
                  Days Before Deadline <span className="text-copper-500">*</span>
                </label>
                <input
                  required
                  type="number"
                  min={0}
                  max={730}
                  value={form.daysBefore}
                  onChange={(e) => updateForm("daysBefore", e.target.value)}
                  placeholder="e.g. 90 (0 = deadline day)"
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Action Tag</label>
                <input
                  value={form.actionLabel}
                  onChange={(e) => updateForm("actionLabel", e.target.value)}
                  placeholder="e.g. University Shortlisting"
                  maxLength={64}
                  className={inputClass}
                />
              </div>
              <div className="sm:col-span-2">
                <label className={labelClass}>
                  Title <span className="text-copper-500">*</span>
                </label>
                <input
                  required
                  value={form.title}
                  onChange={(e) => updateForm("title", e.target.value)}
                  placeholder="e.g. Finalize Shortlist & Standardized Exams"
                  maxLength={128}
                  className={inputClass}
                />
              </div>
              <div className="sm:col-span-2">
                <label className={labelClass}>Description</label>
                <textarea
                  value={form.description}
                  onChange={(e) => updateForm("description", e.target.value)}
                  maxLength={2000}
                  rows={3}
                  className={inputClass}
                />
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold text-ink-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => updateForm("isActive", e.target.checked)}
                  className="h-3.5 w-3.5 accent-[#1D5A6C]"
                />
                Show on the public tracker
              </label>
              {!university && (
                <label className="flex items-center gap-2 text-xs font-semibold text-copper-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.adminLocked}
                    onChange={(e) =>
                      updateForm("adminLocked", e.target.checked)
                    }
                    className="h-3.5 w-3.5 accent-copper-600"
                  />
                  Admin override: lock so the university can&apos;t edit or
                  delete this milestone
                </label>
              )}
            </div>

            <div className="mt-6 flex items-center justify-end gap-2 border-t border-ink-100 pt-4">
              <button
                type="button"
                onClick={closeForm}
                className="rounded-xl border border-ink-200 px-4 py-2.5 text-xs font-bold text-ink-600 hover:bg-ink-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="flex items-center gap-1.5 rounded-xl bg-[#1D5A6C] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#103B47] disabled:opacity-60 cursor-pointer"
              >
                {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {editingId ? "Save Changes" : "Add Milestone"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
