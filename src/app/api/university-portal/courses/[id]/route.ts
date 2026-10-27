import { NextResponse } from "next/server";
import { z } from "zod";
import { supabaseAdmin } from "@/lib/supabase/server";
import { requireUniversityOwner } from "@/lib/universityPortal";
import {
  COURSE_SELECT,
  courseInputSchema,
  mapCourse,
  toCourseRow,
} from "@/lib/universityCourses";

export const dynamic = "force-dynamic";

interface Params {
  params: Promise<{ id: string }>;
}

const fail = (error: string, status: number) =>
  NextResponse.json({ success: false, error }, { status });

/** Edits one of the owned university's courses and sends it back for review. */
export async function PATCH(request: Request, { params }: Params) {
  try {
    const auth = await requireUniversityOwner(request);
    if ("response" in auth) return auth.response;
    const { id } = await params;
    if (!z.string().uuid().safeParse(id).success) {
      return fail("Invalid course id", 400);
    }

    const parsed = courseInputSchema.safeParse(await request.json());
    if (!parsed.success) {
      return fail(parsed.error.issues[0]?.message ?? "Invalid course", 400);
    }

    const { data, error } = await supabaseAdmin
      .from("university_courses")
      .update({
        ...toCourseRow(parsed.data),
        status: "pending",
        admin_note: null,
        reviewed_at: null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .eq("university_id", auth.university.id)
      .select(COURSE_SELECT)
      .maybeSingle();
    if (error) throw error;
    if (!data) return fail("Course not found", 404);

    return NextResponse.json({ success: true, course: mapCourse(data) });
  } catch (error: any) {
    console.error("PATCH /api/university-portal/courses error:", error);
    return fail(error.message || "Failed to update course", 500);
  }
}

export async function DELETE(request: Request, { params }: Params) {
  try {
    const auth = await requireUniversityOwner(request);
    if ("response" in auth) return auth.response;
    const { id } = await params;
    if (!z.string().uuid().safeParse(id).success) {
      return fail("Invalid course id", 400);
    }

    const { data, error } = await supabaseAdmin
      .from("university_courses")
      .delete()
      .eq("id", id)
      .eq("university_id", auth.university.id)
      .select("id");
    if (error) throw error;
    if (!data?.length) return fail("Course not found", 404);

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("DELETE /api/university-portal/courses error:", error);
    return fail(error.message || "Failed to delete course", 500);
  }
}
