import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import { getRequestUser, isAdminUser } from "@/lib/supabase/requestAuth";
import { fetchCompareUniversities } from "@/lib/compareData";
import { computeProfileCompleteness } from "@/lib/profileCompleteness";

export const dynamic = "force-dynamic";

export interface ProfileScoreRow {
  id: string;
  slug: string;
  name: string;
  countryName: string | null;
  claimedStatus: string | null;
  percent: number;
  level: string;
  missingCount: number;
  // Biggest missing items first: what to ask the university for
  nextSteps: { title: string; points: number }[];
  contactEmail: string | null;
  updatedAt: string | null;
}

/**
 * Profile completeness of every university, scored exactly as its portal
 * shows it, lowest first. Contact emails are the owner's sign-in email,
 * else the official address on file.
 */
export async function GET(request: Request) {
  try {
    if (!isAdminUser(await getRequestUser(request))) {
      return NextResponse.json(
        { success: false, error: "Admin access required" },
        { status: 403 },
      );
    }

    const [universities, { data: ownerRows, error }] = await Promise.all([
      fetchCompareUniversities(),
      supabaseAdmin
        .from("universities")
        .select("id, claimed_by_user_id, official_email_address, updated_at"),
    ]);
    if (error) throw error;

    const extra = new Map((ownerRows ?? []).map((r: any) => [r.id, r]));
    const ownerIds = [
      ...new Set(
        (ownerRows ?? [])
          .map((r: any) => r.claimed_by_user_id)
          .filter(Boolean) as string[],
      ),
    ];
    const ownerEmails = new Map<string, string>();
    await Promise.all(
      ownerIds.map(async (id) => {
        const { data } = await supabaseAdmin.auth.admin.getUserById(id);
        if (data?.user?.email) ownerEmails.set(id, data.user.email);
      }),
    );

    const rows: ProfileScoreRow[] = universities
      .map((u) => {
        const c = computeProfileCompleteness(u);
        const e: any = extra.get(u.id) ?? {};
        return {
          id: u.id,
          slug: u.slug,
          name: u.name,
          countryName: u.countryName,
          claimedStatus: u.claimedStatus,
          percent: c.percent,
          level: c.level,
          missingCount: c.nextSteps.length,
          nextSteps: c.nextSteps.map((s) => ({ title: s.title, points: s.points })),
          contactEmail:
            (e.claimed_by_user_id && ownerEmails.get(e.claimed_by_user_id)) ||
            e.official_email_address ||
            null,
          updatedAt: e.updated_at ?? null,
        };
      })
      .sort((a, b) => a.percent - b.percent || a.name.localeCompare(b.name));

    return NextResponse.json({ success: true, rows });
  } catch (error: any) {
    console.error("GET /api/admin/profile-scores error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to load profile scores" },
      { status: 500 },
    );
  }
}
