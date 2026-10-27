import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import { getRequestUser, isAdminUser } from "@/lib/supabase/requestAuth";
import {
  CHANGE_REQUEST_SELECT,
  mapChangeRequest,
} from "@/lib/universityChangeRequests";

export const dynamic = "force-dynamic";

/** Every university change request, newest first. */
export async function GET(request: Request) {
  try {
    if (!isAdminUser(await getRequestUser(request))) {
      return NextResponse.json(
        { success: false, error: "Admin access required" },
        { status: 403 },
      );
    }

    const { data, error } = await supabaseAdmin
      .from("university_change_requests")
      .select(CHANGE_REQUEST_SELECT)
      .order("created_at", { ascending: false });
    if (error) throw error;

    return NextResponse.json({
      success: true,
      requests: (data ?? []).map(mapChangeRequest),
    });
  } catch (error: any) {
    console.error("GET /api/admin/change-requests error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to load change requests" },
      { status: 500 },
    );
  }
}
