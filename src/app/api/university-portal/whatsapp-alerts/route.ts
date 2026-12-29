import { NextResponse } from "next/server";
import { z } from "zod";
import { supabaseAdmin } from "@/lib/supabase/server";
import { requireUniversityOwner } from "@/lib/universityPortal";
import { toWhatsAppNumber } from "@/lib/whatsapp/client";

export const dynamic = "force-dynamic";

const fail = (error: string, status: number) =>
  NextResponse.json({ success: false, error }, { status });

/** The number this university gets WhatsApp alerts on, or null. */
export async function GET(request: Request) {
  try {
    const auth = await requireUniversityOwner(request);
    if ("response" in auth) return auth.response;

    const { data, error } = await supabaseAdmin
      .from("university_whatsapp_alerts")
      .select("phone, opted_in_at")
      .eq("university_id", auth.university.id)
      .maybeSingle();
    if (error) throw error;

    return NextResponse.json({
      success: true,
      phone: data?.phone ? `+${data.phone}` : null,
      optedInAt: data?.opted_in_at ?? null,
    });
  } catch (error: any) {
    console.error("GET /api/university-portal/whatsapp-alerts error:", error);
    return fail(error.message || "Failed to load WhatsApp alerts", 500);
  }
}

const putSchema = z.object({
  phone: z.string().min(8).max(32),
  // The opt-in box must be ticked: alerts are sent only to a number that agreed to them
  consent: z.literal(true, {
    errorMap: () => ({ message: "Please confirm this number may receive WhatsApp alerts." }),
  }),
});

/** Turns alerts on for a number, or changes it. */
export async function PUT(request: Request) {
  try {
    const auth = await requireUniversityOwner(request);
    if ("response" in auth) return auth.response;

    const parsed = putSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return fail(parsed.error.errors[0].message, 400);

    const phone = toWhatsAppNumber(parsed.data.phone);
    if (!phone) {
      return fail(
        "Enter a WhatsApp number with its country code, e.g. +91 98765 43210 or +44 7700 900123.",
        400,
      );
    }

    const now = new Date().toISOString();
    const { error } = await supabaseAdmin.from("university_whatsapp_alerts").upsert(
      {
        university_id: auth.university.id,
        phone,
        opted_in_by: auth.user.id,
        opted_in_at: now,
        updated_at: now,
      },
      { onConflict: "university_id" },
    );
    if (error) throw error;

    return NextResponse.json({ success: true, phone: `+${phone}`, optedInAt: now });
  } catch (error: any) {
    console.error("PUT /api/university-portal/whatsapp-alerts error:", error);
    return fail(error.message || "Failed to save WhatsApp alerts", 500);
  }
}

/** Turns alerts off. */
export async function DELETE(request: Request) {
  try {
    const auth = await requireUniversityOwner(request);
    if ("response" in auth) return auth.response;

    const { error } = await supabaseAdmin
      .from("university_whatsapp_alerts")
      .delete()
      .eq("university_id", auth.university.id);
    if (error) throw error;

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("DELETE /api/university-portal/whatsapp-alerts error:", error);
    return fail(error.message || "Failed to turn off WhatsApp alerts", 500);
  }
}
