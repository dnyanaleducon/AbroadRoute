import { NextResponse } from "next/server";
import { z } from "zod";
import { supabaseAdmin } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

const BOT_PATTERN =
  /bot|crawl|spider|slurp|preview|facebookexternalhit|headless|lighthouse|monitor/i;

/**
 * Counts one view of a university's public page (sent by the page itself).
 * Bots are skipped, and each visitor counts once per university per 30
 * minutes. Always answers 204 so the page never shows an error.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const parsed = z.object({ universityId: z.string().uuid() }).safeParse(body);
    if (!parsed.success) return new NextResponse(null, { status: 204 });
    const { universityId } = parsed.data;

    const userAgent = request.headers.get("user-agent") || "";
    if (!userAgent || BOT_PATTERN.test(userAgent)) {
      return new NextResponse(null, { status: 204 });
    }

    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    if (!(await rateLimit(`view:${universityId}:${ip}`, 1, 30 * 60_000))) {
      return new NextResponse(null, { status: 204 });
    }

    const { error } = await supabaseAdmin.rpc("record_university_view", {
      p_university_id: universityId,
    });
    if (error) console.warn("record_university_view failed:", error.message);
  } catch (err) {
    console.warn("POST /api/universities/view error:", err);
  }
  return new NextResponse(null, { status: 204 });
}
