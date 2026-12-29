/**
 * Client-safe types for the online mock test flow.
 * Answer keys stay on the server: papers are drawn from study_questions and graded
 * against the stored paper (test_papers), never against data the browser sends.
 */

import type { Difficulty, QuestionType } from "@/lib/studyMaterials/questionTypes";

/** Difficulty wanted for one sub-question; "any" accepts any approved question. */
export type BlueprintDifficulty = Difficulty | "any";

export interface PaperBlueprintItem {
  marks: number;
  difficulty: BlueprintDifficulty;
}

/**
 * What a format group draws: individual questions from the Q&A bank, or one whole reading
 * passage with all of its questions (in order, under the passage's own instructions).
 */
export type BlueprintKind = "questions" | "passage";

/**
 * One numbered question on the paper (e.g. "Q1. Answer the following") with its sub-questions,
 * or (kind "passage") one reading passage.
 */
export interface PaperBlueprintGroup {
  /** Client-generated id, stable while editing. */
  id: string;
  /** Missing = "questions" (formats saved before passages existed). */
  kind?: BlueprintKind;
  title: string;
  instructions: string | null;
  /** test_prep_sections.id to draw from, or null for any section of the exam. */
  sectionId: string | null;
  /** Ignored for a passage: its questions keep their own types. */
  questionType: QuestionType;
  /**
   * Only questions whose study_questions.topic is this (case and spacing ignored), e.g.
   * "Task 1" for IELTS Writing Task 1. Null or missing = any topic.
   */
  topic?: string | null;
  /**
   * Sub-questions. A passage has exactly one item: its difficulty picks the passage and
   * its marks are given to each of the passage's questions.
   */
  items: PaperBlueprintItem[];
}

export const isPassageGroup = (g: Pick<PaperBlueprintGroup, "kind">) => g.kind === "passage";

/** One approved passage a paper can use: it has at least one approved, markable question. */
export interface PassagePoolEntry {
  passageId: string;
  sectionId: string | null;
  difficulty: Difficulty | null;
  questionCount: number;
}

/** Same topic, ignoring case and spacing: how a format group's topic matches a question's. */
export function sameTopic(a: string | null | undefined, b: string | null | undefined): boolean {
  const norm = (t: string | null | undefined) => (t ?? "").trim().replace(/\s+/g, " ").toLowerCase();
  return norm(a) === norm(b);
}

/** Number of approved, usable Q&A-bank questions for one section / type / topic / difficulty combination. */
export interface QuestionPoolCount {
  sectionId: string | null;
  topic: string | null;
  questionType: QuestionType;
  difficulty: Difficulty | null;
  count: number;
}

export interface TestModuleSettings {
  examSlug: string;
  /** Display name from test_prep_exams. */
  examName: string;
  /** test_prep_exams.id */
  examId: string;
  sections: { id: string; name: string }[];
  /** Paper format; empty means the online test is not ready ("coming soon"). */
  blueprint: PaperBlueprintGroup[];
  /** Approved stand-alone questions (not part of a passage), used to check the blueprint can be filled. */
  questionPool: QuestionPoolCount[];
  /** Reading passages available for passage slots. */
  passagePool: PassagePoolEntry[];
  enabled: boolean;
  /** Time limit of the full test. */
  durationMinutes: number;
  /** Time limit of each section test, by test_prep_sections.id; a missing entry uses durationMinutes. */
  sectionDurations: Record<string, number>;
  questionsPerPaper: number;
  showAnswerReview: boolean;
  instructions: string | null;
  updatedAt: string | null;
}

/** Question types answered by choosing an option, marked automatically. */
export const CHOICE_TYPES: QuestionType[] = ["mcq", "true_false"];
/** Question types the server can mark: choice questions and fill in the blank. */
export const AUTO_MARKED_TYPES: QuestionType[] = ["mcq", "true_false", "fill_blank"];

