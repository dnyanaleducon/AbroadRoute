import "server-only";
import { supabaseAdmin } from "@/lib/supabase/server";
import {
  BANK_QUESTION_SELECT,
  choiceOptions,
  correctOptionIndex,
  isBlankCorrect,
  isUsableOnline,
  type BankQuestionRow,
} from "./answerKey";
import { blueprintMarks } from "./settings";
import {
  AUTO_MARKED_TYPES,
  CHOICE_TYPES,
  sameTopic,
  type GeneratedPaper,
  type PaperBlueprintGroup,
  type PaperBlueprintItem,
  type QuestionReview,
  type SectionScore,
  type TestModuleSettings,
  type TestResult,
} from "./types";

/** One question slot of a stored paper (test_papers.items). */
interface PaperItem {
  questionId: string;
  marks: number;
  groupIndex: number;
  /** Section name shown for the question, fixed when the paper is drawn. */
  section: string;
}

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

function sectionName(settings: TestModuleSettings, ...ids: (string | null)[]): string {
  for (const id of ids) {
    const name = id && settings.sections.find((s) => s.id === id)?.name;
    if (name) return name;
  }
  return "General";
}

export type BuildPaperResult =
  | { status: "ready"; paper: GeneratedPaper }
  | { status: "coming_soon"; reason: string };

/**
 * Fills the exam's paper format with random approved questions from study_questions and
 * stores the paper in test_papers. Every sub-question of the format needs a question of
 * the right section, type and difficulty, used once per paper; if the format is empty or
 * the bank cannot fill it, the test is "coming soon".
 */
export async function buildPaper(settings: TestModuleSettings): Promise<BuildPaperResult> {
  const blueprint = settings.blueprint;
  if (blueprint.length === 0) {
    return { status: "coming_soon", reason: "no paper format" };
  }

  const { data, error } = await supabaseAdmin
    .from("study_questions")
    .select(BANK_QUESTION_SELECT)
    .eq("exam_id", settings.examId)
    .eq("status", "approved")
    .limit(10000);
  if (error) throw new Error(`study_questions fetch failed: ${error.message}`);

  const bank = ((data ?? []) as BankQuestionRow[]).filter(isUsableOnline);
  if (bank.length === 0) {
    return { status: "coming_soon", reason: "no approved questions" };
  }

  // Slots asking for a specific difficulty pick first, so "any" slots don't use up
  // the only question of a difficulty another slot needs.
  type Slot = { group: PaperBlueprintGroup; groupIndex: number; item: PaperBlueprintItem; order: number };
  const slots: Slot[] = [];
  blueprint.forEach((group, groupIndex) =>
    group.items.forEach((item) => slots.push({ group, groupIndex, item, order: slots.length })),
  );
  const pickOrder = [...slots].sort(
    (a, b) => Number(a.item.difficulty === "any") - Number(b.item.difficulty === "any"),
  );

  const shuffled = shuffle(bank);
  const used = new Set<string>();
  const picked = new Map<number, BankQuestionRow>();
  for (const slot of pickOrder) {
    const question = shuffled.find(
      (q) =>
        !used.has(q.id) &&
        q.question_type === slot.group.questionType &&
        (!slot.group.sectionId || q.section_id === slot.group.sectionId) &&
        (!slot.group.topic?.trim() || sameTopic(q.topic, slot.group.topic)) &&
        (slot.item.difficulty === "any" || q.difficulty === slot.item.difficulty),
    );
    if (!question) {
      return {
        status: "coming_soon",
        reason: `not enough approved ${slot.group.questionType} questions${
          slot.group.topic ? ` with topic "${slot.group.topic}"` : ""
        } for "${slot.group.title}" (${slot.item.difficulty})`,
      };
    }
    used.add(question.id);
    picked.set(slot.order, question);
  }

  const items: PaperItem[] = slots.map((slot) => {
    const q = picked.get(slot.order)!;
    return {
      questionId: q.id,
      marks: slot.item.marks,
      groupIndex: slot.groupIndex,
      section: sectionName(settings, q.section_id, slot.group.sectionId),
    };
  });

  const { data: row, error: insertError } = await supabaseAdmin
    .from("test_papers")
    .insert({ exam_id: settings.examId, duration_minutes: settings.durationMinutes, items })
    .select("id")
    .single();
  if (insertError || !row) {
    throw new Error(`test_papers insert failed: ${insertError?.message ?? "no row"}`);
  }
  const byId = new Map(bank.map((q) => [q.id, q]));

  return {
    status: "ready",
    paper: {
      paperId: row.id as string,
      examSlug: settings.examSlug,
      durationMinutes: settings.durationMinutes,
      totalMarks: blueprintMarks(blueprint),
      groups: blueprint.map(({ title, instructions }) => ({ title, instructions })),
      questions: items.map((item) => {
        const q = byId.get(item.questionId)!;
        return {
          id: q.id,
          groupIndex: item.groupIndex,
          section: item.section,
          type: q.question_type,
          marks: item.marks,
          prompt: q.question,
          options: choiceOptions(q),
        };
      }),
    },
  };
}

export interface SubmittedAnswer {
  questionId: string;
  selectedIndex?: number | null;
  text?: string | null;
}

