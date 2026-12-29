import { NextResponse } from "next/server";
import { z } from "zod";
import { supabaseAdmin } from "@/lib/supabase/server";
import { getRequestUser, isAdminUser } from "@/lib/supabase/requestAuth";
import { COURSE_SELECT, mapCourse } from "@/lib/universityCourses";
import {
  notify,
  sendCourseDecision,
  universityContactEmail,
} from "@/lib/email/sendEmail";
import {
  notifyWhatsApp,
  sendCourseDecisionWhatsApp,
} from "@/lib/whatsapp/templates";
import { universityAlertWhatsApp } from "@/lib/whatsapp/universityAlerts";

export const dynamic = "force-dynamic";

interface Params {
  params: Promise<{ id: string }>;
}

const reviewSchema = z.object({
  status: z.enum(["approved", "rejected", "pending"]),
  // Shown to the university, e.g. why a course was rejected
  adminNote: z
    .string()
    .trim()
    .max(1000)
    .nullable()
    .default(null)
    .transform((v) => (v ? v : null)),
});

/** Approves, rejects or reopens a course. */
export async function PATCH(request: Request, { params }: Params) {
  try {
    if (!isAdminUser(await getRequestUser(request))) {
      return NextResponse.json(
        { success: false, error: "Admin access required" },
        { status: 403 },
      );
    }
    const { id } = await params;
    if (!z.string().uuid().safeParse(id).success) {
      return NextResponse.json(
        { success: false, error: "Invalid course id" },
        { status: 400 },
      );
    }

    const parsed = reviewSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message },
        { status: 400 },
      );
    }

    const { data: before } = await supabaseAdmin
      .from("university_courses")
      .select("status")
      .eq("id", id)
      .maybeSingle();

    const now = new Date().toISOString();
    const { data, error } = await supabaseAdmin
      .from("university_courses")
      .update({
        status: parsed.data.status,
        admin_note: parsed.data.adminNote,
        reviewed_at: parsed.data.status === "pending" ? null : now,
        updated_at: now,
      })
      .eq("id", id)
      .select(COURSE_SELECT)
      .maybeSingle();
    if (error) throw error;
    if (!data) {
      return NextResponse.json(
        { success: false, error: "Course not found" },
        { status: 404 },
      );
    }

    const course = mapCourse(data);
    // Email only on a new decision, not when just the note is re-saved
    if (course.status !== "pending" && course.status !== before?.status) {
      const contact = await universityContactEmail(course.universityId).catch(
        () => null,
      );
      if (contact) {
        await notify("Course decision email", () =>
          sendCourseDecision(
            contact.email,
            contact.universityName,
            course.name,
            course.status === "approved",
            course.adminNote,
          ),
        );
      }
      const alert = await universityAlertWhatsApp(course.universityId);
      if (alert) {
        await notifyWhatsApp("Course decision WhatsApp", () =>
          sendCourseDecisionWhatsApp(
            alert.phone,
            alert.universityName,
            course.name,
            course.status === "approved",
            course.adminNote,
          ),
        );
      }
    }

    return NextResponse.json({ success: true, course });
  } catch (error: any) {
    console.error("PATCH /api/admin/course-requests error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to review course" },
      { status: 500 },
    );
  }
}