/**
 * What a passage question group shows besides its questions: the notes, summary, table, flow
 * chart or diagram the questions complete. "Q19: _____" style gaps are already renumbered to
 * the paper's question numbers.
 */
export interface PaperGroupDisplay {
  /** Source question type, e.g. "table_completion" or "matching_headings". */
  type: string;
  /** Most words allowed in a typed answer. */
  wordLimit: number | null;
  /** Notes heading or summary text. */
  context: string | null;
  table: { columns: string[]; rows: string[][] } | null;
  flow: string[] | null;
  /** Diagram image; `labelNote` explains printed labels whose number differs on this paper. */
  visual: { src: string; alt: string; labelNote: string | null } | null;
}

export interface PaperGroup {
  title: string;
  instructions: string | null;
  /** Index into GeneratedPaper.passages for a passage's question group; null otherwise. */
  passageIndex: number | null;
  display: PaperGroupDisplay | null;
}

/** A reading passage on the paper. */
export interface PaperPassage {
  /** Passage number on this paper: Passage 1, 2, 3. */
  number: number;
  title: string;
  subtitle: string | null;
  paragraphs: { label: string | null; text: string }[];
}

export interface PaperQuestion {
  /** study_questions.id */
  id: string;
  /** Index into GeneratedPaper.groups. */
  groupIndex: number;
  section: string;
  type: QuestionType;
  marks: number;
  prompt: string;
  /** Answer options for choice questions; empty otherwise. */
  options: string[];
}

export interface GeneratedPaper {
  /** test_papers.id, sent back when the student submits. */
  paperId: string;
  examSlug: string;
  durationMinutes: number;
  totalMarks: number;
  groups: PaperGroup[];
  questions: PaperQuestion[];
  /** Reading passages; empty when the paper has none. */
  passages: PaperPassage[];
}

/** What a student takes: the full test, or one section (its test_prep_sections.id). */
export const FULL_TEST = "full";

/** One test a student can choose on the online test page. */
export interface TestScope {
  /** FULL_TEST or a test_prep_sections.id. */
  key: string;
  /** "Full test" or the section name. */
  name: string;
  /** Questions on the paper; for passages, the fewest a matching passage has. */
  questionCount: number;
  /** True when passages of different lengths can make the paper longer than questionCount. */
  questionCountVaries: boolean;
  passageCount: number;
  totalMarks: number;
  durationMinutes: number;
  /** False when the format has no questions for it or the bank cannot fill them yet. */
  available: boolean;
}

/** Response of POST /api/test-prep/paper. */
export type PaperResponse = GeneratedPaper | { comingSoon: true; message: string };

/** One answer: an option index for choice questions, text for the others. */
export type PaperAnswer = number | string;

export interface QuestionReview {
  id: string;
  section: string;
  type: QuestionType;
  prompt: string;
  marks: number;
  /** Marks earned; null when the answer is written and not marked online. */
  awarded: number | null;
  /** null when not marked online. */
  isCorrect: boolean | null;
  options: string[];
  selectedIndex: number | null;
  /** Correct option, for choice questions. */
  answerIndex: number | null;
  /** The student's text, for fill-in-the-blank and written answers. */
  response: string | null;
  /** Expected / model answer for non-choice questions. */
  modelAnswer: string | null;
  explanation: string | null;
}

export interface SectionScore {
  section: string;
  score: number;
  maxScore: number;
}

export interface TestResult {
  /** Marks earned on the auto-marked questions. */
  score: number;
  /** Marks available on the auto-marked questions. */
  maxScore: number;
  /** score / maxScore, 0–100. */
  percentage: number;
  /** Marks on written answers, which are not marked online. */
  unmarkedMarks: number;
  answered: number;
  total: number;
  /** Auto-marked marks per section. */
  sections: SectionScore[];
  /** Omitted when the admin has turned off the answer review for this exam. */
  review?: QuestionReview[];
}
