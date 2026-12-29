import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import { getRequestUser, isAdminUser } from "@/lib/supabase/requestAuth";
import {
  citySaveSchema,
  mapAdminCity,
  slugifyCity,
  toCityColumns,
} from "@/lib/citiesSchema";

export const dynamic = "force-dynamic";

const fail = (error: string, status: number) =>
  NextResponse.json({ success: false, error }, { status });

/** Every city, inactive ones included, by name. */
export async function GET(request: Request) {
  try {
    if (!isAdminUser(await getRequestUser(request))) {
      return fail("Admin access required", 403);
    }
    const { data, error } = await supabaseAdmin
      .from("cities")
      .select("*")
      .order("name", { ascending: true });
    if (error) throw error;
    return NextResponse.json({ success: true, cities: (data ?? []).map(mapAdminCity) });
  } catch (error: any) {
    console.error("GET /api/admin/cities error:", error);
    return fail(error.message || "Failed to load cities", 500);
  }
}

/**
 * Adds or updates a city. With `id`: updates that city. Without: updates
 * the country's city with the same name (ignoring case), or adds a new one
 * with a slug id. Fields not sent keep their stored value.
 */
export async function POST(request: Request) {
  try {
    if (!isAdminUser(await getRequestUser(request))) {
      return fail("Admin access required", 403);
    }
    const parsed = citySaveSchema.safeParse(await request.json());
    if (!parsed.success) {
      return fail(parsed.error.issues[0]?.message ?? "Invalid city", 400);
    }
    const input = parsed.data;

    const { data: country, error: countryError } = await supabaseAdmin
      .from("countries")
      .select("id")
      .eq("id", input.countryId)
      .maybeSingle();
    if (countryError) throw countryError;
    if (!country) return fail(`Unknown country: ${input.countryId}`, 400);

    // Which city this is
    let targetId: string | null = null;
    if (input.id) {
      const { data, error } = await supabaseAdmin
        .from("cities")
        .select("id")
        .eq("id", input.id)
        .maybeSingle();
      if (error) throw error;
      if (!data) return fail(`No city with the ID "${input.id}"`, 404);
      targetId = data.id;
    } else {
      const { data, error } = await supabaseAdmin
        .from("cities")
        .select("id")
        .eq("country_id", input.countryId)
        .ilike("name", input.name.replace(/[\\%_]/g, "\\$&"))
        .limit(1);
      if (error) throw error;
      targetId = data?.[0]?.id ?? null;
    }

    const columns = toCityColumns(input);
    const now = new Date().toISOString();

    if (targetId) {
      const { data, error } = await supabaseAdmin
        .from("cities")
        .update({ ...columns, updated_at: now })
        .eq("id", targetId)
        .select("*")
        .single();
      if (error) throw error;
      return NextResponse.json({ success: true, created: false, city: mapAdminCity(data) });
    }

    // New city: a slug id, made unique with the country when taken
    const baseId = slugifyCity(input.name) || "city";
    const { data: clash, error: clashError } = await supabaseAdmin
      .from("cities")
      .select("id")
      .in("id", [baseId, `${baseId}-${input.countryId}`]);
    if (clashError) throw clashError;
    const taken = new Set((clash ?? []).map((c: any) => c.id));
    const newId = !taken.has(baseId)
      ? baseId
      : !taken.has(`${baseId}-${input.countryId}`)
        ? `${baseId}-${input.countryId}`
        : `${baseId}-${input.countryId}-${Date.now().toString(36)}`;

    const { data, error } = await supabaseAdmin
      .from("cities")
      .insert({ is_active: true, ...columns, id: newId })
      .select("*")
      .single();
    if (error) throw error;
    return NextResponse.json({ success: true, created: true, city: mapAdminCity(data) });
  } catch (error: any) {
    console.error("POST /api/admin/cities error:", error);
    return fail(error.message || "Failed to save city", 500);
  }
}
