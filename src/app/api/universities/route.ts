import { NextResponse } from "next/server";
import { fetchLiveUniversities } from "@/lib/supabase/dataFetchers";
import { supabaseAdmin } from "@/lib/supabase/server";
import { getRequestUser, isAdminUser } from "@/lib/supabase/requestAuth";
import { getUniversityForUser } from "@/lib/universityPortal";
import {
  loadFieldSources,
  planFieldSources,
  saveFieldSources,
} from "@/lib/universityFieldSources";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const country = searchParams.get("country")?.toLowerCase() || "";
    const query =
      searchParams.get("query")?.toLowerCase() ||
      searchParams.get("q")?.toLowerCase() ||
      "";

    let universities = await fetchLiveUniversities();

    if (country) {
      universities = universities.filter(
        (u) =>
          u.countrySlug?.toLowerCase() === country ||
          u.country?.toLowerCase() === country,
      );
    }

    if (query) {
      universities = universities.filter(
        (u) =>
          u.name.toLowerCase().includes(query) ||
          u.city?.toLowerCase().includes(query) ||
          u.country?.toLowerCase().includes(query),
      );
    }

    return NextResponse.json({
      success: true,
      count: universities.length,
      universities,
    });
  } catch (error: any) {
    console.error("API /api/universities error:", error);
    return NextResponse.json(
      {
        success: false,
        error: error.message || "Failed to fetch universities",
      },
      { status: 500 },
    );
  }
}

// Fields a caller may change; claim/featured state is managed by the claims flow.
const EDITABLE_FIELDS = [
  "name",
  "city",
  "ranking_global",
  "ranking_national",
  "tuition_fee_range_inr",
  "ielts_min_score",
  "acceptance_rate",
  "post_study_work_months",
] as const;
const REQUIRED_FIELDS = new Set<string>(["name", "city"]);
const NUMERIC_FIELDS = new Set([
  "ranking_global",
  "ranking_national",
  "ielts_min_score",
  "acceptance_rate",
  "post_study_work_months",
]);

// Eligibility requirements: a number sets it, null clears it ("not stated")
const NULLABLE_NUMERIC_FIELDS = {
  min_percentage: [0, 100],
  ielts_min_band: [0, 9],
  toefl_min_score: [0, 120],
  pte_min_score: [10, 90],
  duolingo_min_score: [10, 160],
  max_backlogs: [0, 99],
  // Profile details (migration 0034)
  established_year: [1000, 2100],
  total_students: [0, 10_000_000],
  international_students_pct: [0, 100],
  // Campus details (migration 0037)
  campus_area_acres: [0.1, 100_000],
} as const;
// Whole numbers only
const INTEGER_FIELDS = new Set(["max_backlogs", "established_year", "total_students"]);

// Profile text (migration 0034): "" or null clears it. Value = max length.
const PROFILE_TEXT_FIELDS = {
  about: 5000,
  address: 500,
  admissions_phone: 32,
  website_url: 500,
  admissions_email: 255,
} as const;

// Only admins may change these; a university asks via a change request.
// nmc_compliant is a regulatory status, so it is admin-verified too.
const ADMIN_ONLY_FIELDS = ["name", "city", "country_id", "nmc_compliant"] as const;
const BOOLEAN_FIELDS = [
  "gre_gmat_required",
  "nmc_compliant",
  "aps_required",
  "four_year_degree_required",
  // Campus details (migration 0037)
  "accommodation_available",
  "on_campus_work_permitted",
] as const;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

// Accepts a cities.id ("atlanta-ga") or a city name ("Atlanta, GA"),
// optionally limited to one country. Returns the cities.id or null.
async function resolveCityId(
  input: string,
  countryId?: string,
): Promise<string | null> {
  let query = supabaseAdmin.from("cities").select("id, name, country_id");
  if (countryId) query = query.eq("country_id", countryId);
  const { data } = await query;
  const value = input.trim().toLowerCase();
  const match = (data ?? []).find(
    (c: any) => c.id.toLowerCase() === value || c.name?.toLowerCase() === value,
  );
  return match?.id ?? null;
}

