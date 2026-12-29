import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { buildPaper } from "@/lib/testPrep/paper";
import { getTestSettings } from "@/lib/testPrep/settings";
import type { PaperResponse } from "@/lib/testPrep/types";

const paperSchema = z.object({
  examSlug: z.string().min(1),
});

/**
 * POST /api/test-prep/paper: draws a paper from the exam's paper format and question bank.
 * Answers { comingSoon: true } when no format is set or the bank cannot fill it yet.
 */
export async function POST(req: NextRequest) {
  try {
    const { examSlug } = paperSchema.parse(await req.json());
    const settings = await getTestSettings(examSlug.toLowerCase());

    if (!settings?.enabled) {
      return NextResponse.json(
        { error: "The online test for this exam is currently unavailable." },
        { status: 404 },
      );
    }

    const built = await buildPaper(settings);
    if (built.status === "coming_soon") {
      // Logged for the team; the student sees only that the test is coming soon
      console.warn(`Online test ${settings.examSlug} not ready: ${built.reason}`);
      return NextResponse.json<PaperResponse>({
        comingSoon: true,
        message: `The ${settings.examName} online test is coming soon. We're preparing the question paper — please check back shortly.`,
      });
    }

    return NextResponse.json<PaperResponse>(built.paper);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }
    console.error("Paper generation failed:", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Failed to generate paper" }, { status: 500 });
  }
}
