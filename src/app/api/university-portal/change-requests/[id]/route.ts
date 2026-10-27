import { NextResponse } from "next/server";
import { z } from "zod";
import { supabaseAdmin } from "@/lib/supabase/server";
import { requireUniversityOwner } from "@/lib/universityPortal";

export const dynamic = "force-dynamic";

interface Params {
  params: Promise<{ id: string }>;
}

/** Cancels one of this university's pending change requests. */
export async function DELETE(request: Request, { params }: Params) {
  try {
    const auth = await requireUniversityOwner(request);
    if ("response" in auth) return auth.response;

    const { id } = await params;
    if (!z.string().uuid().safeParse(id).success) {
      return NextResponse.json(
        { success: false, error: "Invalid request id" },
        { status: 400 },
      );
    }

    const { data, error } = await supabaseAdmin
      .from("university_change_requests")
      .delete()
      .eq("id", id)
      .eq("university_id", auth.university.id)
      .eq("status", "pending")
      .select("id");
    if (error) throw error;
    if (!data?.length) {
      return NextResponse.json(
        { success: false, error: "Only pending requests can be cancelled" },
        { status: 404 },
      );
    }

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("DELETE /api/university-portal/change-requests error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to cancel request" },
      { status: 500 },
    );
  }
}
