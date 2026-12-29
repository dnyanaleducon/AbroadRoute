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

/** One numbered question on the paper (e.g. "Q1. Answer the following") with its sub-questions. */
export interface PaperBlueprintGroup {
  /** Client-generated id, stable while editing. */
  id: string;
  title: string;
  instructions: string | null;
  /** test_prep_sections.id to draw from, or null for any section of the exam. */
  sectionId: string | null;
  questionType: QuestionType;
  /**
   * Only questions whose study_questions.topic is this (case and spacing ignored), e.g.
   * "Task 1" for IELTS Writing Task 1. Null or missing = any topic.
   */
  topic?: string | null;
  items: PaperBlueprintItem[];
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
  /** Approved questions available for this exam, used to check the blueprint can be filled. */
  questionPool: QuestionPoolCount[];
  enabled: boolean;
  durationMinutes: number;
  questionsPerPaper: number;
  showAnswerReview: boolean;
  instructions: string | null;
  updatedAt: string | null;
}

/** Question types answered by choosing an option, marked automatically. */
export const CHOICE_TYPES: QuestionType[] = ["mcq", "true_false"];
/** Question types the server can mark: choice questions and fill in the blank. */
export const AUTO_MARKED_TYPES: QuestionType[] = ["mcq", "true_false", "fill_blank"];

export interface PaperGroup {
  title: string;
  instructions: string | null;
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
