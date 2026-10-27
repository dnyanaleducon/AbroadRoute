import "server-only";
import { NextResponse } from "next/server";
import { z } from "zod";
import { supabaseAdmin } from "@/lib/supabase/server";
import {
  DEADLINE_SELECT,
  MILESTONE_SELECT,
  SCHOLARSHIP_SELECT,
  mapSupabaseDeadline,
  mapSupabaseMilestone,
  mapSupabaseScholarship,
} from "@/lib/data/mappers";
import {
  scholarshipInputSchema,
  toScholarshipRow,
} from "@/lib/scholarshipsSchema";
import {
  deadlineInputSchema,
  milestoneInputSchema,
  toDeadlineRow,
  toMilestoneRow,
} from "@/lib/deadlinesSchema";
import {
  requireUniversityOwner,
  type OwnedUniversity,
} from "@/lib/universityPortal";

// ============================================================
// Scholarships, application deadlines and countdown milestones a
// university manages for itself from the portal. Same validation as the admin routes, but the
// university and country always come from the account's claimed
// university, and only that university's rows can be read or changed.
// Entries go live as soon as they are saved (is_active as submitted).
// ============================================================

type EntryKind = "scholarships" | "deadlines" | "milestones";

const today = () => new Date().toISOString().slice(0, 10);

const KINDS = {
  scholarships: {
    table: "scholarships",
    select: SCHOLARSHIP_SELECT,
    listKey: "scholarships",
    itemKey: "scholarship",
    label: "scholarship",
    map: mapSupabaseScholarship,
    order: [["name", true]],
    // The university is the source, so its entries count as checked today.
    // Display order is an admin setting and is never changed from here.
    toRow: (body: unknown, uni: OwnedUniversity) => {
      const parsed = scholarshipInputSchema.safeParse({
        ...(body as object),
        universityId: uni.id,
        countryId: uni.country_id,
        lastVerifiedOn: today(),
        sortOrder: 0,
      });
      if (!parsed.success) return { error: parsed.error.issues[0]?.message };
      const { sort_order, ...row } = toScholarshipRow(parsed.data);
      return { row, insertExtras: { sort_order } };
    },
  },
  deadlines: {
    table: "application_deadlines",
    select: DEADLINE_SELECT,
    listKey: "deadlines",
    itemKey: "deadline",
    label: "deadline",
    map: mapSupabaseDeadline,
    order: [["deadline_date", true]],
    toRow: (body: unknown, uni: OwnedUniversity) => {
      const parsed = deadlineInputSchema.safeParse({
        ...(body as object),
        universityId: uni.id,
        countryId: uni.country_id,
      });
      if (!parsed.success) return { error: parsed.error.issues[0]?.message };
      // Visa deadlines come from embassies, not universities
      if (parsed.data.deadlineType === "visa") {
        return { error: "Universities can't add visa deadlines." };
      }
      return { row: toDeadlineRow(parsed.data), insertExtras: {} };
    },
  },
  milestones: {
    table: "deadline_milestones",
    select: MILESTONE_SELECT,
    listKey: "milestones",
    itemKey: "milestone",
    label: "milestone",
    map: mapSupabaseMilestone,
    order: [["days_before", false]],
    // Applies to this university's deadlines only, so no country scope
    toRow: (body: unknown, uni: OwnedUniversity) => {
      const parsed = milestoneInputSchema.safeParse({
        ...(body as object),
        countryId: null,
      });
      if (!parsed.success) return { error: parsed.error.issues[0]?.message };
      if (parsed.data.deadlineType === "visa") {
        return { error: "Universities can't add visa milestones." };
      }
      return {
        row: { ...toMilestoneRow(parsed.data), university_id: uni.id },
        insertExtras: {},
      };
    },
  },
} as const;

const fail = (error: string, status: number) =>
  NextResponse.json({ success: false, error }, { status });

// An admin-locked entry (an admin override) can't be changed from the portal
async function isLocked(table: string, id: string, universityId: string) {
  const { data } = await supabaseAdmin
    .from(table)
    .select("admin_locked")
    .eq("id", id)
    .eq("university_id", universityId)
    .maybeSingle();
  return (data as { admin_locked?: boolean } | null)?.admin_locked === true;
}
const LOCKED_MESSAGE =
  "This entry is managed by AbroadRoute and can't be changed here. Send a change request if it needs updating.";

