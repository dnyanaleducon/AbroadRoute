import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { gradePaper } from "@/lib/testPrep/paper";
import { getTestSettings } from "@/lib/testPrep/settings";

const gradeSchema = z.object({
  examSlug: z.string().min(1),
  paperId: z.string().uuid(),
  candidate: z.object({
    fullName: z.string().min(2),
    phone: z.string().regex(/^[6-9]\d{9}$/),
    email: z.string().email(),
  }),
  answers: z
    .array(
      z.object({
        questionId: z.string().uuid(),
        selectedIndex: z.number().int().min(0).nullable().optional(),
        text: z.string().max(10000).nullable().optional(),
      }),
    )
    .max(200),
});

export async function POST(req: NextRequest) {
  try {
    const { examSlug, paperId, candidate, answers } = gradeSchema.parse(await req.json());
    const settings = await getTestSettings(examSlug.toLowerCase());
    if (!settings) {
      return NextResponse.json({ error: "Invalid test submission" }, { status: 400 });
    }

    const outcome = await gradePaper(settings, paperId, answers);
    if (outcome.status === "invalid") {
      return NextResponse.json({ error: "Invalid test submission" }, { status: 400 });
    }

    // TODO: email the result to `candidate.email` once the email service is configured.
    void candidate;

    // The review reveals the answer keys, so only send it when the admin allows it.
    const { result } = outcome;
    return NextResponse.json(settings.showAnswerReview ? result : { ...result, review: undefined });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "Invalid test submission" }, { status: 400 });
    }
    console.error("Grading failed:", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Failed to grade test" }, { status: 500 });
  }
}
