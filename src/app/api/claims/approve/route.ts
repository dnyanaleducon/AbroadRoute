import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import {
  getRequestUser,
  hasConfirmedEmail,
  isAdminUser,
} from "@/lib/supabase/requestAuth";
import { notify, sendClaimDecision } from "@/lib/email/sendEmail";

const slugify = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/**
 * universities.city is a required foreign key to cities.id: reuse the
 * country's city with this name, or add it so the university can point at it.
 */
async function findOrCreateCity(
  cityName: string,
  countryId: string,
  check: (error: { message: string } | null, step: string) => void,
): Promise<string> {
  const { data: existing, error: findError } = await supabaseAdmin
    .from("cities")
    .select("id")
    .eq("country_id", countryId)
    .ilike("name", cityName.replace(/[\\%_]/g, "\\$&"))
    .limit(1);
  check(findError, "Failed to look up city");
  if (existing?.[0]?.id) return existing[0].id;

  // Same-named city in another country: keep ids unique with the country
  const baseId = slugify(cityName) || "city";
  const { data: clash, error: clashError } = await supabaseAdmin
    .from("cities")
    .select("id")
    .eq("id", baseId)
    .limit(1);
  check(clashError, "Failed to look up city");
  const cityId = clash?.length ? `${baseId}-${countryId}` : baseId;

  const { error: insertError } = await supabaseAdmin.from("cities").upsert(
    { id: cityId, name: cityName, country_id: countryId, is_active: true },
    { onConflict: "id", ignoreDuplicates: true },
  );
  check(insertError, "Failed to create city for claim");
  return cityId;
}

