import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import { getRequestUser, isAdminUser } from "@/lib/supabase/requestAuth";
import {
  COURSE_SELECT,
  adminCourseInputSchema,
  mapCourse,
  toCourseRow,
} from "@/lib/universityCourses";

export const dynamic = "force-dynamic";

const fail = (error: string, status: number) =>
  NextResponse.json({ success: false, error }, { status });

/**
 * Adds a course to any university. Admin-entered courses go live at once
 * (no review, no email to the university). A course with the same name at
 * the same university is refused, so re-importing a sheet adds no duplicates.
 */
export async function POST(request: Request) {
  try {
    const user = await getRequestUser(request);
    if (!isAdminUser(user)) return fail("Admin access required", 403);

    const parsed = adminCourseInputSchema.safeParse(await request.json());
    if (!parsed.success) {
      return fail(parsed.error.issues[0]?.message ?? "Invalid course", 400);
    }
    const { universityId, ...course } = parsed.data;

    const { data: university, error: uniError } = await supabaseAdmin
      .from("universities")
      .select("id")
      .eq("id", universityId)
      .maybeSingle();
    if (uniError) throw uniError;
    if (!university) return fail("University not found", 404);

    if (course.programId) {
      const { data: program, error } = await supabaseAdmin
        .from("programs")
        .select("id")
        .eq("id", course.programId)
        .maybeSingle();
      if (error) throw error;
      if (!program) return fail(`Unknown program: ${course.programId}`, 400);
    }

    // Same name at the same university, ignoring case
    const pattern = course.name.replace(/[\\%_]/g, (c) => `\\${c}`);
    const { data: existing, error: dupError } = await supabaseAdmin
      .from("university_courses")
      .select("id, status")
      .eq("university_id", universityId)
      .ilike("name", pattern)
      .limit(1);
    if (dupError) throw dupError;
    if (existing && existing.length > 0) {
      return fail(
        `"${course.name}" already exists at this university (${existing[0].status})`,
        409,
      );
    }

    const now = new Date().toISOString();
    const { data, error } = await supabaseAdmin
      .from("university_courses")
      .insert({
        ...toCourseRow(course),
        university_id: universityId,
        submitted_by: user!.id,
        status: "approved",
        reviewed_at: now,
      })
      .select(COURSE_SELECT)
      .single();
    if (error) throw error;

    return NextResponse.json({ success: true, course: mapCourse(data) });
  } catch (error: any) {
    console.error("POST /api/admin/course-requests error:", error);
    return fail(error.message || "Failed to add course", 500);
  }
}

/** Every university-submitted course, newest first. */
export async function GET(request: Request) {
  try {
    if (!isAdminUser(await getRequestUser(request))) {
      return NextResponse.json(
        { success: false, error: "Admin access required" },
        { status: 403 },
      );
    }

    const { data, error } = await supabaseAdmin
      .from("university_courses")
      .select(COURSE_SELECT)
      .order("created_at", { ascending: false });
    if (error) throw error;

    return NextResponse.json({
      success: true,
      courses: (data ?? []).map(mapCourse),
    });
  } catch (error: any) {
    console.error("GET /api/admin/course-requests error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to load courses" },
      { status: 500 },
    );
  }
}