export type GradeOutcome =
  | { status: "graded"; result: TestResult }
  | { status: "invalid"; reason: string };

/**
 * Marks a stored paper. Choice and fill-in-the-blank questions are marked against the
 * answer key; short and long answers are not marked online (the model answer is shown).
 * A paper is graded once: submitting it again returns the first result.
 */
export async function gradePaper(
  settings: TestModuleSettings,
  paperId: string,
  answers: SubmittedAnswer[],
): Promise<GradeOutcome> {
  const { data: paper, error } = await supabaseAdmin
    .from("test_papers")
    .select("id, exam_id, items, submitted_at, result")
    .eq("id", paperId)
    .maybeSingle();
  if (error) throw new Error(`test_papers fetch failed: ${error.message}`);
  if (!paper || paper.exam_id !== settings.examId) {
    return { status: "invalid", reason: "unknown paper" };
  }
  if (paper.submitted_at && paper.result) {
    return { status: "graded", result: paper.result as TestResult };
  }

  const items = paper.items as PaperItem[];
  const onPaper = new Set(items.map((i) => i.questionId));
  const ids = answers.map((a) => a.questionId);
  if (ids.some((id) => !onPaper.has(id)) || new Set(ids).size !== ids.length) {
    return { status: "invalid", reason: "answers do not match the paper" };
  }
  const answerById = new Map(answers.map((a) => [a.questionId, a]));

  const { data: rows, error: qError } = await supabaseAdmin
    .from("study_questions")
    .select(BANK_QUESTION_SELECT)
    .in("id", [...onPaper]);
  if (qError) throw new Error(`study_questions fetch failed: ${qError.message}`);
  const byId = new Map(((rows ?? []) as BankQuestionRow[]).map((q) => [q.id, q]));

  const sections = new Map<string, SectionScore>();
  let unmarkedMarks = 0;
  let answered = 0;

  const review: QuestionReview[] = [];
  for (const item of items) {
    const q = byId.get(item.questionId);
    // A question deleted after the paper was drawn: leave it out of the marks
    if (!q) continue;

    const given = answerById.get(q.id);
    const section = item.section;
    const options = choiceOptions(q);
    const isChoice = CHOICE_TYPES.includes(q.question_type);
    const selectedIndex =
      isChoice && typeof given?.selectedIndex === "number" && given.selectedIndex < options.length
        ? given.selectedIndex
        : null;
    const response = !isChoice && given?.text?.trim() ? given.text.trim() : null;
    if (selectedIndex !== null || response !== null) answered += 1;

    let isCorrect: boolean | null = null;
    let answerIndex: number | null = null;
    if (isChoice) {
      answerIndex = correctOptionIndex(q);
      isCorrect = answerIndex !== null && selectedIndex === answerIndex;
    } else if (q.question_type === "fill_blank") {
      isCorrect = response !== null && isBlankCorrect(q.answer, response);
    }

    const autoMarked = AUTO_MARKED_TYPES.includes(q.question_type);
    const awarded = autoMarked ? (isCorrect ? item.marks : 0) : null;
    if (autoMarked) {
      const score = sections.get(section) ?? { section, score: 0, maxScore: 0 };
      score.maxScore = round2(score.maxScore + item.marks);
      score.score = round2(score.score + (awarded ?? 0));
      sections.set(section, score);
    } else {
      unmarkedMarks += item.marks;
    }

    review.push({
      id: q.id,
      section,
      type: q.question_type,
      prompt: q.question,
      marks: item.marks,
      awarded,
      isCorrect,
      options,
      selectedIndex,
      answerIndex,
      response,
      // Fill-in-the-blank alternatives are stored as "colour|color"
      modelAnswer: isChoice
        ? null
        : q.question_type === "fill_blank"
          ? (q.answer ?? "").split("|").map((a) => a.trim()).filter(Boolean).join(" / ") || null
          : q.answer,
      explanation: q.explanation,
    });
  }

  const sectionScores = Array.from(sections.values());
  const score = round2(sectionScores.reduce((sum, s) => sum + s.score, 0));
  const maxScore = round2(sectionScores.reduce((sum, s) => sum + s.maxScore, 0));
  const result: TestResult = {
    score,
    maxScore,
    percentage: maxScore === 0 ? 0 : Math.round((score / maxScore) * 100),
    unmarkedMarks: round2(unmarkedMarks),
    answered,
    total: review.length,
    sections: sectionScores,
    review,
  };

  // Only the first submission is stored; a concurrent duplicate gets the stored result
  const { data: saved, error: saveError } = await supabaseAdmin
    .from("test_papers")
    .update({ submitted_at: new Date().toISOString(), answers, result })
    .eq("id", paperId)
    .is("submitted_at", null)
    .select("id");
  if (saveError) throw new Error(`test_papers update failed: ${saveError.message}`);
  if (!saved || saved.length === 0) {
    const { data: first } = await supabaseAdmin
      .from("test_papers")
      .select("result")
      .eq("id", paperId)
      .maybeSingle();
    if (first?.result) return { status: "graded", result: first.result as TestResult };
  }

  return { status: "graded", result };
}
