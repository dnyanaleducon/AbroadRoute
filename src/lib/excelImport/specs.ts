// Excel templates and imports for the admin pages.
//
// Each spec lists the columns of one admin page's sample workbook and turns
// an imported row into the request the page's own form already sends, so an
// imported row is validated, saved and credited exactly like a manual entry.
// Client-safe: no server imports.

import { CONTENT_TABLES, type ContentField, type ContentTableKey } from "@/lib/siteContentConfig";
import { LENDER_TYPES } from "@/lib/loanLenders";
import { COVERAGES, FUNDING_TYPES, SOCIAL_CATEGORIES, STUDY_LEVELS } from "@/lib/scholarships";
import { DEADLINE_TYPES } from "@/lib/deadlines";
import { COURSE_LEVELS } from "@/lib/universityCourses";

export type ImportColumnType =
  | "text"
  | "number"
  | "integer"
  | "boolean"
  | "date" // stored as YYYY-MM-DD
  | "list" // free text, several values separated by commas
  | "enum"
  | "country" // countries.id; the sheet offers country names
  | "program" // programs.id; the sheet offers program names
  | "university" // universities.id; the sheet offers university names
  // An existing university ({ slug }) or the name of a new one ({ newName })
  | "university-or-new"
  | "city" // a city name; the sheet offers the existing cities
  | "setting"; // site_settings.key; the sheet offers the setting labels

export interface ImportOption {
  value: string;
  label: string;
}

export interface ImportColumn {
  key: string; // request body field
  header: string; // column heading in the sheet
  type: ImportColumnType;
  required?: boolean;
  options?: ImportOption[]; // for "enum"
  multi?: boolean; // "enum" / "program": several values, comma-separated
  min?: number;
  max?: number;
  maxLength?: number;
  help?: string;
  example?: string | number | boolean;
  /** Text column: values offered in a dropdown; other values are still allowed */
  suggestions?: string[];
  /** Text column: like suggestions, from refs.suggestions[suggestKey] */
  suggestKey?: string;
  /** "city": the city must already exist (or be added earlier in the same file) */
  mustExist?: boolean;
}

/** Typed values of one row; a blank cell has no key */
export type ImportValues = Record<string, unknown>;

export interface ImportRequest {
  url: string;
  method: "POST" | "PATCH";
  body: Record<string, unknown>;
}

export interface ImportRefs {
  countries: { id: string; name: string; slug: string }[];
  programs: { id: string; name: string; slug: string }[];
  /** label = the name, plus the country when two universities share a name */
  universities: { id: string; name: string; slug: string; label: string }[];
  cities?: { id: string; name: string; countryId: string }[];
  settings?: { key: string; label: string }[];
  suggestions?: Record<string, string[]>;
}

export interface ImportSpec {
  id: string; // also the downloaded file name
  title: string;
  /** Sheet name in the master workbook when the title is too long (31 characters max) */
  sheetName?: string;
  description: string;
  mode: "add" | "update" | "add-or-update";
  /** What an empty cell does, shown in the instructions */
  blankMeans: string;
  columns: ImportColumn[];
  /** Rows already in the database, for specs that update by a key */
  loadExisting?: (headers: Record<string, string>) => Promise<unknown>;
  /** Extra dropdown lists this sheet needs (cities, settings, ...), loaded before building or reading it */
  loadRefs?: (headers: Record<string, string>) => Promise<Partial<ImportRefs>>;
  toRequest: (values: ImportValues, existing: unknown) => ImportRequest | { error: string };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** "University of Toronto" → "university-of-toronto" */
export const slugify = (value: string) =>
  value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** Dropdown labels: the name, plus the country when the name is shared */
export function labelUniversities(
  list: { id: string; name: string; slug: string; country?: string | null }[],
): ImportRefs["universities"] {
  // Names are trimmed: some stored names end in a line break
  const named = list.map((u) => ({ ...u, name: u.name.replace(/\s+/g, " ").trim() }));
  const count = new Map<string, number>();
  for (const u of named) count.set(u.name.toLowerCase(), (count.get(u.name.toLowerCase()) ?? 0) + 1);
  const used = new Set<string>();
  return named
    .map((u) => {
      let label =
        (count.get(u.name.toLowerCase()) ?? 0) > 1 && u.country ? `${u.name} (${u.country})` : u.name;
      if (used.has(label.toLowerCase())) label = `${label} [${u.slug}]`;
      used.add(label.toLowerCase());
      return { id: u.id, name: u.name, slug: u.slug, label };
    })
    .sort((a, b) => a.label.localeCompare(b.label));
}

/** Reference lists for the dropdowns, from the lists the admin page has loaded */
export function toImportRefs(input: {
  countries?: { id: string; name: string; slug: string }[];
  programs?: { id: string; name: string; slug?: string }[];
  universities?: { id: string; name: string; slug: string; country?: string | null }[];
}): ImportRefs {
  const byName = <T extends { name: string }>(list: T[]) =>
    [...list].sort((a, b) => a.name.localeCompare(b.name));
  return {
    countries: byName((input.countries ?? []).map(({ id, name, slug }) => ({ id, name, slug }))),
    programs: byName(
      (input.programs ?? []).map(({ id, name, slug }) => ({ id, name, slug: slug ?? id })),
    ),
    // Only catalog rows can be linked (their id is the database uuid)
    universities: labelUniversities((input.universities ?? []).filter((u) => UUID_RE.test(u.id))),
  };
}

/** refs with extra lists added (suggestions are merged key by key) */
export function mergeRefs(base: ImportRefs, extra: Partial<ImportRefs>): ImportRefs {
  return {
    ...base,
    ...extra,
    suggestions: { ...(base.suggestions ?? {}), ...(extra.suggestions ?? {}) },
  };
}

async function getRows(url: string, headers: Record<string, string>, key: string): Promise<any[]> {
  const res = await fetch(url, { headers, cache: "no-store" });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.success === false) throw new Error(json.error || `Could not load ${url}`);
  return json[key] ?? [];
}

