"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, Lock, Unlock, ShieldCheck, Building2, ChevronDown } from "lucide-react";
import { getAuthHeaders } from "@/lib/supabase/client";
import {
  TRACKED_FIELDS,
  formatFieldValue,
  sourceLabel,
  type FieldSource,
  type FieldSources,
  type FieldType,
} from "@/lib/dataSources";

// Badge colours: admin-entered, university-entered, admin override
export function SourceBadge({ source }: { source: FieldSource | undefined }) {
  const style = !source
    ? "border-ink-200 bg-ink-50 text-ink-400"
    : source.overridden
      ? "border-copper-200 bg-copper-50 text-copper-700"
      : source.source === "admin"
        ? "border-amethyst-200 bg-amethyst-50 text-amethyst-700"
        : "border-sage-200 bg-sage-50 text-sage-700";
  const Icon = source?.overridden ? Lock : source?.source === "university" ? Building2 : ShieldCheck;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${style}`}
    >
      {source && <Icon className="h-3 w-3" />}
      {sourceLabel(source)}
    </span>
  );
}

// Editor text for a stored value, and back
const toDraft = (value: unknown, type: FieldType) =>
  type === "boolean"
    ? value === null || value === undefined
      ? ""
      : value
        ? "yes"
        : "no"
    : formatFieldValue(value);

function fromDraft(draft: string, type: FieldType): unknown {
  const v = draft.trim();
  if (v === "") return type === "list" ? [] : null;
  if (type === "number") return Number(v);
  if (type === "boolean") return v === "yes";
  if (type === "list") return v.split(",").map((x) => x.trim()).filter(Boolean);
  return v;
}

/**
 * Admin view of where each profile field came from, with overrides: an
 * override locks the field at the admin's value; releasing it restores
 * the university's own value when it entered one.
 */
export function UniversityFieldSourcesPanel({ slug }: { slug: string }) {
  const [open, setOpen] = useState(false);
  const [sources, setSources] = useState<FieldSources | null>(null);
  const [values, setValues] = useState<Record<string, unknown>>({});
  const [error, setError] = useState("");
  // Field being overridden and its draft value
  const [editing, setEditing] = useState<{ field: string; draft: string } | null>(null);
  const [busyField, setBusyField] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError("");
    try {
      const res = await fetch(
        `/api/universities/field-sources?slug=${encodeURIComponent(slug)}`,
        { headers: await getAuthHeaders() },
      );
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error);
      setSources(json.sources);
      setValues(json.values);
    } catch (err: any) {
      setError(err?.message || "Failed to load data sources");
    }
  }, [slug]);

  useEffect(() => {
    if (open && sources === null) load();
  }, [open, sources, load]);

  const save = async (field: string, body: Record<string, unknown>) => {
    setBusyField(field);
    setError("");
    try {
      const res = await fetch("/api/universities", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(await getAuthHeaders()) },
        body: JSON.stringify({ slug, ...body }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) throw new Error(json.error || "Failed to save");
      setEditing(null);
      await load();
    } catch (err: any) {
      setError(err?.message || "Failed to save");
    } finally {
      setBusyField(null);
    }
  };

  const inputClass =
    "w-full rounded-lg border border-ink-200 px-2.5 py-1.5 text-xs text-ink-900 focus:border-[#1D5A6C] focus:outline-none";

  return (
    <div className="rounded-2xl border border-ink-200">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between px-4 py-3 text-left"
      >
        <span>
          <span className="block text-xs font-black text-[#1D5A6C]">
            Data Sources &amp; Overrides
          </span>
          <span className="block text-[10px] text-ink-500">
            Who entered each field. Override a field to lock it against
            university edits.
          </span>
        </span>
        <ChevronDown
          className={`h-4 w-4 text-ink-400 transition ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && (
        <div className="border-t border-ink-100 px-4 py-3 space-y-2">
          {error && (
            <p className="rounded-lg bg-copper-50 p-2 text-[11px] font-bold text-copper-700">
              {error}
            </p>
          )}
          {sources === null && !error ? (
            <p className="flex items-center gap-2 text-[11px] text-ink-500">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading…
            </p>
          ) : (
            <ul className="divide-y divide-ink-100">
              {TRACKED_FIELDS.map(({ field, label, type }) => {
                const source = sources?.[field];
                const current = formatFieldValue(values[field]);
                const universityValue = source?.hasUniversityValue
                  ? formatFieldValue(source.universityValue)
                  : null;
                const busy = busyField === field;
                return (
                  <li key={field} className="py-2 text-[11px]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-ink-700">{label}</span>
                      <SourceBadge source={source} />
                    </div>
                    <p className="mt-0.5 break-words text-ink-600">
                      {current || <span className="italic text-ink-400">Not provided</span>}
                    </p>
                    {source?.overridden &&
                      universityValue !== null &&
                      universityValue !== current && (
                        <p className="mt-0.5 text-gold-700">
                          University entered:{" "}
                          {universityValue || <span className="italic">(cleared)</span>}
                        </p>
                      )}

                    {editing?.field === field ? (
                      <div className="mt-2 space-y-2">
                        {type === "boolean" ? (
                          <select
                            value={editing.draft}
                            onChange={(e) => setEditing({ field, draft: e.target.value })}
                            className={inputClass}
                          >
                            <option value="">Not stated</option>
                            <option value="yes">Yes</option>
                            <option value="no">No</option>
                          </select>
                        ) : type === "longtext" ? (
                          <textarea
                            rows={3}
                            value={editing.draft}
                            onChange={(e) => setEditing({ field, draft: e.target.value })}
                            className={inputClass}
                          />
                        ) : (
                          <input
                            type={type === "date" ? "date" : "text"}
                            inputMode={type === "number" ? "decimal" : undefined}
                            value={editing.draft}
                            onChange={(e) => setEditing({ field, draft: e.target.value })}
                            placeholder={type === "list" ? "Comma-separated" : undefined}
                            className={inputClass}
                          />
                        )}
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              if (type === "number" && editing.draft.trim() !== "" && Number.isNaN(Number(editing.draft))) {
                                setError(`${label} must be a number`);
                                return;
                              }
                              save(field, {
                                [field]: fromDraft(editing.draft, type),
                                override_fields: [field],
                              });
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-copper-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-copper-700 disabled:opacity-60"
                          >
                            {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Lock className="h-3 w-3" />}
                            Save override
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditing(null)}
                            className="rounded-lg border border-ink-200 px-2.5 py-1 text-[11px] font-bold text-ink-600"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-1.5 flex gap-3">
                        <button
                          type="button"
                          onClick={() => setEditing({ field, draft: toDraft(values[field], type) })}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-copper-700 hover:underline"
                        >
                          <Lock className="h-3 w-3" />
                          {source?.overridden ? "Change override" : "Override"}
                        </button>
                        {source?.overridden && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => save(field, { release_fields: [field] })}
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-ink-600 hover:underline disabled:opacity-60"
                          >
                            {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Unlock className="h-3 w-3" />}
                            Release
                            {universityValue !== null ? " (restore university value)" : ""}
                          </button>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