async function owner(request: Request) {
  const auth = await requireUniversityOwner(request);
  if ("response" in auth) return auth;
  if (!auth.university.country_id) {
    return {
      response: fail(
        "Your university profile has no country yet. Please contact us to set it.",
        409,
      ),
    };
  }
  return auth;
}

/** GET: every entry for the owned university, hidden ones included. */
export async function listEntries(request: Request, kind: EntryKind) {
  const cfg = KINDS[kind];
  try {
    const auth = await owner(request);
    if ("response" in auth) return auth.response;

    let query = supabaseAdmin
      .from(cfg.table)
      .select(cfg.select)
      .eq("university_id", auth.university.id);
    for (const [column, ascending] of cfg.order) {
      query = query.order(column, { ascending });
    }
    const { data, error } = await query;
    if (error) throw error;

    return NextResponse.json({
      success: true,
      [cfg.listKey]: (data ?? []).map((r: any) => cfg.map(r)),
    });
  } catch (error: any) {
    console.error(`GET university-portal ${kind} error:`, error);
    return fail(error.message || `Failed to load ${cfg.label}s`, 500);
  }
}

/** POST: adds an entry for the owned university. */
export async function createEntry(request: Request, kind: EntryKind) {
  const cfg = KINDS[kind];
  try {
    const auth = await owner(request);
    if ("response" in auth) return auth.response;

    const result = cfg.toRow(await request.json(), auth.university);
    if ("error" in result) return fail(result.error ?? "Invalid input", 400);

    const { data, error } = await supabaseAdmin
      .from(cfg.table)
      .insert({
        ...result.row,
        ...result.insertExtras,
        entered_by: "university",
        last_edited_by: "university",
      })
      .select(cfg.select)
      .single();
    if (error) throw error;

    return NextResponse.json({ success: true, [cfg.itemKey]: cfg.map(data as any) });
  } catch (error: any) {
    console.error(`POST university-portal ${kind} error:`, error);
    return fail(error.message || `Failed to add ${cfg.label}`, 500);
  }
}

/** PATCH: replaces one of the owned university's entries. */
export async function updateEntry(
  request: Request,
  kind: EntryKind,
  id: string,
) {
  const cfg = KINDS[kind];
  try {
    const auth = await owner(request);
    if ("response" in auth) return auth.response;
    if (!z.string().uuid().safeParse(id).success) {
      return fail(`Invalid ${cfg.label} id`, 400);
    }
    if (await isLocked(cfg.table, id, auth.university.id)) {
      return fail(LOCKED_MESSAGE, 403);
    }

    const result = cfg.toRow(await request.json(), auth.university);
    if ("error" in result) return fail(result.error ?? "Invalid input", 400);

    const { data, error } = await supabaseAdmin
      .from(cfg.table)
      .update({
        ...result.row,
        last_edited_by: "university",
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .eq("university_id", auth.university.id)
      .select(cfg.select)
      .maybeSingle();
    if (error) throw error;
    if (!data) return fail(`${cfg.label} not found`, 404);

    return NextResponse.json({ success: true, [cfg.itemKey]: cfg.map(data as any) });
  } catch (error: any) {
    console.error(`PATCH university-portal ${kind} error:`, error);
    return fail(error.message || `Failed to update ${cfg.label}`, 500);
  }
}

/** DELETE: removes one of the owned university's entries. */
export async function deleteEntry(
  request: Request,
  kind: EntryKind,
  id: string,
) {
  const cfg = KINDS[kind];
  try {
    const auth = await owner(request);
    if ("response" in auth) return auth.response;
    if (!z.string().uuid().safeParse(id).success) {
      return fail(`Invalid ${cfg.label} id`, 400);
    }
    if (await isLocked(cfg.table, id, auth.university.id)) {
      return fail(LOCKED_MESSAGE, 403);
    }

    const { data, error } = await supabaseAdmin
      .from(cfg.table)
      .delete()
      .eq("id", id)
      .eq("university_id", auth.university.id)
      .select("id");
    if (error) throw error;
    if (!data?.length) return fail(`${cfg.label} not found`, 404);

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error(`DELETE university-portal ${kind} error:`, error);
    return fail(error.message || `Failed to delete ${cfg.label}`, 500);
  }
}
