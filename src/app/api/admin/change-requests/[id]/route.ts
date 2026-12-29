import { NextResponse } from "next/server";
import { z } from "zod";
import { supabaseAdmin } from "@/lib/supabase/server";
import { getRequestUser, isAdminUser } from "@/lib/supabase/requestAuth";
import {
  CHANGE_REQUEST_SELECT,
  LIVING_COST_FIELDS,
  mapChangeRequest,
} from "@/lib/universityChangeRequests";
import {
  notify,
  sendChangeRequestDecision,
  universityContactEmail,
} from "@/lib/email/sendEmail";
import {
  notifyWhatsApp,
  sendChangeDecisionWhatsApp,
} from "@/lib/whatsapp/templates";
import { universityAlertWhatsApp } from "@/lib/whatsapp/universityAlerts";

export const dynamic = "force-dynamic";

interface Params {
  params: Promise<{ id: string }>;
}

const reviewSchema = z.object({
  status: z.enum(["approved", "rejected"]),
  // Shown to the university, e.g. why a change was not made
  adminNote: z
    .string()
    .trim()
    .max(1000)
    .nullable()
    .default(null)
    .transform((v) => (v ? v : null)),
});

/**
 * Approves or rejects a change request. Approving a name change renames
 * the university and approving living costs writes them to its city;
 * city, country and other changes are made by the admin in the
 * Universities tab before approving.
 */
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
        { success: false, error: "Invalid request id" },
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
    const { status, adminNote } = parsed.data;

    const { data: existing, error: loadError } = await supabaseAdmin
      .from("university_change_requests")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (loadError) throw loadError;
    if (!existing) {
      return NextResponse.json(
        { success: false, error: "Change request not found" },
        { status: 404 },
      );
    }
    if (existing.status !== "pending") {
      return NextResponse.json(
        { success: false, error: "This request has already been reviewed" },
        { status: 409 },
      );
    }

    // Applied before the status changes, so a failure leaves it pending
    if (status === "approved" && existing.field === "name") {
      const { error } = await supabaseAdmin
        .from("universities")
        .update({
          name: existing.requested_value,
          updated_at: new Date().toISOString(),
        })
        .eq("id", existing.university_id);
      if (error) throw error;
    }

    if (status === "approved" && existing.field === "living_costs") {
      const suggested = existing.requested_data ?? {};
      const cityUpdate: Record<string, number> = {};
      for (const f of LIVING_COST_FIELDS) {
        const value = suggested[f.key];
        if (typeof value === "number" && value >= 0) cityUpdate[f.column] = value;
      }
      if (!suggested.cityId || Object.keys(cityUpdate).length === 0) {
        return NextResponse.json(
          { success: false, error: "This request has no living costs to apply" },
          { status: 400 },
        );
      }
      const { data: updatedCity, error } = await supabaseAdmin
        .from("cities")
        .update({ ...cityUpdate, updated_at: new Date().toISOString() })
        .eq("id", suggested.cityId)
        .select("id");
      if (error) throw error;
      if (!updatedCity?.length) {
        return NextResponse.json(
          { success: false, error: "The city in this request no longer exists" },
          { status: 404 },
        );
      }
    }

    const now = new Date().toISOString();
    const { data, error } = await supabaseAdmin
      .from("university_change_requests")
      .update({
        status,
        admin_note: adminNote,
        reviewed_at: now,
        updated_at: now,
      })
      .eq("id", id)
      .select(CHANGE_REQUEST_SELECT)
      .single();
    if (error) throw error;

    const changeRequest = mapChangeRequest(data);
    const contact = await universityContactEmail(
      changeRequest.universityId,
    ).catch(() => null);
    if (contact) {
      await notify("Change request decision email", () =>
        sendChangeRequestDecision(contact.email, contact.universityName, {
          field: changeRequest.field,
          requestedValue: changeRequest.requestedValue,
          approved: status === "approved",
          adminNote,
        }),
      );
    }
    const alert = await universityAlertWhatsApp(changeRequest.universityId);
    if (alert) {
      await notifyWhatsApp("Change request decision WhatsApp", () =>
        sendChangeDecisionWhatsApp(alert.phone, alert.universityName, {
          field: changeRequest.field,
          requestedValue: changeRequest.requestedValue,
          approved: status === "approved",
          adminNote,
        }),
      );
    }

    return NextResponse.json({ success: true, request: changeRequest });
  } catch (error: any) {
    console.error("PATCH /api/admin/change-requests error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to review request" },
      { status: 500 },
    );
  }
}
