import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import { getRequestUser, isAdminUser } from "@/lib/supabase/requestAuth";
import { getUniversityForUser } from "@/lib/universityPortal";
import { loadFieldSources } from "@/lib/universityFieldSources";
import { TRACKED_FIELDS } from "@/lib/dataSources";

export const dynamic = "force-dynamic";

/**
 * GET: who set each profile field of a university, and its current
 * values. Admins pass ?slug=; a university account gets its own.
 */
export async function GET(request: Request) {
  try {
    const user = await getRequestUser(request);
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Authentication required" },
        { status: 401 },
      );
    }

    let universityId: string | null = null;
    if (isAdminUser(user)) {
      const slug = new URL(request.url).searchParams.get("slug")?.trim().toLowerCase();
      if (!slug) {
        return NextResponse.json(
          { success: false, error: "slug is required" },
          { status: 400 },
        );
      }
      const { data } = await supabaseAdmin
        .from("universities")
        .select("id")
        .eq("slug", slug)
        .maybeSingle();
      universityId = data?.id ?? null;
    } else {
      universityId = (await getUniversityForUser(user))?.id ?? null;
    }
    if (!universityId) {
      return NextResponse.json(
        { success: false, error: "University not found" },
        { status: 404 },
      );
    }

    const { data: row, error } = await supabaseAdmin
      .from("universities")
      .select("*")
      .eq("id", universityId)
      .single();
    if (error) throw error;
    const values: Record<string, unknown> = {};
    for (const { field } of TRACKED_FIELDS) values[field] = row[field] ?? null;

    return NextResponse.json({
      success: true,
      sources: await loadFieldSources(universityId),
      values,
    });
  } catch (error: any) {
    console.error("GET /api/universities/field-sources error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to load field sources" },
      { status: 500 },
    );
  }
}
