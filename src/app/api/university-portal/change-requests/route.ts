import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import { requireUniversityOwner } from "@/lib/universityPortal";
import {
  CHANGE_REQUEST_SELECT,
  LIVING_COST_FIELDS,
  changeRequestInputSchema,
  describeLivingCosts,
  mapChangeRequest,
  type ChangeRequestField,
  type LivingCostsSuggestion,
} from "@/lib/universityChangeRequests";

export const dynamic = "force-dynamic";

const fail = (error: string, status: number) =>
  NextResponse.json({ success: false, error }, { status });

/** The university's city row (universities.city holds the cities.id). */
async function cityOf(universityId: string) {
  const { data: uni } = await supabaseAdmin
    .from("universities")
    .select("city")
    .eq("id", universityId)
    .maybeSingle();
  if (!uni?.city) return null;
  const { data: city } = await supabaseAdmin
    .from("cities")
    .select("*")
    .eq("id", uni.city)
    .maybeSingle();
  return city ?? { id: uni.city, name: uni.city };
}

/** What the field holds now, so the admin sees the before and after. */
async function currentValue(
  universityId: string,
  field: ChangeRequestField,
): Promise<string | null> {
  if (field === "other") return null;
  if (field === "city" || field === "living_costs") {
    const city = await cityOf(universityId);
    if (!city) return null;
    if (field === "city") return city.name;
    const current = Object.fromEntries(
      LIVING_COST_FIELDS.map((f) => [f.key, (city as any)[f.column] ?? null]),
    ) as Partial<LivingCostsSuggestion>;
    return `${city.name}: ${describeLivingCosts(current)}`;
  }
  const { data: uni } = await supabaseAdmin
    .from("universities")
    .select("name, country_id, countries(name)")
    .eq("id", universityId)
    .maybeSingle();
  if (!uni) return null;
  if (field === "name") return uni.name;
  return (uni.countries as any)?.name ?? uni.country_id ?? null;
}

/** This university's change requests, newest first. */
export async function GET(request: Request) {
  try {
    const auth = await requireUniversityOwner(request);
    if ("response" in auth) return auth.response;

    const { data, error } = await supabaseAdmin
      .from("university_change_requests")
      .select(CHANGE_REQUEST_SELECT)
      .eq("university_id", auth.university.id)
      .order("created_at", { ascending: false });
    if (error) throw error;

    return NextResponse.json({
      success: true,
      requests: (data ?? []).map(mapChangeRequest),
    });
  } catch (error: any) {
    console.error("GET /api/university-portal/change-requests error:", error);
    return fail(error.message || "Failed to load change requests", 500);
  }
}

/** Asks the admins to change a locked detail. One pending request per field. */
export async function POST(request: Request) {
  try {
    const auth = await requireUniversityOwner(request);
    if ("response" in auth) return auth.response;

    const parsed = changeRequestInputSchema.safeParse(await request.json());
    if (!parsed.success) {
      return fail(parsed.error.issues[0]?.message ?? "Invalid request", 400);
    }
    const input = parsed.data;

    if (input.field !== "other") {
      const { data: pending, error: pendingError } = await supabaseAdmin
        .from("university_change_requests")
        .select("id")
        .eq("university_id", auth.university.id)
        .eq("field", input.field)
        .eq("status", "pending")
        .limit(1);
      if (pendingError) throw pendingError;
      if (pending?.length) {
        return fail(
          "You already have a pending request for this. Cancel it first to send a new one.",
          409,
        );
      }
    }

    // Living costs: the figures and the city they're for, applied on approval
    let requestedValue = input.requestedValue;
    let requestedData: Record<string, unknown> | null = null;
    if (input.field === "living_costs") {
      const city = await cityOf(auth.university.id);
      if (!city) {
        return fail(
          "Your university has no city linked yet, so living costs can't be suggested. Send a City change request first.",
          400,
        );
      }
      requestedData = { cityId: city.id, ...input.livingCosts };
      requestedValue = describeLivingCosts(input.livingCosts ?? {});
    }

    const { data, error } = await supabaseAdmin
      .from("university_change_requests")
      .insert({
        university_id: auth.university.id,
        field: input.field,
        current_value: await currentValue(auth.university.id, input.field),
        requested_value: requestedValue,
        ...(requestedData ? { requested_data: requestedData } : {}),
        reason: input.reason,
        submitted_by: auth.user.id,
      })
      .select(CHANGE_REQUEST_SELECT)
      .single();
    if (error) throw error;

    return NextResponse.json({ success: true, request: mapChangeRequest(data) });
  } catch (error: any) {
    console.error("POST /api/university-portal/change-requests error:", error);
    return fail(error.message || "Failed to send change request", 500);
  }
}
