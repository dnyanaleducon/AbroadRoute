import "server-only";
import { supabaseAdmin } from "@/lib/supabase/server";
import {
  TRACKED_FIELD_NAMES,
  type DataSource,
  type FieldSources,
} from "@/lib/dataSources";

// Records who set each university profile field and applies admin
// overrides (table university_field_sources, migration 0040).

interface SourceRow {
  university_id: string;
  field: string;
  source: DataSource;
  overridden: boolean;
  has_university_value: boolean;
  university_value: unknown;
  updated_by: string | null;
  updated_at: string;
}

export async function loadFieldSources(
  universityId: string,
): Promise<FieldSources> {
  const { data, error } = await supabaseAdmin
    .from("university_field_sources")
    .select("*")
    .eq("university_id", universityId);
  // Before migration 0040 the table is missing: nothing recorded yet
  if (error) return {};
  const out: FieldSources = {};
  for (const r of (data ?? []) as SourceRow[]) {
    out[r.field] = {
      source: r.source,
      overridden: r.overridden,
      hasUniversityValue: r.has_university_value,
      universityValue: r.university_value,
      updatedAt: r.updated_at,
    };
  }
  return out;
}

// Same stored value? Numbers can come back as strings, lists as arrays
function sameValue(a: unknown, b: unknown): boolean {
  const norm = (v: unknown) =>
    v === undefined || v === "" ? null : Array.isArray(v) ? JSON.stringify(v) : v;
  const x = norm(a);
  const y = norm(b);
  if (x === null || y === null) return x === y;
  return String(x) === String(y);
}

export interface SourcePlan {
  /** Updates to write to universities (overridden fields removed) */
  updates: Record<string, unknown>;
  /** Fields the university changed that an admin override kept */
  lockedFields: string[];
  /** Rows to upsert once the universities update succeeds */
  rows: SourceRow[];
}

/**
 * Works out what a save changes and who it is credited to.
 * - University: changed fields are credited to the university, except
 *   overridden ones, whose value is kept aside and not applied.
 * - Admin: changed fields are credited to the admin (an existing override
 *   stays on). `overrideFields` locks fields at their new or current
 *   value; `releaseFields` unlocks them and restores the university's own
 *   value when it entered one.
 */
export function planFieldSources(opts: {
  universityId: string;
  existing: Record<string, unknown>;
  updates: Record<string, unknown>;
  sources: FieldSources;
  isAdmin: boolean;
  userId: string;
  overrideFields?: string[];
  releaseFields?: string[];
}): SourcePlan {
  const { universityId, existing, sources, isAdmin, userId } = opts;
  const updates = { ...opts.updates };
  const now = new Date().toISOString();
  const rows = new Map<string, SourceRow>();
  const lockedFields: string[] = [];

  const rowFor = (field: string): SourceRow => {
    const current = rows.get(field);
    if (current) return current;
    const s = sources[field];
    return {
      university_id: universityId,
      field,
      source: s?.source ?? (isAdmin ? "admin" : "university"),
      overridden: s?.overridden ?? false,
      has_university_value: s?.hasUniversityValue ?? false,
      university_value: s?.universityValue ?? null,
      updated_by: userId,
      updated_at: now,
    };
  };
  const put = (row: SourceRow) => rows.set(row.field, row);

  const changed = Object.keys(updates).filter(
    (f) => TRACKED_FIELD_NAMES.has(f) && !sameValue(existing[f], updates[f]),
  );

  if (!isAdmin) {
    for (const field of changed) {
      const row = rowFor(field);
      row.has_university_value = true;
      row.university_value = updates[field] ?? null;
      if (row.overridden) {
        delete updates[field];
        lockedFields.push(field);
      } else {
        row.source = "university";
      }
      put(row);
    }
    // Unchanged overridden fields: never write them back
    for (const field of Object.keys(updates)) {
      if (sources[field]?.overridden) delete updates[field];
    }
    return { updates, lockedFields, rows: [...rows.values()] };
  }

  for (const field of changed) {
    const row = rowFor(field);
    row.source = "admin";
    put(row);
  }
  for (const field of opts.overrideFields ?? []) {
    if (!TRACKED_FIELD_NAMES.has(field)) continue;
    const row = rowFor(field);
    row.source = "admin";
    row.overridden = true;
    put(row);
  }
  for (const field of opts.releaseFields ?? []) {
    if (!TRACKED_FIELD_NAMES.has(field)) continue;
    const row = rowFor(field);
    row.overridden = false;
    if (row.has_university_value) {
      updates[field] = row.university_value;
      row.source = "university";
    }
    put(row);
  }
  return { updates, lockedFields, rows: [...rows.values()] };
}

export async function saveFieldSources(rows: SourceRow[]) {
  if (rows.length === 0) return;
  const { error } = await supabaseAdmin
    .from("university_field_sources")
    .upsert(rows, { onConflict: "university_id,field" });
  // The profile itself is saved; a missing table (migration 0040 not run)
  // only means sources aren't recorded yet
  if (error) console.warn("university_field_sources upsert error:", error.message);
}
