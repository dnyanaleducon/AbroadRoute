import "server-only";
import { supabaseAdmin } from "@/lib/supabase/server";
import { BANK_QUESTION_SELECT, isUsableOnline, type BankQuestionRow } from "./answerKey";
import type { Difficulty } from "@/lib/studyMaterials/questionTypes";
import type {
  PaperBlueprintGroup,
  PassagePoolEntry,
  QuestionPoolCount,
  TestModuleSettings,
} from "./types";

interface SettingsRow {
  exam_slug: string;
  enabled: boolean;
  duration_minutes: number;
  questions_per_paper: number;
  show_answer_review: boolean;
  instructions: string | null;
  paper_blueprint?: PaperBlueprintGroup[] | null;
  /** Missing until migration 0045 is applied. */
  section_durations?: Record<string, number> | null;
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
    passagePool: [],
    enabled: true,
    durationMinutes: NEW_EXAM_DURATION_MINUTES,
    sectionDurations: {},
    questionsPerPaper: NEW_EXAM_QUESTIONS,
    showAnswerReview: true,
    instructions: null,
    updatedAt: null,
  };
}

/** Stored section time limits, keeping only whole positive minutes for the exam's own sections. */
function sectionDurationsFrom(
  stored: Record<string, number> | null | undefined,
  sections: { id: string }[],
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const { id } of sections) {
    const minutes = stored?.[id];
    if (typeof minutes === "number" && Number.isInteger(minutes) && minutes > 0) out[id] = minutes;
  }
  return out;
}

function merge(defaults: TestModuleSettings, row?: SettingsRow): TestModuleSettings {
  if (!row) return defaults;
  return {
    ...defaults,
    enabled: row.enabled,
    durationMinutes: row.duration_minutes,
    sectionDurations: sectionDurationsFrom(row.section_durations, defaults.sections),
    questionsPerPaper: row.questions_per_paper,
    showAnswerReview: row.show_answer_review,
    instructions: row.instructions,
    blueprint: Array.isArray(row.paper_blueprint) ? row.paper_blueprint : [],
    updatedAt: row.updated_at,
  };
}

interface ExamPools {
  questions: QuestionPoolCount[];
  passages: PassagePoolEntry[];
}

/**
 * What an online paper can use, by exam: approved stand-alone questions grouped by section /
 * topic / type / difficulty, and passages with at least one approved question. A choice or
 * fill-in-the-blank question without a usable answer key is left out, so the admin's
 * availability check matches what a paper can actually draw.
 */
async function getPools(examIds: string[]): Promise<Map<string, ExamPools>> {
  const pools = new Map<string, ExamPools>();
  if (examIds.length === 0) return pools;
  const poolFor = (examId: string) => {
    const pool = pools.get(examId) ?? { questions: [], passages: [] };
    pools.set(examId, pool);
    return pool;
  };

  const [{ data, error }, { data: passages, error: passagesError }] = await Promise.all([
    supabaseAdmin
      .from("study_questions")
      .select(`exam_id, ${BANK_QUESTION_SELECT}`)
      .eq("status", "approved")
      .in("exam_id", examIds)
      .limit(10000),
    supabaseAdmin.from("study_passages").select("id, exam_id, section_id, difficulty").in("exam_id", examIds),
  ]);
  if (error) {
    console.warn("study_questions pool fetch error:", error.message);
    return pools;
  }
  if (passagesError) console.warn("study_passages pool fetch error:", passagesError.message);

  const rows = ((data ?? []) as (BankQuestionRow & { exam_id: string })[]).filter(isUsableOnline);

  const perPassage = new Map<string, number>();
  for (const row of rows) {
    if (row.passage_id) perPassage.set(row.passage_id, (perPassage.get(row.passage_id) ?? 0) + 1);
  }
  for (const p of (passages ?? []) as PassageRow[]) {
    const questionCount = perPassage.get(p.id) ?? 0;
    if (questionCount === 0) continue;
    poolFor(p.exam_id).passages.push({
      passageId: p.id,
      sectionId: p.section_id,
      difficulty: p.difficulty,
      questionCount,
    });
  }

  const counts = new Map<string, QuestionPoolCount & { examId: string }>();
  // A passage's questions are only drawn with their passage
  for (const row of rows.filter((r) => !r.passage_id)) {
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
    poolFor(examId).questions.push(pool);
  }
  return pools;
}

interface PassageRow {
  id: string;
  exam_id: string;
  section_id: string | null;
  difficulty: Difficulty | null;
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
  const pools = (await getPools([settings.examId])).get(settings.examId);
  return { ...settings, questionPool: pools?.questions ?? [], passagePool: pools?.passages ?? [] };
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

  const pools = await getPools(settings.map((s) => s.examId));
  return settings.map((s) => ({
    ...s,
    questionPool: pools.get(s.examId)?.questions ?? [],
    passagePool: pools.get(s.examId)?.passages ?? [],
  }));
}

export async function saveTestSettings(
  settings: Pick<
    TestModuleSettings,
    | "examSlug"
    | "enabled"
    | "durationMinutes"
    | "sectionDurations"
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
      section_durations: settings.sectionDurations,
      questions_per_paper: settings.questionsPerPaper,
      show_answer_review: settings.showAnswerReview,
      instructions: settings.instructions,
      paper_blueprint: settings.blueprint,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "exam_slug" },
  );
  if (error?.message.includes("section_durations")) {
    return { error: "Section time limits need database migration 0045_test_section_durations.sql." };
  }
  return { error: error?.message ?? null };
}
