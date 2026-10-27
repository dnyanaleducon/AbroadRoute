import { NextResponse } from "next/server";
import { z } from "zod";
import { supabaseAdmin } from "@/lib/supabase/server";
import { requireUniversityOwner } from "@/lib/universityPortal";

export const dynamic = "force-dynamic";

interface Params {
  params: Promise<{ id: string }>;
}

/**
 * Removes a team member or cancels an invite. The owner can remove
 * anyone; a member can only remove themselves (leave the team).
 */
export async function DELETE(request: Request, { params }: Params) {
  try {
    const auth = await requireUniversityOwner(request);
    if ("response" in auth) return auth.response;

    const { id } = await params;
    if (!z.string().uuid().safeParse(id).success) {
      return NextResponse.json(
        { success: false, error: "Invalid member id" },
        { status: 400 },
      );
    }

    let query = supabaseAdmin
      .from("university_members")
      .delete()
      .eq("id", id)
      .eq("university_id", auth.university.id);
    if (!auth.university.is_owner) query = query.eq("user_id", auth.user.id);

    const { data, error } = await query.select("id");
    if (error) throw error;
    if (!data?.length) {
      return NextResponse.json(
        { success: false, error: "You can't remove this member" },
        { status: 403 },
      );
    }

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("DELETE /api/university-portal/team error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to remove member" },
      { status: 500 },
    );
  }
}
