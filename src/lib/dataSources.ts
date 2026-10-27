// Who entered a piece of university data (migration 0040). Client-safe:
// the admin panel, the university portal and the API share these.

export type DataSource = "admin" | "university";

/** Where a university profile field's current value came from. */
export interface FieldSource {
  source: DataSource;
  /** Locked by an admin; the university's edits are kept but not shown */
  overridden: boolean;
  /** The university's own latest value, if it entered one */
  hasUniversityValue: boolean;
  universityValue: unknown;
  updatedAt: string;
}

/** Field (universities column) -> source; a missing field = not recorded */
export type FieldSources = Record<string, FieldSource>;

export type FieldType = "text" | "longtext" | "number" | "boolean" | "date" | "list";

/**
 * University profile fields whose source is tracked and that an admin can
 * override. Name, city and country are admin-only already (universities
 * ask for those through a change request).
 */
export const TRACKED_FIELDS: { field: string; label: string; type: FieldType }[] = [
  { field: "ranking_global", label: "Global Ranking", type: "number" },
  { field: "ranking_national", label: "National Ranking", type: "number" },
  { field: "tuition_fee_range_inr", label: "Tuition Fee Range (INR)", type: "text" },
  { field: "acceptance_rate", label: "Acceptance Rate (%)", type: "number" },
  { field: "post_study_work_months", label: "Post-Study Work (months)", type: "number" },
  { field: "intakes", label: "Intakes", type: "list" },
  { field: "ielts_min_score", label: "IELTS Overall Minimum", type: "number" },
  { field: "ielts_min_band", label: "IELTS Lowest Band", type: "number" },
  { field: "toefl_min_score", label: "TOEFL Minimum", type: "number" },
  { field: "pte_min_score", label: "PTE Minimum", type: "number" },
  { field: "duolingo_min_score", label: "Duolingo Minimum", type: "number" },
  { field: "min_percentage", label: "Minimum Percentage", type: "number" },
  { field: "max_backlogs", label: "Max Backlogs", type: "number" },
  { field: "gre_gmat_required", label: "GRE / GMAT Required", type: "boolean" },
  { field: "aps_required", label: "APS Required", type: "boolean" },
  { field: "four_year_degree_required", label: "4-Year Bachelor's Required", type: "boolean" },
  { field: "nmc_compliant", label: "NMC Compliant (MBBS)", type: "boolean" },
  { field: "requirements_source_url", label: "Requirements Source", type: "text" },
  { field: "requirements_verified_on", label: "Requirements Checked On", type: "date" },
  { field: "about", label: "About", type: "longtext" },
  { field: "website_url", label: "Website", type: "text" },
  { field: "admissions_email", label: "Admissions Email", type: "text" },
  { field: "admissions_phone", label: "Admissions Phone", type: "text" },
  { field: "address", label: "Campus Address", type: "longtext" },
  { field: "established_year", label: "Year Founded", type: "number" },
  { field: "total_students", label: "Total Students", type: "number" },
  { field: "international_students_pct", label: "International Students (%)", type: "number" },
  { field: "campus_area_acres", label: "Campus Area (acres)", type: "number" },
  { field: "accommodation_available", label: "Hostel / Accommodation", type: "boolean" },
  { field: "on_campus_work_permitted", label: "On-Campus Work Permitted", type: "boolean" },
];

export const TRACKED_FIELD_NAMES = new Set(TRACKED_FIELDS.map((f) => f.field));

/** Short label for a source badge */
export function sourceLabel(s: FieldSource | undefined): string {
  if (!s) return "Not recorded";
  if (s.overridden) return "Admin override";
  return s.source === "admin" ? "Entered by admin" : "Entered by university";
}

/** Who added and last edited a scholarship, deadline or milestone */
export interface EntrySource {
  enteredBy: DataSource | null; // null = not recorded
  lastEditedBy: DataSource | null;
  adminLocked: boolean;
}

/** Reads entered_by / last_edited_by / admin_locked from a row */
export function mapEntrySource(row: any): EntrySource {
  const who = (v: unknown): DataSource | null =>
    v === "admin" || v === "university" ? v : null;
  return {
    enteredBy: who(row?.entered_by),
    lastEditedBy: who(row?.last_edited_by),
    adminLocked: row?.admin_locked === true,
  };
}

/**
 * Source columns for an admin create (creating) or edit. `adminLocked`
 * in the request body locks the entry against university edits.
 */
export function adminEntryColumns(body: any, creating: boolean) {
  return {
    ...(creating ? { entered_by: "admin" } : {}),
    last_edited_by: "admin",
    ...(typeof body?.adminLocked === "boolean"
      ? { admin_locked: body.adminLocked }
      : {}),
  };
}

/** Display text for any stored field value; "" when empty */
export function formatFieldValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (Array.isArray(value)) return value.join(", ");
  return String(value);
}
