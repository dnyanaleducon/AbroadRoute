import "server-only";
import type { User } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import { getRequestUser, hasConfirmedEmail } from "@/lib/supabase/requestAuth";
import { fetchUniversityProfile } from "@/lib/compareData";
import { fetchSiteSettings } from "@/lib/siteContent";
import type {
  InquiryStatus,
  UniversityPortalData,
} from "@/lib/universityPortalTypes";

export interface OwnedUniversity {
  id: string;
  slug: string;
  name: string;
  country_id: string | null;
  // false for team members (university_members); only the owner manages the team
  is_owner: boolean;
}

const UNIVERSITY_COLUMNS = "id, slug, name, country_id";

/**
 * The university this account manages, if any: the one it claimed, else
 * one it is a team member of. A pending invite to this account's
 * confirmed email is accepted here, on first sign-in.
 */
export async function getUniversityForUser(
  user: User,
): Promise<OwnedUniversity | null> {
  const { data: owned } = await supabaseAdmin
    .from("universities")
    .select(UNIVERSITY_COLUMNS)
    .eq("claimed_by_user_id", user.id)
    .limit(1)
    .maybeSingle();
  if (owned) return { ...owned, is_owner: true };

  // Errors here (e.g. before migration 0035) just mean no membership
  const { data: membership } = await supabaseAdmin
    .from("university_members")
    .select("id, university_id")
    .eq("user_id", user.id)
    .eq("status", "active")
    .limit(1)
    .maybeSingle();
  let universityId: string | null = membership?.university_id ?? null;

  if (!universityId && user.email && hasConfirmedEmail(user)) {
    const { data: invite } = await supabaseAdmin
      .from("university_members")
      .select("id, university_id")
      .eq("email", user.email.toLowerCase())
      .eq("status", "invited")
      .limit(1)
      .maybeSingle();
    if (invite) {
      const { error } = await supabaseAdmin
        .from("university_members")
        .update({
          user_id: user.id,
          status: "active",
          accepted_at: new Date().toISOString(),
        })
        .eq("id", invite.id)
        .eq("status", "invited");
      if (!error) {
        universityId = invite.university_id;
        // So sign-in sends this account to the university portal
        if (user.user_metadata?.role !== "university") {
          await supabaseAdmin.auth.admin.updateUserById(user.id, {
            user_metadata: { role: "university" },
          });
        }
      }
    }
  }
  if (!universityId) return null;

  const { data: uni } = await supabaseAdmin
    .from("universities")
    .select(UNIVERSITY_COLUMNS)
    .eq("id", universityId)
    .maybeSingle();
  return uni ? { ...uni, is_owner: false } : null;
}

/** Signed-in user and their claimed university, or an error response. */
export async function requireUniversityOwner(
  request: Request,
): Promise<{ user: User; university: OwnedUniversity } | { response: NextResponse }> {
  const user = await getRequestUser(request);
  if (!user) {
    return { response: NextResponse.json({ success: false, error: "Please sign in" }, { status: 401 }) };
  }
  const university = await getUniversityForUser(user);
  if (!university) {
    return {
      response: NextResponse.json(
        { success: false, error: "No verified university profile for this account" },
        { status: 403 },
      ),
    };
  }
  return { user, university };
}

const INQUIRY_STATUSES: InquiryStatus[] = ["new", "reviewing", "shortlisted", "contacted"];

export async function loadUniversityPortal(user: User): Promise<UniversityPortalData> {
  const owned = await getUniversityForUser(user);

  const [programsRes, plansRes, settings, claimRes, specialisationsRes] = await Promise.all([
    supabaseAdmin.from("programs").select("id, name").order("name"),
    supabaseAdmin
      .from("university_listing_plans")
      .select("*")
      .eq("is_active", true)
      .order("sort_order", { ascending: true }),
    fetchSiteSettings(),
    supabaseAdmin
      .from("university_claims")
      .select("*")
      .or(
        [
          `user_id.eq.${user.id}`,
          hasConfirmedEmail(user) && `official_email.eq."${user.email}"`,
        ]
          .filter(Boolean)
          .join(","),
      )
      .order("created_at", { ascending: false })
      .limit(1),
    supabaseAdmin.from("specialisations").select("program_slug, focus_areas"),
  ]);

  // Each stream's disciplines, deduplicated in catalog order
  const disciplineOptions: Record<string, string[]> = {};
  for (const s of specialisationsRes.data ?? []) {
    const list = (disciplineOptions[String(s.program_slug)] ??= []);
    for (const area of Array.isArray(s.focus_areas) ? s.focus_areas : []) {
      if (typeof area === "string" && area.trim() && !list.includes(area.trim())) {
        list.push(area.trim());
      }
    }
  }

  const programNames = new Map<string, string>(
    (programsRes.data ?? []).map((p: any) => [String(p.id), p.name]),
  );

  let inquiries: UniversityPortalData["inquiries"] = [];
  let pageViews: UniversityPortalData["pageViews"] = [];
  if (owned) {
    // Fails before migration 0033: no views to show then
    const { data: viewRows } = await supabaseAdmin
      .from("university_page_views")
      .select("viewed_on, views")
      .eq("university_id", owned.id)
      .order("viewed_on", { ascending: true });
    pageViews = (viewRows ?? []).map((v: any) => ({
      date: v.viewed_on,
      views: Number(v.views) || 0,
    }));

    const { data: leadRows } = await supabaseAdmin
      .from("leads")
      .select(
        "id, full_name, email, phone, program_target, highest_education, ielts_score, budget_range_inr, intake_year, university_status, created_at, countries(name)",
      )
      .eq("university_id", owned.id)
      .order("created_at", { ascending: false })
      .limit(500);
    inquiries = (leadRows ?? []).map((l: any) => ({
      id: l.id,
      fullName: l.full_name,
      email: l.email,
      phone: l.phone,
      countryName: l.countries?.name ?? null,
      programId: l.program_target ?? null,
      programName: l.program_target
        ? (programNames.get(String(l.program_target)) ?? String(l.program_target))
        : null,
      highestEducation: l.highest_education ?? null,
      ieltsScore: l.ielts_score ?? null,
      budgetRange: l.budget_range_inr ?? null,
      intakeYear: l.intake_year ?? null,
      status: INQUIRY_STATUSES.includes(l.university_status) ? l.university_status : "new",
      createdAt: l.created_at,
    }));
  }

  const claim = claimRes.data?.[0];
  return {
    university: owned ? await fetchUniversityProfile(owned.slug) : null,
    claim: claim
      ? {
          universityName: claim.university_name,
          status: claim.verification_status,
          createdAt: claim.created_at ?? null,
          reviewNote: claim.review_note ?? null,
        }
      : null,
    programsCatalog: (programsRes.data ?? []).map((p: any) => ({
      id: String(p.id),
      name: p.name,
    })),
    disciplineOptions,
    inquiries,
    pageViews,
    listingPlans: (plansRes.data ?? []).map((p: any) => ({
      id: p.id,
      name: p.name,
      tagline: p.tagline ?? null,
      priceINR: p.price_inr ?? null,
      priceUSD: p.price_usd ?? null,
      billingPeriod: p.billing_period ?? null,
      features: String(p.features ?? "")
        .split("\n")
        .map((f) => f.trim())
        .filter(Boolean),
    })),
    contactEmail: settings.contact_email ?? null,
  };
}