// Accepts a country id ("uk"), slug or display name ("United Kingdom").
async function resolveCountryId(input: string): Promise<string | null> {
  const value = input.trim().toLowerCase();
  if (!value) return null;
  const { data } = await supabaseAdmin.from("countries").select("id, name, slug");
  const match = (data || []).find(
    (c: any) =>
      c.id?.toLowerCase() === value ||
      c.slug?.toLowerCase() === value ||
      c.name?.toLowerCase() === value,
  );
  return match?.id || null;
}

export async function POST(request: Request) {
  try {
    const user = await getRequestUser(request);
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Authentication required" },
        { status: 401 },
      );
    }
    const isAdmin = isAdminUser(user);

    const body = await request.json();
    const slug = body.slug?.toString().trim().toLowerCase();
    if (isAdmin && !slug) {
      return NextResponse.json(
        { success: false, error: "slug is required" },
        { status: 400 },
      );
    }

    const updates: Record<string, any> = {};
    for (const field of EDITABLE_FIELDS) {
      const value = body[field];
      // Not sent: unchanged. Sent as null or "": cleared ("not provided"),
      // except name and city, which every university must have.
      if (value === undefined) continue;
      if (value === null || value === "") {
        if (!REQUIRED_FIELDS.has(field)) updates[field] = null;
        continue;
      }
      if (NUMERIC_FIELDS.has(field)) {
        const num = Number(value);
        if (Number.isNaN(num)) {
          return NextResponse.json(
            { success: false, error: `${field} must be a number` },
            { status: 400 },
          );
        }
        updates[field] = num;
      } else {
        updates[field] = String(value).trim();
      }
    }

    for (const [field, [min, max]] of Object.entries(NULLABLE_NUMERIC_FIELDS)) {
      const value = body[field];
      if (value === undefined) continue;
      if (value === null || value === "") {
        updates[field] = null;
        continue;
      }
      const num = Number(value);
      if (
        Number.isNaN(num) ||
        num < min ||
        num > max ||
        (INTEGER_FIELDS.has(field) && !Number.isInteger(num))
      ) {
        return NextResponse.json(
          {
            success: false,
            error: `${field} must be a ${INTEGER_FIELDS.has(field) ? "whole number" : "number"} from ${min} to ${max}`,
          },
          { status: 400 },
        );
      }
      updates[field] = num;
    }

    for (const [field, maxLength] of Object.entries(PROFILE_TEXT_FIELDS)) {
      const raw = body[field];
      if (raw === undefined) continue;
      const value = String(raw ?? "").trim();
      if (value.length > maxLength) {
        return NextResponse.json(
          { success: false, error: `${field} must be at most ${maxLength} characters` },
          { status: 400 },
        );
      }
      if (value && field === "website_url" && !/^https?:\/\/\S+$/i.test(value)) {
        return NextResponse.json(
          { success: false, error: "Website must be a link starting with https://" },
          { status: 400 },
        );
      }
      if (value && field === "admissions_email" && !/^\S+@\S+\.\S+$/.test(value)) {
        return NextResponse.json(
          { success: false, error: "Admissions email is not a valid email address" },
          { status: 400 },
        );
      }
      updates[field] = value || null;
    }

    // true / false sets it; null clears it ("not stated")
    for (const field of BOOLEAN_FIELDS) {
      if (typeof body[field] === "boolean" || body[field] === null) {
        updates[field] = body[field];
      }
    }

    // Intake names, e.g. ["Fall", "Spring"]; an empty list clears them
    if (body.intakes !== undefined) {
      const list = Array.isArray(body.intakes)
        ? body.intakes.map((v: unknown) => String(v ?? "").trim()).filter(Boolean)
        : null;
      if (!list || list.length > 12 || list.some((v: string) => v.length > 32)) {
        return NextResponse.json(
          { success: false, error: "intakes must be a list of up to 12 names (32 characters each)" },
          { status: 400 },
        );
      }
      updates.intakes = [...new Set(list)];
    }

    if (body.requirements_source_url !== undefined) {
      const value = String(body.requirements_source_url ?? "").trim();
      if (value && !/^https?:\/\//i.test(value)) {
        return NextResponse.json(
          { success: false, error: "requirements_source_url must start with http(s)://" },
          { status: 400 },
        );
      }
      updates.requirements_source_url = value || null;
    }

    if (body.requirements_verified_on !== undefined) {
      const value = body.requirements_verified_on;
      if (value === null || value === "") {
        updates.requirements_verified_on = null;
      } else if (typeof value === "string" && DATE_PATTERN.test(value)) {
        updates.requirements_verified_on = value;
      } else {
        return NextResponse.json(
          { success: false, error: "requirements_verified_on must be YYYY-MM-DD" },
          { status: 400 },
        );
      }
    }

    if (body.country) {
      const countryId = await resolveCountryId(String(body.country));
      if (!countryId) {
        return NextResponse.json(
          { success: false, error: `Unknown country: ${body.country}` },
          { status: 400 },
        );
      }
      updates.country_id = countryId;
    }

    // universities.city stores a cities.id; accept an id or an exact city name
    if (updates.city) {
      const cityId = await resolveCityId(updates.city, updates.country_id);
      if (!cityId) {
        return NextResponse.json(
          { success: false, error: `Unknown city: ${updates.city}. Add it under Cities first.` },
          { status: 400 },
        );
      }
      updates.city = cityId;
    }

    // The portal shows these as locked, but enforce it here too
    if (!isAdmin) {
      for (const field of ADMIN_ONLY_FIELDS) delete updates[field];
    }

    // Admins target a university by slug; partners can only edit the one
    // they own or are a team member of
    // The whole row, so only fields that really change are credited
    let existing: Record<string, any> | null = null;
    if (isAdmin) {
      const { data, error: fetchError } = await supabaseAdmin
        .from("universities")
        .select("*")
        .eq("slug", slug)
        .maybeSingle();
      if (fetchError) throw fetchError;
      existing = data;
    } else {
      const managed = await getUniversityForUser(user);
      if (managed) {
        const { data, error: fetchError } = await supabaseAdmin
          .from("universities")
          .select("*")
          .eq("id", managed.id)
          .maybeSingle();
        if (fetchError) throw fetchError;
        existing = data;
      }
    }

    if (!existing) {
      // Only admins may add new universities to the catalog
      if (!isAdmin) {
        return NextResponse.json(
          {
            success: false,
            error: "No verified university is linked to your account yet",
          },
          { status: 403 },
        );
      }
      if (!updates.name || !updates.country_id || !updates.city) {
        return NextResponse.json(
          { success: false, error: "name, country and city are required" },
          { status: 400 },
        );
      }
      const { data, error } = await supabaseAdmin
        .from("universities")
        .insert({ ...updates, slug })
        .select()
        .single();
      if (error) throw error;
      // Everything in a new catalog entry was entered by an admin
      const created = planFieldSources({
        universityId: data.id,
        existing: {},
        updates,
        sources: {},
        isAdmin: true,
        userId: user.id,
      });
      await saveFieldSources(created.rows);
      return NextResponse.json({
        success: true,
        message: "University created successfully",
        university: data,
      });
    }

    // Admin overrides: lock or release fields (admins only)
    const fieldList = (v: unknown) =>
      Array.isArray(v) ? v.filter((f): f is string => typeof f === "string") : [];
    const plan = planFieldSources({
      universityId: existing.id,
      existing,
      updates,
      sources: await loadFieldSources(existing.id),
      isAdmin,
      userId: user.id,
      overrideFields: isAdmin ? fieldList(body.override_fields) : [],
      releaseFields: isAdmin ? fieldList(body.release_fields) : [],
    });

    const { data, error } = await supabaseAdmin
      .from("universities")
      .update({ ...plan.updates, updated_at: new Date().toISOString() })
      .eq("id", existing.id)
      .select()
      .single();
    if (error) throw error;
    await saveFieldSources(plan.rows);

    return NextResponse.json({
      success: true,
      message: plan.lockedFields.length
        ? "Saved. Some fields are set by AbroadRoute and were not changed; your values were kept for review."
        : "University saved to database successfully",
      // Fields this save could not change because of an admin override
      lockedFields: plan.lockedFields,
      university: data,
    });
  } catch (error: any) {
    console.error("POST /api/universities error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to save university" },
      { status: 500 },
    );
  }
}
