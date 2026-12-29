import { NextResponse } from "next/server";
import { sendDeadlineReminders } from "@/lib/whatsapp/deadlineReminders";
import { isWhatsAppNotifyEnabled } from "@/lib/whatsapp/templates";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Daily WhatsApp deadline reminders, called by Vercel Cron (vercel.json).
 * Vercel sends "Authorization: Bearer <CRON_SECRET>"; any other caller is
 * refused, and so is every caller while CRON_SECRET is unset.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isWhatsAppNotifyEnabled()) {
    return NextResponse.json({ skipped: "WhatsApp notifications are off" });
  }

  try {
    const result = await sendDeadlineReminders();
    console.log("WhatsApp deadline reminders:", result);
    return NextResponse.json(result);
  } catch (error: any) {
    console.error("WhatsApp deadline reminders failed:", error);
    return NextResponse.json(
      { error: error?.message || "Reminder run failed" },
      { status: 500 },
    );
  }
}
