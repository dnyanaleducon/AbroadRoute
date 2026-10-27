import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import { requireUniversityOwner } from "@/lib/universityPortal";
import {
  COURSE_SELECT,
  courseInputSchema,
  mapCourse,
  toCourseRow,
} from "@/lib/universityCourses";

export const dynamic = "force-dynamic";

const fail = (error: string, status: number) =>
  NextResponse.json({ success: false, error }, { status });

/** The owned university's courses in every status, newest first. */
export async function GET(request: Request) {
  try {
    const auth = await requireUniversityOwner(request);
    if ("response" in auth) return auth.response;

    const { data, error } = await supabaseAdmin
      .from("university_courses")
      .select(COURSE_SELECT)
      .eq("university_id", auth.university.id)
      .order("created_at", { ascending: false });
    if (error) throw error;

    return NextResponse.json({
      success: true,
      courses: (data ?? []).map(mapCourse),
    });
  } catch (error: any) {
    console.error("GET /api/university-portal/courses error:", error);
    return fail(error.message || "Failed to load courses", 500);
  }
}

/** Submits a new course; hidden until an admin approves it. */
export async function POST(request: Request) {
  try {
    const auth = await requireUniversityOwner(request);
    if ("response" in auth) return auth.response;

    const parsed = courseInputSchema.safeParse(await request.json());
    if (!parsed.success) {
      return fail(parsed.error.issues[0]?.message ?? "Invalid course", 400);
    }

    const { data, error } = await supabaseAdmin
      .from("university_courses")
      .insert({
        ...toCourseRow(parsed.data),
        university_id: auth.university.id,
        submitted_by: auth.user.id,
        status: "pending",
      })
      .select(COURSE_SELECT)
      .single();
    if (error) throw error;

    return NextResponse.json({ success: true, course: mapCourse(data) });
  } catch (error: any) {
    console.error("POST /api/university-portal/courses error:", error);
    return fail(error.message || "Failed to submit course", 500);
  }
}
