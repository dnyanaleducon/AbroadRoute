import "server-only";
import { supabaseAdmin } from "@/lib/supabase/server";
import { BANK_QUESTION_SELECT, isUsableOnline, type BankQuestionRow } from "./answerKey";
import type { PaperBlueprintGroup, QuestionPoolCount, TestModuleSettings } from "./types";

interface SettingsRow {
  exam_slug: string;
  enabled: boolean;
  duration_minutes: number;
  questions_per_paper: number;
  show_answer_review: boolean;
  instructions: string | null;
  paper_blueprint?: PaperBlueprintGroup[] | null;
  updated_at: string | null;
}

interface ExamRow {
  id: string;
  slug: string;
  name: string;
  test_prep_sections: { id: string; name: string; display_order: number | null }[] | null;
}

const EXAM_SELECT = "id, slug, name, test_prep_sections(id, name, display_order)";

/**
 * Starting values for an exam the admin has not saved settings for. Without a paper
 * format the online test shows "coming soon", so these only prefill the admin form.
 */
const NEW_EXAM_DURATION_MINUTES = 30;
const NEW_EXAM_QUESTIONS = 10;

function defaultsFor(exam: ExamRow): TestModuleSettings {
  return {
    examSlug: exam.slug,
    examName: exam.name,
    examId: exam.id,
    sections: (exam.test_prep_sections ?? [])
      .slice()
      .sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0))
      .map(({ id, name }) => ({ id, name })),
    blueprint: [],
    questionPool: [],
    enabled: true,
    durationMinutes: NEW_EXAM_DURATION_MINUTES,
    questionsPerPaper: NEW_EXAM_QUESTIONS,
    showAnswerReview: true,
    instructions: null,
    updatedAt: null,
  };
}

function merge(defaults: TestModuleSettings, row?: SettingsRow): TestModuleSettings {
  if (!row) return defaults;
  return {
    ...defaults,
    enabled: row.enabled,
    durationMinutes: row.duration_minutes,
    questionsPerPaper: row.questions_per_paper,
    showAnswerReview: row.show_answer_review,
    instructions: row.instructions,
    blueprint: Array.isArray(row.paper_blueprint) ? row.paper_blueprint : [],
    updatedAt: row.updated_at,
  };
}

/** Sub-questions in a paper format. */
export function blueprintQuestionCount(blueprint: PaperBlueprintGroup[]): number {
  return blueprint.reduce((sum, g) => sum + g.items.length, 0);
}

/** Total marks of a paper format. */
export function blueprintMarks(blueprint: PaperBlueprintGroup[]): number {
  const total = blueprint.reduce((sum, g) => sum + g.items.reduce((m, i) => m + i.marks, 0), 0);
  return Math.round(total * 100) / 100;
}

/**
 * Approved questions an online paper can use, grouped by exam, then by section / type /
 * difficulty. A choice or fill-in-the-blank question without a usable answer key is left
 * out, so the admin's availability check matches what a paper can actually draw.
 */
async function getQuestionPools(examIds: string[]): Promise<Map<string, QuestionPoolCount[]>> {
  const pools = new Map<string, QuestionPoolCount[]>();
  if (examIds.length === 0) return pools;

  const { data, error } = await supabaseAdmin
    .from("study_questions")
    .select(`exam_id, ${BANK_QUESTION_SELECT}`)
    .eq("status", "approved")
    .in("exam_id", examIds);
  if (error) {
    console.warn("study_questions pool fetch error:", error.message);
    return pools;
  }

  const counts = new Map<string, QuestionPoolCount & { examId: string }>();
  for (const row of (data ?? []) as (BankQuestionRow & { exam_id: string })[]) {
    if (!isUsableOnline(row)) continue;
    const topic = row.topic?.trim() || null;
    const key = [row.exam_id, row.section_id, topic?.toLowerCase(), row.question_type, row.difficulty].join("|");
    const entry = counts.get(key) ?? {
      examId: row.exam_id,
      sectionId: row.section_id,
      topic,
      questionType: row.question_type,
      difficulty: row.difficulty,
      count: 0,
    };
    entry.count += 1;
    counts.set(key, entry);
  }
  for (const { examId, ...pool } of counts.values()) {
    pools.set(examId, [...(pools.get(examId) ?? []), pool]);
  }
  return pools;
}

/** Settings for one exam, or null if the exam is not in test_prep_exams. */
export async function getTestSettings(examSlug: string): Promise<TestModuleSettings | null> {
  const [{ data: exam }, { data, error }] = await Promise.all([
    supabaseAdmin.from("test_prep_exams").select(EXAM_SELECT).eq("slug", examSlug).maybeSingle(),
    supabaseAdmin.from("test_module_settings").select("*").eq("exam_slug", examSlug).maybeSingle(),
  ]);
  if (!exam) return null;
  if (error) console.warn("test_module_settings fetch error:", error.message);

  const settings = merge(defaultsFor(exam as ExamRow), (data as SettingsRow | null) ?? undefined);
  settings.questionPool = (await getQuestionPools([settings.examId])).get(settings.examId) ?? [];
  return settings;
}

/** Settings for every exam in test_prep_exams. */
export async function getAllTestSettings(): Promise<TestModuleSettings[]> {
  const [{ data, error }, { data: exams, error: examsError }] = await Promise.all([
    supabaseAdmin.from("test_module_settings").select("*"),
    supabaseAdmin.from("test_prep_exams").select(EXAM_SELECT).order("display_order"),
  ]);
  if (error) console.warn("test_module_settings fetch error:", error.message);
  if (examsError) console.warn("test_prep_exams fetch error:", examsError.message);

  const rows = new Map(((data as SettingsRow[] | null) ?? []).map((r) => [r.exam_slug, r]));
  const settings = ((exams as ExamRow[] | null) ?? []).map((e) => merge(defaultsFor(e), rows.get(e.slug)));

  const pools = await getQuestionPools(settings.map((s) => s.examId));
  return settings.map((s) => ({ ...s, questionPool: pools.get(s.examId) ?? [] }));
}

export async function saveTestSettings(
  settings: Pick<
    TestModuleSettings,
    | "examSlug"
    | "enabled"
    | "durationMinutes"
    | "questionsPerPaper"
    | "showAnswerReview"
    | "instructions"
    | "blueprint"
  >,
): Promise<{ error: string | null }> {
  const { error } = await supabaseAdmin.from("test_module_settings").upsert(
    {
      exam_slug: settings.examSlug,
      enabled: settings.enabled,
      duration_minutes: settings.durationMinutes,
      questions_per_paper: settings.questionsPerPaper,
      show_answer_review: settings.showAnswerReview,
      instructions: settings.instructions,
      paper_blueprint: settings.blueprint,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "exam_slug" },
  );
  return { error: error?.message ?? null };
}
