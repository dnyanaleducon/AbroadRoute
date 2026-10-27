import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import { getRequestUser, isAdminUser } from "@/lib/supabase/requestAuth";
import { COURSE_SELECT, mapCourse } from "@/lib/universityCourses";

export const dynamic = "force-dynamic";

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