/** Every city (inactive ones too), for city dropdowns and name matching */
export const loadCityRefs = async (headers: Record<string, string>): Promise<Partial<ImportRefs>> => {
  const rows = await getRows("/api/admin/cities", headers, "cities");
  return {
    cities: rows
      .map((c: any) => ({ id: String(c.id), name: String(c.name), countryId: String(c.countryId) }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  };
};

const loadSettingRefs = async (headers: Record<string, string>): Promise<Partial<ImportRefs>> => {
  const rows = await getRows("/api/admin/content/site-settings", headers, "rows");
  return {
    settings: rows
      .map((r: any) => ({ key: String(r.key), label: String(r.label ?? r.key) }))
      .sort((a, b) => a.label.localeCompare(b.label)),
  };
};

const loadAiCategoryRefs = async (headers: Record<string, string>): Promise<Partial<ImportRefs>> => {
  const rows = await getRows("/api/admin/content/ai-questions", headers, "rows");
  const categories = [...new Set(rows.map((r: any) => String(r.category ?? "").trim()).filter(Boolean))];
  return { suggestions: { aiCategories: categories.sort() } };
};

const UNIVERSITY_PICK_HELP =
  "Pick from the list. In the master file, a university added on the Universities sheet can be typed here by its name.";

// Common values offered (other values are still accepted)
const CURRENCY_SUGGESTIONS = ["INR", "USD", "EUR", "GBP", "CAD", "AUD", "NZD", "SGD", "CHF", "SEK", "DKK", "NOK", "JPY", "AED"];
const INTAKE_SUGGESTIONS = ["Fall", "Spring", "Summer", "Winter"];

const ACTIVE_COLUMN = (help: string, example: boolean = true): ImportColumn => ({
  key: "isActive",
  header: "Show on site",
  type: "boolean",
  help,
  example,
});

// ------------------------------------------------------------------
// Universities (POST /api/universities: updates by slug, or adds)
// ------------------------------------------------------------------

const universitiesSpec: ImportSpec = {
  id: "universities",
  title: "Universities",
  description:
    "Profile, ranking, fees, entry requirements and campus details of each university.",
  mode: "add-or-update",
  blankMeans:
    "An empty cell leaves that detail as it is. To clear a value, edit the university on the page.",
  columns: [
    {
      key: "university",
      header: "University",
      type: "university-or-new",
      required: true,
      maxLength: 255,
      help: "Pick an existing university from the list to update it, or type the full name of a new one to add it (a new one also needs Country and City).",
      example: "University of Toronto",
    },
    {
      key: "renameTo",
      header: "Rename to",
      type: "text",
      maxLength: 255,
      help: "Only to change the university's name. Leave empty otherwise.",
    },
    { key: "country", header: "Country", type: "country", example: "Canada" },
    {
      key: "city",
      header: "City",
      type: "city",
      mustExist: true,
      help: "Pick from the list. A city that isn't listed must first be added on the Cities page (or the Cities sheet of the master file).",
      example: "Toronto",
    },
    { key: "ranking_global", header: "QS world ranking", type: "integer", min: 1, example: 25 },
    { key: "ranking_national", header: "National ranking", type: "integer", min: 1, example: 1 },
    {
      key: "tuition_fee_range_inr",
      header: "Tuition range (INR / year)",
      type: "text",
      maxLength: 64,
      example: "₹28L - ₹38L",
    },
    { key: "acceptance_rate", header: "Acceptance rate (%)", type: "integer", min: 0, max: 100, example: 43 },
    {
      key: "post_study_work_months",
      header: "Post-study work (months)",
      type: "integer",
      min: 0,
      example: 36,
    },
    { key: "min_percentage", header: "Minimum academic %", type: "number", min: 0, max: 100, example: 75 },
    { key: "ielts_min_band", header: "IELTS minimum band", type: "number", min: 0, max: 9, example: 6.5 },
    { key: "toefl_min_score", header: "TOEFL minimum", type: "integer", min: 0, max: 120, example: 93 },
    { key: "pte_min_score", header: "PTE minimum", type: "integer", min: 10, max: 90, example: 65 },
    {
      key: "duolingo_min_score",
      header: "Duolingo minimum",
      type: "integer",
      min: 10,
      max: 160,
      example: 120,
    },
    { key: "max_backlogs", header: "Maximum backlogs", type: "integer", min: 0, max: 99, example: 5 },
    { key: "gre_gmat_required", header: "GRE/GMAT required", type: "boolean", example: false },
    { key: "aps_required", header: "APS certificate required", type: "boolean", example: false },
    {
      key: "four_year_degree_required",
      header: "4-year degree required",
      type: "boolean",
      example: false,
    },
    { key: "nmc_compliant", header: "NMC compliant", type: "boolean", example: false },
    {
      key: "intakes",
      header: "Intakes",
      type: "list",
      help: "Separate with commas.",
      example: "Fall, Winter",
    },
    {
      key: "requirements_source_url",
      header: "Requirements source URL",
      type: "text",
      help: "Official page the entry requirements come from.",
      example: "https://future.utoronto.ca/apply/",
    },
    {
      key: "requirements_verified_on",
      header: "Requirements checked on",
      type: "date",
      example: "2026-12-15",
    },
    { key: "about", header: "About", type: "text", maxLength: 5000, example: "Canada's top-ranked research university, founded in 1827." },
    { key: "website_url", header: "Website", type: "text", maxLength: 500, example: "https://www.utoronto.ca" },
    {
      key: "admissions_email",
      header: "Admissions email",
      type: "text",
      maxLength: 255,
      example: "admissions@utoronto.ca",
    },
    {
      key: "admissions_phone",
      header: "Admissions phone",
      type: "text",
      maxLength: 32,
      example: "+1 416 978 2011",
    },
    { key: "address", header: "Address", type: "text", maxLength: 500, example: "27 King's College Cir, Toronto, ON M5S 1A1" },
    {
      key: "established_year",
      header: "Year established",
      type: "integer",
      min: 1000,
      max: 2100,
      example: 1827,
    },
    { key: "total_students", header: "Total students", type: "integer", min: 0, example: 97000 },
    {
      key: "international_students_pct",
      header: "International students (%)",
      type: "number",
      min: 0,
      max: 100,
      example: 28,
    },
    {
      key: "accommodation_available",
      header: "On-campus accommodation",
      type: "boolean",
      example: true,
    },
    {
      key: "campus_area_acres",
      header: "Campus area (acres)",
      type: "number",
      min: 0.1,
      max: 100000,
      example: 180,
    },
    {
      key: "on_campus_work_permitted",
      header: "On-campus work allowed",
      type: "boolean",
      example: true,
    },
  ],
  loadRefs: loadCityRefs,
  toRequest: (values) => {
    const { university, renameTo, ...rest } = values;
    const target = university as { slug?: string; newName?: string };
    if (target.slug) {
      if (Object.keys(rest).length === 0 && !renameTo) {
        return { error: "Nothing to save: only the university is filled in" };
      }
      return {
        url: "/api/universities",
        method: "POST",
        body: { ...rest, slug: target.slug, ...(renameTo ? { name: renameTo } : {}) },
      };
    }
    // A new university: its web address comes from its name
    const name = String(renameTo || target.newName);
    if (!rest.country || !rest.city) {
      return { error: `"${target.newName}" is a new university: fill in its Country and City too` };
    }
    const slug = slugify(name);
    if (!slug) return { error: "The university name needs letters or digits" };
    return { url: "/api/universities", method: "POST", body: { ...rest, slug, name } };
  },
};

// ------------------------------------------------------------------
// Streams each university offers (POST /api/admin/university-programs:
// adds or updates one university × program; other streams are kept)
// ------------------------------------------------------------------

const universityStreamsSpec: ImportSpec = {
  id: "university-streams",
  title: "University Streams",
  description:
    "Which program streams each university offers, with its own fee and duration. One row per university and stream.",
  mode: "add-or-update",
  blankMeans:
    "An empty cell leaves that detail as it is. For a stream new to the university, an empty fee or duration means the program's default is shown.",
  columns: [
    {
      key: "universityId",
      header: "University",
      type: "university",
      required: true,
      help: UNIVERSITY_PICK_HELP,
      example: "University of Toronto",
    },
    { key: "programId", header: "Program", type: "program", required: true, example: "Master of Science" },
    {
      key: "yearlyTuitionINR",
      header: "Yearly tuition at this university (₹)",
      type: "integer",
      min: 0,
      max: 100000000,
      example: 3200000,
    },
    { key: "duration", header: "Duration", type: "text", maxLength: 32, example: "2 years" },
    {
      key: "disciplines",
      header: "Disciplines",
      type: "list",
      help: "Disciplines offered in this stream, separated by commas.",
      example: "Computer Science, Data Science",
    },
  ],
  toRequest: (values) => ({
    url: "/api/admin/university-programs",
    method: "POST",
    body: values,
  }),
};

// ------------------------------------------------------------------
// Courses (POST /api/admin/course-requests: live at once; a course
// already at the university under the same name is refused)
// ------------------------------------------------------------------

const coursesSpec: ImportSpec = {
  id: "university-courses",
  title: "University Courses",
  description:
    "Named courses at each university, e.g. MSc Robotics. Courses you import go live on the university's profile straight away.",
  mode: "add",
  blankMeans:
    "An empty cell means not provided. A course the university already has under the same name is skipped and reported, so re-importing the sheet adds no duplicates.",
  columns: [
    {
      key: "universityId",
      header: "University",
      type: "university",
      required: true,
      help: UNIVERSITY_PICK_HELP,
      example: "University of Toronto",
    },
    { key: "name", header: "Course name", type: "text", required: true, maxLength: 255, example: "MSc Applied Computing" },
    {
      key: "programId",
      header: "Program stream",
      type: "program",
      help: "The stream the course belongs to. Empty = not in any listed stream.",
      example: "Master of Science",
    },
    {
      key: "level",
      header: "Level",
      type: "enum",
      options: COURSE_LEVELS.map((l) => ({ value: l, label: l })),
      example: "Master's",
    },
    { key: "duration", header: "Duration", type: "text", maxLength: 32, example: "16 months" },
    {
      key: "yearlyTuitionINR",
      header: "Yearly tuition (₹)",
      type: "integer",
      min: 0,
      max: 100000000,
      example: 4500000,
    },
    {
      key: "disciplines",
      header: "Disciplines",
      type: "list",
      help: "Separate with commas.",
      example: "Computer Science, Machine Learning",
    },
    { key: "description", header: "Description", type: "text", maxLength: 2000 },
  ],
  toRequest: (values) => ({
    url: "/api/admin/course-requests",
    method: "POST",
    body: values,
  }),
};

// ------------------------------------------------------------------
// Cities (POST /api/admin/cities: matched by country + name; "Rename to"
// renames the matched city; otherwise a new city is added)
// ------------------------------------------------------------------

const monthlyCostColumn = (key: string, header: string, example: number): ImportColumn => ({
  key,
  header,
  type: "integer",
  min: 0,
  max: 10_000_000,
  help: "Typical student cost in rupees per month.",
  example,
});

const citiesSpec: ImportSpec = {
  id: "cities",
  title: "Cities",
  description:
    "Cities universities are in, with typical monthly student living costs used by the cost and ROI tools.",
  mode: "add-or-update",
  blankMeans:
    "An empty cell leaves that detail as it is. Rows are matched by Country + City name: an existing city is updated, a new one is added.",
  columns: [
    { key: "countryId", header: "Country", type: "country", required: true, example: "Germany" },
    {
      key: "name",
      header: "City name",
      type: "city",
      required: true,
      maxLength: 128,
      help: "Pick an existing city to update it, or type a new city's name to add it.",
      example: "Munich",
    },
    {
      key: "renameTo",
      header: "Rename to",
      type: "text",
      maxLength: 128,
      help: "Only to correct the name of the city picked in City name. Leave empty otherwise.",
    },
    { key: "stateRegion", header: "State / region", type: "text", maxLength: 128, example: "Bavaria" },
    monthlyCostColumn("monthlyAccommodationCost", "Accommodation (₹ / month)", 55000),
    monthlyCostColumn("monthlyFoodGroceriesCost", "Food & groceries (₹ / month)", 22000),
    monthlyCostColumn("monthlyPublicTransportCost", "Public transport (₹ / month)", 5000),
    monthlyCostColumn("miscellaneous", "Miscellaneous (₹ / month)", 8000),
    {
      key: "costBufferPercentage",
      header: "Emergency buffer (%)",
      type: "integer",
      min: 0,
      max: 100,
      help: "Extra % added on top of living costs.",
      example: 10,
    },
    {
      key: "avgLivingCostINR",
      header: "Average living cost (text)",
      type: "text",
      maxLength: 64,
      help: "Short summary shown as text.",
      example: "₹85,000 - ₹95,000 / month",
    },
    { key: "overview", header: "Overview", type: "text", maxLength: 5000 },
    { key: "imageUrl", header: "Image URL", type: "text", maxLength: 2048 },
    { key: "isActive", header: "Active", type: "boolean", help: "Empty = Yes for a new city; unchanged for an existing one." },
  ],
  loadRefs: loadCityRefs,
  loadExisting: async (headers) => (await loadCityRefs(headers)).cities ?? [],
  toRequest: (values, existing) => {
    const { renameTo, ...rest } = values;
    if (!renameTo) return { url: "/api/admin/cities", method: "POST", body: rest };
    const cities = (existing as NonNullable<ImportRefs["cities"]>) ?? [];
    const current = cities.find(
      (c) =>
        c.countryId === rest.countryId &&
        c.name.toLowerCase() === String(rest.name).toLowerCase(),
    );
    if (!current) {
      return { error: `There is no city "${rest.name}" in that country to rename` };
    }
    return {
      url: "/api/admin/cities",
      method: "POST",
      body: { ...rest, id: current.id, name: renameTo },
    };
  },
};

// ------------------------------------------------------------------
// Countries (PATCH /api/admin/countries/:id: guide and visa details)
// ------------------------------------------------------------------

const countriesSpec: ImportSpec = {
  id: "countries",
  title: "Country Guides",
  description: "Guide text, costs and visa facts of each destination country.",
  mode: "update",
  blankMeans: "An empty cell leaves that detail as it is.",
  columns: [
    {
      key: "country",
      header: "Country",
      type: "country",
      required: true,
      help: "Pick the country to update.",
      example: "Germany",
    },
    { key: "avg_tuition_inr", header: "Average tuition (INR)", type: "text", example: "₹0 - ₹3L / year (public)" },
    { key: "avg_living_cost_inr", header: "Average living cost (INR)", type: "text", example: "₹9L - ₹11L / year" },
    { key: "post_study_work_visa", header: "Post-study work visa", type: "text", example: "18 months" },
    { key: "top_intakes", header: "Top intakes", type: "list", help: "Separate with commas.", example: "Winter, Summer" },
    { key: "hero_tagline", header: "Hero tagline", type: "text", example: "World-class engineering, little or no tuition" },
    { key: "hero_subtitle", header: "Hero subtitle", type: "text" },
    { key: "overview", header: "Short overview", type: "text" },
    { key: "overview_heading", header: "Overview heading", type: "text" },
    {
      key: "overview_body",
      header: "Overview body",
      type: "text",
      help: "Separate paragraphs with a blank line (Alt+Enter twice in a cell).",
    },
    { key: "programs_offered_notes", header: "Programs offered notes", type: "text" },
    { key: "visa_type", header: "Visa type", type: "text", example: "National Visa (Type D) for study" },
    { key: "visa_processing_time", header: "Visa processing time", type: "text", example: "6 - 12 weeks" },
    { key: "work_hours_during_term", header: "Work hours during term", type: "text", example: "20 hours / week" },
    { key: "financial_proof_required", header: "Financial proof required", type: "text", example: "Blocked account of €11,904" },
    { key: "pr_pathway_summary", header: "PR pathway summary", type: "text" },
    { key: "safety_rating", header: "Safety rating (0 - 5)", type: "number", min: 0, max: 5, example: 4.5 },
    {
      key: "is_anchor",
      header: "Anchor country",
      type: "boolean",
      help: "Yes = featured as a main destination.",
      example: true,
    },
  ],
  toRequest: (values) => {
    const { country, ...rest } = values;
    if (Object.keys(rest).length === 0) {
      return { error: "Nothing to save: only the country is filled in" };
    }
    return {
      url: `/api/admin/countries/${encodeURIComponent(String(country))}`,
      method: "PATCH",
      body: rest,
    };
  },
};

// ------------------------------------------------------------------
// Programs (PATCH /api/admin/programs/:id). The programs themselves are
// fixed (program_category enum), so rows only update them.
// ------------------------------------------------------------------

const PROGRAM_LEVEL_OPTIONS: ImportOption[] = [
  "Postgraduate",
  "Undergraduate",
  "Vocational",
  "Doctoral",
  "Executive",
].map((v) => ({ value: v, label: v }));

const programsSpec: ImportSpec = {
  id: "programs",
  title: "Program Streams",
  description:
    "Details of each program stream. The list of programs is fixed: rows update existing programs, never add new ones.",
  mode: "update",
  blankMeans: "An empty cell leaves that detail as it is.",
  columns: [
    {
      key: "program",
      header: "Program",
      type: "program",
      required: true,
      help: "Pick the program to update.",
      example: "Master of Science",
    },
    { key: "name", header: "Display name", type: "text", maxLength: 128, help: "Only to rename the program." },
    { key: "level", header: "Level", type: "enum", options: PROGRAM_LEVEL_OPTIONS, example: "Postgraduate" },
    { key: "duration", header: "Standard duration", type: "text", maxLength: 32, example: "1.5 - 2 years" },
    {
      key: "summary",
      header: "Summary",
      type: "text",
      maxLength: 2000,
      example: "Specialised master's degrees in engineering, technology and the sciences.",
    },
    {
      key: "key_fields",
      header: "Key disciplines",
      type: "list",
      help: "Separate with commas.",
      example: "Computer Science, Data Science, Mechanical Engineering",
    },
    {
      key: "top_destinations",
      header: "Top destinations",
      type: "list",
      help: "Country names, separated by commas.",
      example: "Germany, Canada, USA",
    },
    { key: "roi_score", header: "ROI score (0 - 100)", type: "integer", min: 0, max: 100, example: 90 },
    {
      key: "yearly_educational_cost",
      header: "Yearly education cost (₹)",
      type: "integer",
      min: 0,
      help: "Typical tuition per year in rupees, used by the cost tools.",
      example: 1500000,
    },
  ],
  toRequest: (values) => {
    const { program, ...rest } = values;
    if (Object.keys(rest).length === 0) {
      return { error: "Nothing to save: only the program is filled in" };
    }
    return {
      url: `/api/admin/programs/${encodeURIComponent(String(program))}`,
      method: "PATCH",
      body: rest,
    };
  },
};

// ------------------------------------------------------------------
// Scholarships, deadlines, milestones, loan lenders (add only)
// ------------------------------------------------------------------

const scholarshipsSpec: ImportSpec = {
  id: "scholarships",
  title: "Scholarships",
  description: "Scholarships shown in the public Scholarship Finder.",
  mode: "add",
  blankMeans: "An empty cell means not provided.",
  columns: [
    { key: "name", header: "Name", type: "text", required: true, maxLength: 255, example: "DAAD Study Scholarship" },
    { key: "provider", header: "Provider", type: "text", maxLength: 255, example: "DAAD" },
    {
      key: "countryId",
      header: "Country",
      type: "country",
      help: "Fill in Country or Destination label.",
      example: "Germany",
    },
    {
      key: "destinationLabel",
      header: "Destination label",
      type: "text",
      maxLength: 64,
      help: "For scholarships covering several countries, e.g. Europe.",
    },
    {
      key: "universityId",
      header: "University",
      type: "university",
      help: "Only for a scholarship offered by one university: pick it from the list.",
    },
    { key: "fundingType", header: "Funding type", type: "enum", options: FUNDING_TYPES, example: "Scholarship" },
    { key: "coverage", header: "Coverage", type: "enum", options: COVERAGES, example: "Fully Funded" },
    {
      key: "coveragePercent",
      header: "Tuition covered (%)",
      type: "integer",
      min: 1,
      max: 100,
      example: 100,
    },
    { key: "awardSummary", header: "Award summary", type: "text", maxLength: 255, example: "€992 / month + travel and insurance" },
    { key: "awardValue", header: "Award amount", type: "number", min: 0, example: 992 },
    {
      key: "awardCurrency",
      header: "Award currency",
      type: "text",
      suggestions: CURRENCY_SUGGESTIONS,
      maxLength: 3,
      help: "Pick a currency (or type another 3-letter code). Needed with an award amount.",
      example: "EUR",
    },
    {
      key: "awardPeriod",
      header: "Award period",
      type: "enum",
      options: [
        { value: "month", label: "Per month" },
        { value: "year", label: "Per year" },
        { value: "total", label: "Total" },
      ],
      example: "Per month",
    },
    {
      key: "studyLevels",
      header: "Study levels",
      type: "enum",
      multi: true,
      options: STUDY_LEVELS,
      help: "Separate with commas. Empty = any level.",
      example: "Master's, PhD",
    },
    {
      key: "programIds",
      header: "Programs",
      type: "program",
      multi: true,
      help: "Program names, separated by commas. Empty = any program.",
    },
    { key: "fields", header: "Fields of study", type: "text", maxLength: 255, example: "All fields" },
    {
      key: "minWorkExperienceMonths",
      header: "Minimum work experience (months)",
      type: "integer",
      min: 0,
      max: 600,
      example: 24,
    },
    { key: "womenOnly", header: "Women only", type: "boolean", example: false },
    {
      key: "socialCategories",
      header: "Social categories",
      type: "enum",
      multi: true,
      options: SOCIAL_CATEGORIES,
      help: "Separate with commas. Empty = open to all.",
    },
    { key: "needBased", header: "Need based", type: "boolean", example: false },
    { key: "eligibilityNote", header: "Eligibility note", type: "text", maxLength: 2000 },
    { key: "overview", header: "Overview", type: "text", maxLength: 2000 },
    { key: "opensOn", header: "Applications open", type: "date", example: "2027-08-01" },
    { key: "deadline", header: "Deadline", type: "date", example: "2027-10-31" },
    { key: "deadlineNote", header: "Deadline note", type: "text", maxLength: 128 },
    {
      key: "websiteUrl",
      header: "Official page URL",
      type: "text",
      example: "https://www.daad.de/en/",
    },
    { key: "lastVerifiedOn", header: "Last checked on", type: "date", example: "2026-12-15" },
    { key: "sortOrder", header: "Display order", type: "integer", help: "Lower numbers show first." },
    ACTIVE_COLUMN("Yes = shown on the public finder. Empty = saved hidden, as a draft.", false),
  ],
  toRequest: (values) => ({
    url: "/api/admin/scholarships",
    method: "POST",
    body: { ...values, isActive: values.isActive === true },
  }),
};

const deadlinesSpec: ImportSpec = {
  id: "application-deadlines",
  title: "Application Deadlines",
  description: "Deadlines shown in the public Deadline Tracker.",
  mode: "add",
  blankMeans: "An empty cell means not provided.",
  columns: [
    { key: "countryId", header: "Country", type: "country", required: true, example: "Canada" },
    {
      key: "universityId",
      header: "University",
      type: "university",
      help: "Pick from the list. Empty = applies to the whole country.",
      example: "University of Toronto",
    },
    {
      key: "programId",
      header: "Program",
      type: "program",
      help: "Empty = applies to every program.",
    },
    {
      key: "intakeTerm",
      header: "Intake term",
      type: "text",
      required: true,
      maxLength: 32,
      suggestions: INTAKE_SUGGESTIONS,
      help: "Pick a term, or type another name.",
      example: "Fall",
    },
    { key: "intakeYear", header: "Intake year", type: "integer", required: true, min: 2000, max: 2100, example: 2027 },
    { key: "intakeStartDate", header: "Intake starts", type: "date", example: "2027-09-01" },
    {
      key: "deadlineType",
      header: "Deadline type",
      type: "enum",
      options: DEADLINE_TYPES,
      help: "Empty = Application.",
      example: "Application",
    },
    { key: "roundName", header: "Round", type: "text", maxLength: 64, example: "Round 1" },
    { key: "applicationsOpenDate", header: "Applications open", type: "date", example: "2026-10-01" },
    { key: "deadlineDate", header: "Deadline", type: "date", required: true, example: "2027-01-15" },
    { key: "isRolling", header: "Rolling admissions", type: "boolean", example: false },
    { key: "sourceUrl", header: "Source URL", type: "text", example: "https://future.utoronto.ca/apply/" },
    { key: "notes", header: "Notes", type: "text", maxLength: 500 },
    ACTIVE_COLUMN("Empty = Yes."),
  ],
  toRequest: (values) => ({
    url: "/api/admin/application-deadlines",
    method: "POST",
    body: values,
  }),
};

const milestonesSpec: ImportSpec = {
  id: "deadline-milestones",
  title: "Countdown Milestones",
  description: "Steps shown under each deadline, dated N days before it.",
  mode: "add",
  blankMeans: "An empty cell means not provided.",
  columns: [
    {
      key: "countryId",
      header: "Country",
      type: "country",
      help: "Empty = all countries.",
    },
    {
      key: "deadlineType",
      header: "Deadline type",
      type: "enum",
      options: DEADLINE_TYPES,
      help: "Empty = all types.",
      example: "Application",
    },
    {
      key: "daysBefore",
      header: "Days before deadline",
      type: "integer",
      required: true,
      min: 0,
      max: 730,
      example: 60,
    },
    { key: "title", header: "Title", type: "text", required: true, maxLength: 128, example: "Request recommendation letters" },
    { key: "description", header: "Description", type: "text", maxLength: 2000 },
    { key: "actionLabel", header: "Action label", type: "text", maxLength: 64, example: "Email your professors" },
    ACTIVE_COLUMN("Empty = Yes."),
  ],
  toRequest: (values) => ({
    url: "/api/admin/deadline-milestones",
    method: "POST",
    body: values,
  }),
};

const loanLendersSpec: ImportSpec = {
  id: "loan-lenders",
  title: "Loan Lenders",
  description: "Education loan lenders shown on the public Loan Calculator.",
  mode: "add",
  blankMeans: "An empty cell means not provided.",
  columns: [
    { key: "name", header: "Name", type: "text", required: true, maxLength: 128, example: "State Bank of India – Global Ed-Vantage" },
    { key: "lenderType", header: "Lender type", type: "enum", required: true, options: LENDER_TYPES, example: "Public Sector Bank" },
    {
      key: "currency",
      header: "Loan currency",
      type: "text",
      suggestions: CURRENCY_SUGGESTIONS,
      maxLength: 3,
      help: "Pick a currency (or type another 3-letter code). Empty = INR.",
      example: "INR",
    },
    { key: "rateMin", header: "Rate from (% p.a.)", type: "number", min: 0, max: 100, example: 10.15 },
    { key: "rateMax", header: "Rate up to (% p.a.)", type: "number", min: 0, max: 100, example: 11.15 },
    { key: "rateNote", header: "Rate note", type: "text", maxLength: 128, example: "Repo-linked floating; 0.5% off for women" },
    { key: "maxAmountINR", header: "Maximum loan (₹)", type: "integer", min: 0, example: 30000000 },
    {
      key: "maxUnsecuredINR",
      header: "Without collateral up to (₹)",
      type: "integer",
      min: 0,
      help: "0 = always needs collateral.",
      example: 750000,
    },
    { key: "moratoriumNote", header: "Moratorium", type: "text", maxLength: 128, example: "Course + 6 months" },
    { key: "processingFeeNote", header: "Processing fee", type: "text", maxLength: 128, example: "₹10,000 + GST" },
    { key: "websiteUrl", header: "Official page URL", type: "text", example: "https://sbi.co.in/" },
    { key: "lastVerifiedOn", header: "Last checked on", type: "date", example: "2026-12-15" },
    { key: "notes", header: "Notes", type: "text", maxLength: 1000 },
    { key: "sortOrder", header: "Display order", type: "integer", help: "Lower numbers show first." },
    ACTIVE_COLUMN("Empty = Yes."),
  ],
  toRequest: (values) => ({
    url: "/api/admin/loan-lenders",
    method: "POST",
    body: values,
  }),
};

// ------------------------------------------------------------------
// Site content tables (POST /api/admin/content/:table)
// ------------------------------------------------------------------

function contentColumn(f: ContentField): ImportColumn {
  const base = {
    key: f.column,
    header: f.label,
    required: f.required,
    maxLength: f.maxLength,
    help: f.hint,
  };
  switch (f.type) {
    case "number":
      return { ...base, type: "number" };
    case "boolean":
      return { ...base, type: "boolean" };
    case "select":
      return { ...base, type: "enum", options: f.options ?? [] };
    case "country":
      return { ...base, type: "country" };
    case "program":
      return { ...base, type: "program" };
    default:
      return { ...base, type: "text" };
  }
}

const CONTENT_EXAMPLES: Partial<Record<ContentTableKey, Record<string, string | number>>> = {
  "country-highlights": { country_id: "Germany", kind: "Why choose (reason)", title: "No tuition at public universities" },
  "country-program-costs": { country_id: "Germany", program_label: "Master's (MS/MSc - Public)", total_annual_inr: "₹10L - ₹12L" },
  "country-hidden-costs": { country_id: "Germany", item: "Blocked account fee", cost_inr: "₹4,500", frequency: "One-time" },
  "country-faqs": { scope_id: "Germany", question: "Can I work while studying?", answer: "Yes, up to 140 full days a year." },
  "test-prep-faqs": { question: "How long is the IELTS valid?", answer: "Two years from the test date." },
  testimonials: { student_name: "Student's full name", headline: "MS in Computer Science · Admitted to TU Munich", quote: "The student's own words, with their consent." },
  "trust-badges": { title: "Registered company", description: "Incorporated in India" },
  "wallet-packs": { label: "Starter", amount_inr: 25000, perk: "5% bonus credit" },
  "ai-questions": { category: "Tuition-Free & Low Budget", question: "Which European countries offer free tuition?" },
  "listing-plans": { name: "Premium", price_inr: 99000, billing_period: "year" },
  "site-settings": { key: "contact_email", label: "General contact email", value: "contact@abroadroute.com" },
};

// Shorter sheet names for the master workbook
const CONTENT_SHEET_NAMES: Partial<Record<ContentTableKey, string>> = {
  "ai-questions": "AI Counsellor Questions",
  "country-programs": "Country Program Pages",
};

// Free-text content columns that get a dropdown of common values
// (other values are still accepted)
const CONTENT_SUGGESTIONS: Partial<Record<ContentTableKey, Record<string, Partial<ImportColumn>>>> = {
  "country-hidden-costs": { frequency: { suggestions: ["One-time", "Monthly", "Annual", "Per semester"] } },
  "listing-plans": { billing_period: { suggestions: ["year", "month"] } },
  "ai-questions": {
    category: {
      suggestKey: "aiCategories",
      help: "Pick an existing category, or type a new one.",
    },
  },
};

const CONTENT_REFS: Partial<Record<ContentTableKey, ImportSpec["loadRefs"]>> = {
  "ai-questions": loadAiCategoryRefs,
};

function siteSettingsSpec(): ImportSpec {
  const key: ContentTableKey = "site-settings";
  const config = CONTENT_TABLES[key];
  return {
    id: key,
    title: config.title,
    description: config.description,
    mode: "update",
    blankMeans:
      "Pick a setting and type its value. An empty Value leaves the setting as it is; new settings are added on the Site Content page.",
    columns: [
      {
        key: "key",
        header: "Setting",
        type: "setting",
        required: true,
        help: "Pick the setting from the list.",
        example: "General contact email",
      },
      {
        key: "value",
        header: "Value",
        type: "text",
        maxLength: 5000,
        example: "contact@abroadroute.com",
      },
    ],
    loadRefs: loadSettingRefs,
    loadExisting: (headers) => getRows(`/api/admin/content/${key}`, headers, "rows"),
    toRequest: (values, existing) => {
      const rows = (existing as Record<string, unknown>[]) ?? [];
      const current = rows.find((r) => r.key === values.key);
      if (!current) return { error: "That setting no longer exists" };
      if (!("value" in values)) return { error: "Nothing to save: fill in the Value" };
      // The update replaces the whole row: keep the rest as it is
      return {
        url: `/api/admin/content/${key}/${current.id}`,
        method: "PATCH",
        body: {
          key: current.key,
          label: current.label,
          value: values.value,
          sort_order: current.sort_order,
          is_active: current.is_active,
        },
      };
    },
  };
}

function contentSpec(key: ContentTableKey): ImportSpec {
  if (key === "site-settings") return siteSettingsSpec();
  const config = CONTENT_TABLES[key];
  const examples = CONTENT_EXAMPLES[key] ?? {};
  const extras = CONTENT_SUGGESTIONS[key] ?? {};
  const columns: ImportColumn[] = [
    ...config.fields.map((f) => ({
      ...contentColumn(f),
      example: examples[f.column],
      ...(extras[f.column] ?? {}),
    })),
    { key: "sort_order", header: "Display order", type: "integer", help: "Lower numbers show first." },
    { key: "is_active", header: "Show on site", type: "boolean", help: "Empty = Yes.", example: true },
  ];

  return {
    id: key,
    title: config.title,
    sheetName: CONTENT_SHEET_NAMES[key],
    description: config.description,
    mode: "add",
    blankMeans: "An empty cell means not provided.",
    columns,
    loadRefs: CONTENT_REFS[key],
    toRequest: (values) => ({
      url: `/api/admin/content/${key}`,
      method: "POST",
      body: values,
    }),
  };
}

export const IMPORT_SPECS = {
  universities: universitiesSpec,
  universityStreams: universityStreamsSpec,
  courses: coursesSpec,
  cities: citiesSpec,
  countries: countriesSpec,
  programs: programsSpec,
  scholarships: scholarshipsSpec,
  deadlines: deadlinesSpec,
  milestones: milestonesSpec,
  loanLenders: loanLendersSpec,
};

/** Specs whose import adds universities / cities the later sheets may refer to */
export const UNIVERSITIES_SPEC_ID = universitiesSpec.id;
export const CITIES_SPEC_ID = citiesSpec.id;

/**
 * Sheets of the master workbook, in import order: what a sheet refers to
 * (countries, cities, programs, universities) is saved before it.
 */
export function masterImportSpecs(): ImportSpec[] {
  const contentKeys = (Object.keys(CONTENT_TABLES) as ContentTableKey[]).filter(
    (k) => k !== "site-settings",
  );
  return [
    getContentImportSpec("site-settings"),
    countriesSpec,
    citiesSpec,
    programsSpec,
    universitiesSpec,
    universityStreamsSpec,
    coursesSpec,
    scholarshipsSpec,
    deadlinesSpec,
    milestonesSpec,
    loanLendersSpec,
    ...contentKeys.map(getContentImportSpec),
  ];
}

const contentSpecs = new Map<ContentTableKey, ImportSpec>();

/** Spec for one Site Content table */
export function getContentImportSpec(key: ContentTableKey): ImportSpec {
  let spec = contentSpecs.get(key);
  if (!spec) {
    spec = contentSpec(key);
    contentSpecs.set(key, spec);
  }
  return spec;
}
