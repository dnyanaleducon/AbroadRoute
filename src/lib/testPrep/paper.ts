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
import { expandPassage, stripGapLabel, type StoredPassage } from "./passages";
import {
  passageFits,
  passageGroupsInPickOrder,
  scopeDuration,
  scopeGroups,
  slotAccepts,
  slotsInPickOrder,
  type PaperSlot,
} from "./scopes";
import {
  AUTO_MARKED_TYPES,
  CHOICE_TYPES,
  FULL_TEST,
  isPassageGroup,
  type GeneratedPaper,
  type PaperGroup,
  type PaperPassage,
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
 * Fills the paper format of a test (the full test, or one section's part of the format)
 * with random approved questions from study_questions and stores the paper in test_papers.
 * Every stand-alone sub-question needs a question of the right section, type, topic and
 * difficulty, used once per paper; every passage slot needs a different passage of the
 * right section and difficulty, which brings all of its approved questions. If the format
 * is empty or the bank cannot fill it, the test is "coming soon".
 */
export async function buildPaper(
  settings: TestModuleSettings,
  scope: string = FULL_TEST,
): Promise<BuildPaperResult> {
  const blueprint = scopeGroups(settings, scope);
  if (blueprint.length === 0) {
    return { status: "coming_soon", reason: `no paper format for ${scope}` };
  }
  const durationMinutes = scopeDuration(settings, scope);
  const needsPassages = blueprint.some(isPassageGroup);

  const [{ data, error }, passagesResult] = await Promise.all([
    supabaseAdmin
      .from("study_questions")
      .select(BANK_QUESTION_SELECT)
      .eq("exam_id", settings.examId)
      .eq("status", "approved")
      .limit(10000),
    needsPassages
      ? supabaseAdmin
          .from("study_passages")
          .select("id, section_id, difficulty, title, subtitle, paragraphs, question_groups")
          .eq("exam_id", settings.examId)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (error) throw new Error(`study_questions fetch failed: ${error.message}`);
  if (passagesResult.error) throw new Error(`study_passages fetch failed: ${passagesResult.error.message}`);

  const bank = ((data ?? []) as BankQuestionRow[]).filter(isUsableOnline);
  if (bank.length === 0) {
    return { status: "coming_soon", reason: "no approved questions" };
  }

  // Passage slots: a different passage each, among those with approved questions
  const questionsOf = new Map<string, BankQuestionRow[]>();
  for (const q of bank) {
    if (q.passage_id) questionsOf.set(q.passage_id, [...(questionsOf.get(q.passage_id) ?? []), q]);
  }
  const passages = shuffle(
    ((passagesResult.data ?? []) as StoredPassage[]).filter((p) => questionsOf.has(p.id)),
  );
  const pickedPassage = new Map<number, StoredPassage>();
  for (const { group, groupIndex } of passageGroupsInPickOrder(blueprint)) {
    const passage = passages.find(
      (p) =>
        ![...pickedPassage.values()].includes(p) &&
        passageFits(group, { sectionId: p.section_id, difficulty: p.difficulty }),
    );
    if (!passage) {
      return {
        status: "coming_soon",
        reason: `not enough approved passages for "${group.title}" (${group.items[0]?.difficulty ?? "any"})`,
      };
    }
    pickedPassage.set(groupIndex, passage);
  }

  // Stand-alone slots: never a passage's question, which only makes sense with its passage
  const standalone = shuffle(bank.filter((q) => !q.passage_id));
  const used = new Set<string>();
  const picked = new Map<PaperSlot, BankQuestionRow>();
  for (const slot of slotsInPickOrder(blueprint)) {
    const question = standalone.find((q) => !used.has(q.id) && slotAccepts(slot, q));
    if (!question) {
      return {
        status: "coming_soon",
        reason: `not enough approved ${slot.group.questionType} questions${
          slot.group.topic ? ` with topic "${slot.group.topic}"` : ""
        } for "${slot.group.title}" (${slot.item.difficulty})`,
      };
    }
    used.add(question.id);
    picked.set(slot, question);
  }
  const slotsByGroup = new Map<number, PaperSlot[]>();
  for (const slot of [...picked.keys()].sort((a, b) => a.order - b.order)) {
    slotsByGroup.set(slot.groupIndex, [...(slotsByGroup.get(slot.groupIndex) ?? []), slot]);
  }

  // Lay the paper out in format order, numbering questions 1..n across it
  const groups: PaperGroup[] = [];
  const paperPassages: PaperPassage[] = [];
  const items: PaperItem[] = [];
  const byId = new Map(bank.map((q) => [q.id, q]));
  blueprint.forEach((group, groupIndex) => {
    const passage = pickedPassage.get(groupIndex);
    if (passage) {
      const expanded = expandPassage(
        passage,
        questionsOf.get(passage.id) ?? [],
        paperPassages.length,
        paperPassages.length + 1,
        items.length + 1,
      );
      const marks = group.items[0]?.marks ?? 1;
      for (const { id, groupOffset } of expanded.questions) {
        items.push({
          questionId: id,
          marks,
          groupIndex: groups.length + groupOffset,
          section: sectionName(settings, passage.section_id, group.sectionId),
        });
      }
      groups.push(...expanded.groups);
      paperPassages.push({
        number: paperPassages.length + 1,
        title: passage.title,
        subtitle: passage.subtitle,
        paragraphs: passage.paragraphs,
      });
      return;
    }
    const slots = slotsByGroup.get(groupIndex) ?? [];
    if (slots.length === 0) return;
    for (const slot of slots) {
      const q = picked.get(slot)!;
      items.push({
        questionId: q.id,
        marks: slot.item.marks,
        groupIndex: groups.length,
        section: sectionName(settings, q.section_id, group.sectionId),
      });
    }
    groups.push({ title: group.title, instructions: group.instructions, passageIndex: null, display: null });
  });

  const { data: row, error: insertError } = await supabaseAdmin
    .from("test_papers")
    .insert({ exam_id: settings.examId, duration_minutes: durationMinutes, items })
    .select("id")
    .single();
  if (insertError || !row) {
    throw new Error(`test_papers insert failed: ${insertError?.message ?? "no row"}`);
  }

  return {
    status: "ready",
    paper: {
      paperId: row.id as string,
      examSlug: settings.examSlug,
      durationMinutes,
      totalMarks: round2(items.reduce((sum, i) => sum + i.marks, 0)),
      groups,
      passages: paperPassages,
      questions: items.map((item) => {
        const q = byId.get(item.questionId)!;
        return {
          id: q.id,
          groupIndex: item.groupIndex,
          section: item.section,
          type: q.question_type,
          marks: item.marks,
          // "Q19 — Market Row feature": the paper shows its own question numbers
          prompt: q.passage_id ? stripGapLabel(q.question) : q.question,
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
      prompt: q.passage_id ? stripGapLabel(q.question) : q.question,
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
