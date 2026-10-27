import { NextResponse } from "next/server";
import { z } from "zod";
import { supabaseAdmin } from "@/lib/supabase/server";
import { requireUniversityOwner } from "@/lib/universityPortal";
import { notify, sendTeamInvite } from "@/lib/email/sendEmail";

export const dynamic = "force-dynamic";

const MAX_MEMBERS = 10;

const fail = (error: string, status: number) =>
  NextResponse.json({ success: false, error }, { status });

const mapMember = (m: any) => ({
  id: m.id,
  email: m.email,
  status: m.status as "invited" | "active",
  createdAt: m.created_at,
  acceptedAt: m.accepted_at ?? null,
});

/** The university's owner and team members. Visible to the whole team. */
export async function GET(request: Request) {
  try {
    const auth = await requireUniversityOwner(request);
    if ("response" in auth) return auth.response;

    const [{ data: uni }, { data: members, error }] = await Promise.all([
      supabaseAdmin
        .from("universities")
        .select("claimed_by_user_id")
        .eq("id", auth.university.id)
        .maybeSingle(),
      supabaseAdmin
        .from("university_members")
        .select("*")
        .eq("university_id", auth.university.id)
        .order("created_at", { ascending: true }),
    ]);
    if (error) throw error;

    let ownerEmail: string | null = null;
    if (uni?.claimed_by_user_id) {
      const { data } = await supabaseAdmin.auth.admin.getUserById(
        uni.claimed_by_user_id,
      );
      ownerEmail = data?.user?.email ?? null;
    }

    return NextResponse.json({
      success: true,
      isOwner: auth.university.is_owner,
      currentEmail: auth.user.email?.toLowerCase() ?? null,
      ownerEmail,
      members: (members ?? []).map(mapMember),
    });
  } catch (error: any) {
    console.error("GET /api/university-portal/team error:", error);
    return fail(error.message || "Failed to load the team", 500);
  }
}

/** Invites someone by email (owner only). */
export async function POST(request: Request) {
  try {
    const auth = await requireUniversityOwner(request);
    if ("response" in auth) return auth.response;
    if (!auth.university.is_owner) {
      return fail("Only the account that claimed the university can invite people", 403);
    }

    const parsed = z
      .object({ email: z.string().trim().toLowerCase().email("Enter a valid email address") })
      .safeParse(await request.json());
    if (!parsed.success) {
      return fail(parsed.error.issues[0]?.message ?? "Invalid email", 400);
    }
    const { email } = parsed.data;
    if (email === auth.user.email?.toLowerCase()) {
      return fail("That's your own account", 400);
    }

    const { count, error: countError } = await supabaseAdmin
      .from("university_members")
      .select("id", { count: "exact", head: true })
      .eq("university_id", auth.university.id);
    if (countError) throw countError;
    if ((count ?? 0) >= MAX_MEMBERS) {
      return fail(`A team can have at most ${MAX_MEMBERS} members`, 400);
    }

    const { data, error } = await supabaseAdmin
      .from("university_members")
      .insert({
        university_id: auth.university.id,
        email,
        invited_by: auth.user.id,
      })
      .select("*")
      .single();
    if (error) {
      if (error.code === "23505") return fail("This person is already on the team", 409);
      throw error;
    }

    await notify("Team invite email", () =>
      sendTeamInvite(email, auth.university.name, auth.user.email ?? null),
    );

    return NextResponse.json({ success: true, member: mapMember(data) });
  } catch (error: any) {
    console.error("POST /api/university-portal/team error:", error);
    return fail(error.message || "Failed to invite", 500);
  }
}