export async function POST(request: Request) {
  try {
    const user = await getRequestUser(request);
    if (!isAdminUser(user)) {
      return NextResponse.json(
        { error: "Only administrators can review claims." },
        { status: user ? 403 : 401 },
      );
    }

    const body = await request.json();
    const { claimId, universityId, userId, action } = body;

    if (!claimId || !action) {
      return NextResponse.json(
        {
          error: "Claim ID and action ('approved' | 'rejected') are required.",
        },
        { status: 400 },
      );
    }

    const newStatus = action === "approved" ? "approved" : "rejected";
    // Optional reason, shown to the claimant (mainly for rejections)
    const reviewNote =
      typeof body.note === "string" && body.note.trim()
        ? body.note.trim().slice(0, 1000)
        : null;

    const isValidUuid = (id: any) =>
      typeof id === "string" &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        id,
      );

    const validUserId = isValidUuid(userId) ? userId : null;

    // 1. Fetch existing claim record if available
    // Supabase returns errors instead of throwing; surface them so a failed
    // step is reported to the admin rather than silently marked successful.
    const check = (error: { message: string } | null, step: string) => {
      if (error) throw new Error(`${step}: ${error.message}`);
    };

    let claimRecord: any = null;
    if (isValidUuid(claimId)) {
      const { data, error } = await supabaseAdmin
        .from("university_claims")
        .select("*")
        .eq("id", claimId)
        .maybeSingle();
      check(error, "Failed to load claim");
      if (!data) {
        return NextResponse.json(
          { error: "Claim not found." },
          { status: 404 },
        );
      }
      claimRecord = data;
    }

    // Never hand a university to an account that hasn't proved it owns its
    // email address (checked before anything is written)
    const claimantId =
      validUserId ||
      (isValidUuid(claimRecord?.user_id) ? claimRecord.user_id : null);
    if (newStatus === "approved" && claimantId) {
      const { data: claimant } =
        await supabaseAdmin.auth.admin.getUserById(claimantId);
      if (!hasConfirmedEmail(claimant?.user ?? null)) {
        return NextResponse.json(
          {
            error:
              "The claimant hasn't confirmed their account email yet, so the university can't be linked to it.",
          },
          { status: 409 },
        );
      }
    }

    {
      // 2. If approved, link university ownership in universities table.
      // Done before the status update so a failure here leaves the claim
      // pending instead of approved with no university behind it.
      if (newStatus === "approved") {
        const rawUniId = (universityId || claimRecord?.university_id || "")
          .toLowerCase()
          .trim();
        const rawUniName = (
          body.universityName ||
          claimRecord?.university_name ||
          ""
        ).trim();
        const rawEmail = (
          claimRecord?.official_email ||
          body.officialEmail ||
          ""
        )
          .trim()
          .toLowerCase();
        const emailDomain = rawEmail.includes("@")
          ? rawEmail.split("@")[1].trim()
          : "";

        // Claims carry the university's slug, or its id when made from its page
        const uniIsUuid = isValidUuid(rawUniId);
        // Unlisted institutions arrive as "custom-uni-<name-slug>"
        const normalizedSlug = uniIsUuid
          ? ""
          : rawUniId.replace(/^custom-uni-/, "");
        const targetUserId = claimantId;

        const updateData: Record<string, any> = {
          claimed_status: "verified",
          updated_at: new Date().toISOString(),
        };
        if (targetUserId) {
          updateData.claimed_by_user_id = targetUserId;
        }

        // Link exactly ONE university to the claimant: the first match by
        // id, slug, official email domain, then exact name. Linking every
        // match (or creating a new row as well) gave one user several
        // universities, e.g. a duplicate of one they already owned.
        const findOne = async (
          column: "id" | "slug" | "official_email_domain" | "name",
          value: string,
        ): Promise<string | null> => {
          let query = supabaseAdmin.from("universities").select("id");
          query =
            column === "name"
              ? query.ilike("name", value.replace(/[\\%_]/g, "\\$&"))
              : query.eq(column, value);
          const { data, error } = await query.limit(1);
          check(error, `Failed to look up university by ${column}`);
          return data?.[0]?.id ?? null;
        };

        let matchedId: string | null = null;
        if (uniIsUuid) matchedId = await findOne("id", rawUniId);
        if (!matchedId && normalizedSlug) {
          matchedId = await findOne("slug", normalizedSlug);
        }
        if (!matchedId && emailDomain) {
          matchedId = await findOne("official_email_domain", emailDomain);
        }
        if (!matchedId && rawUniName)
          matchedId = await findOne("name", rawUniName);

        if (matchedId) {
          const { error } = await supabaseAdmin
            .from("universities")
            .update(updateData)
            .eq("id", matchedId);
          check(error, "Failed to link university");
        } else {
          // University not in catalog yet: create a minimal, unfeatured entry
          // the claimant can fill in from the portal profile editor.
          const countryId = claimRecord?.country_id;
          const cityName = (claimRecord?.city_name || "").trim();
          if (!normalizedSlug || !rawUniName || !countryId || !cityName) {
            return NextResponse.json(
              {
                error:
                  "This university isn't in the catalog and the claim is missing its country or city, so it can't be created. Add the university from the admin catalog first, then approve the claim.",
              },
              { status: 409 },
            );
          }

          const cityId = await findOrCreateCity(cityName, countryId, check);
          const { error: insertError } = await supabaseAdmin
            .from("universities")
            .insert({
              name: rawUniName,
              slug: normalizedSlug,
              country_id: countryId,
              city: cityId,
              claimed_status: "verified",
              featured: false,
              official_email_domain: emailDomain || null,
              claimed_by_user_id: targetUserId,
            });
          check(insertError, "Failed to create university for claim");
        }

        // If user ID provided, upgrade user metadata role to university
        if (targetUserId) {
          const { error } = await supabaseAdmin.auth.admin.updateUserById(
            targetUserId,
            { user_metadata: { role: "university" } },
          );
          check(error, "Failed to grant university role");
        }
      }

      // 3. Update claim status in Supabase university_claims table
      const statusUpdate: Record<string, string | null> = {
        verification_status: newStatus,
        reviewed_at: new Date().toISOString(),
      };
      // Column from migration 0029; only sent when there is a note so
      // approvals keep working before that migration runs
      if (reviewNote) statusUpdate.review_note = reviewNote;
      if (isValidUuid(claimId)) {
        const { error } = await supabaseAdmin
          .from("university_claims")
          .update(statusUpdate)
          .eq("id", claimId);
        check(error, "Failed to update claim status");
      } else if (universityId) {
        const { error } = await supabaseAdmin
          .from("university_claims")
          .update(statusUpdate)
          .eq("university_id", universityId);
        check(error, "Failed to update claim status");
      }
    }

    // Tell the applicant at the official address they verified
    if (claimRecord?.official_email) {
      await notify("Claim decision email", () =>
        sendClaimDecision(
          claimRecord.official_email,
          claimRecord.applicant_name || "there",
          claimRecord.university_name || "your university",
          newStatus === "approved",
          reviewNote,
        ),
      );
    }

    return NextResponse.json({
      success: true,
      claimId,
      status: newStatus,
      message: `Claim ${newStatus} successfully!`,
    });
  } catch (err: any) {
    console.error("POST /api/claims/approve error:", err);
    return NextResponse.json(
      { error: err?.message || "Failed to process claim request." },
      { status: 500 },
    );
  }
}
