import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import { getRequestUser, isAdminUser } from "@/lib/supabase/requestAuth";

export const dynamic = "force-dynamic";

interface Params {
  params: Promise<{ id: string }>;
}

const badRequest = (error: string, status = 400) =>
  NextResponse.json({ success: false, error }, { status });

const PROGRAM_LEVELS = [
  "Postgraduate",
  "Undergraduate",
  "Vocational",
  "Doctoral",
  "Executive",
];

// Columns that can't be empty in the database: a value is required to change them
const REQUIRED_TEXT = { name: 128, duration: 32 } as const;
// Nullable text: empty clears it ("not provided")
const OPTIONAL_TEXT = { summary: 2000 } as const;
// Lists of short names; an empty list clears them
const LIST_FIELDS = ["key_fields", "top_destinations"] as const;

/**
 * Updates a program stream's details. The set of programs (and their slugs)
 * is fixed by the program_category enum, so programs are never added here.
 */
export async function PATCH(request: Request, { params }: Params) {
  try {
    if (!isAdminUser(await getRequestUser(request))) {
      return badRequest("Admin access required", 403);
    }
    const { id } = await params;
    const body = await request.json();
    const updates: Record<string, unknown> = {};

    for (const [field, max] of Object.entries(REQUIRED_TEXT)) {
      if (!(field in body)) continue;
      const text = String(body[field] ?? "").trim();
      if (!text) return badRequest(`${field} can't be empty`);
      if (text.length > max) return badRequest(`${field} must be at most ${max} characters`);
      updates[field] = text;
    }

    for (const [field, max] of Object.entries(OPTIONAL_TEXT)) {
      if (!(field in body)) continue;
      const text = String(body[field] ?? "").trim();
      if (text.length > max) return badRequest(`${field} must be at most ${max} characters`);
      updates[field] = text || null;
    }

    if ("level" in body) {
      if (!PROGRAM_LEVELS.includes(body.level)) {
        return badRequest(`level must be one of: ${PROGRAM_LEVELS.join(", ")}`);
      }
      updates.level = body.level;
    }

    for (const field of LIST_FIELDS) {
      if (!(field in body)) continue;
      const list = Array.isArray(body[field])
        ? body[field].map((v: unknown) => String(v ?? "").trim()).filter(Boolean)
        : null;
      if (!list || list.length > 30 || list.some((v: string) => v.length > 128)) {
        return badRequest(`${field} must be a list of up to 30 names`);
      }
      updates[field] = [...new Set(list)];
    }

    if ("roi_score" in body) {
      const raw = body.roi_score;
      if (raw === null || raw === "") {
        updates.roi_score = null;
      } else {
        const num = Number(raw);
        if (!Number.isInteger(num) || num < 0 || num > 100) {
          return badRequest("roi_score must be a whole number from 0 to 100");
        }
        updates.roi_score = num;
      }
    }

    if ("yearly_educational_cost" in body) {
      const raw = body.yearly_educational_cost;
      if (raw === null || raw === "") {
        updates.yearly_educational_cost = null;
      } else {
        const num = Number(raw);
        if (!Number.isInteger(num) || num < 0 || num > 1_000_000_000) {
          return badRequest("yearly_educational_cost must be a whole number of rupees");
        }
        updates.yearly_educational_cost = num;
      }
    }

    if (Object.keys(updates).length === 0) return badRequest("Nothing to update");

    const { data, error } = await supabaseAdmin
      .from("programs")
      .update(updates)
      .eq("id", id)
      .select("*")
      .maybeSingle();
    if (error) throw error;
    if (!data) return badRequest("Program not found", 404);

    return NextResponse.json({ success: true, program: data });
  } catch (error: any) {
    console.error("PATCH /api/admin/programs error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to update program" },
      { status: 500 },
    );
  }
}
