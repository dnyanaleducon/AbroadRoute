// Pure answer-key helpers for the online test (no server-only import, so tests can load them).
// The answer keys themselves are only ever read on the server (paper.ts).
import type { QuestionType } from "@/lib/studyMaterials/questionTypes";

/** The study_questions columns the online test needs. */
export interface BankQuestionRow {
  id: string;
  section_id: string | null;
  topic: string | null;
  question_type: QuestionType;
  difficulty: "easy" | "medium" | "hard" | null;
  question: string;
  options: string[] | null;
  answer: string | null;
  explanation: string | null;
  /** study_passages.id for a reading-passage question; null for a stand-alone question. */
  passage_id: string | null;
  passage_group: string | null;
  passage_order: number | null;
}

export const BANK_QUESTION_SELECT =
  "id, section_id, topic, question_type, difficulty, question, options, answer, explanation, passage_id, passage_group, passage_order";

const TRUE_FALSE_OPTIONS = ["True", "False"];

/**
 * Lower-case, single spaces, straight apostrophes, no surrounding quotes or trailing full stop:
 * for comparing answers.
 */
export function normalise(text: string): string {
  return text
    .normalize("NFKC")
    .replace(/(\p{L})[’‘](\p{L})/gu, "$1'$2")
    .trim()
    .replace(/^["'“‘]+|["'”’]+$/g, "")
    .replace(/[.。]+$/, "")
    .replace(/\s+/g, " ")
    .toLowerCase();
}

/** Options shown for a choice question: its own, or True / False when a true/false question has none. */
export function choiceOptions(q: Pick<BankQuestionRow, "question_type" | "options">): string[] {
  const options = (q.options ?? []).map((o) => String(o).trim()).filter(Boolean);
  if (q.question_type === "true_false" && options.length !== 2) return TRUE_FALSE_OPTIONS;
  return q.question_type === "mcq" || q.question_type === "true_false" ? options : [];
}

/**
 * Index of the correct option, or null if the stored answer does not name one.
 * Accepts the option's text, a letter ("B", "(b)", "Option B") or, for true/false, T / F.
 */
export function correctOptionIndex(q: Pick<BankQuestionRow, "question_type" | "options" | "answer">): number | null {
  const options = choiceOptions(q);
  if (!q.answer || options.length < 2) return null;
  const answer = normalise(q.answer);

  const byText = options.findIndex((o) => normalise(o) === answer);
  if (byText >= 0) return byText;

  if (q.question_type === "true_false") {
    if (answer === "t") return options.findIndex((o) => normalise(o) === "true");
    if (answer === "f") return options.findIndex((o) => normalise(o) === "false");
  }

  // "b", "(b)", "option b", "b) text", "b. text": not "a cat", whose "a" is a word
  const letter = answer.match(/^(?:option\s*)?\(?([a-j])\)?(?:[.:)]\s*.*)?$/);
  if (letter) {
    const index = letter[1].charCodeAt(0) - 97;
    if (index < options.length) return index;
  }
  return null;
}

/** Accepted answers for fill in the blank: the stored answer, or its alternatives separated by "|". */
function acceptedBlanks(answer: string | null): string[] {
  return (answer ?? "").split("|").map(normalise).filter(Boolean);
}

export function isBlankCorrect(answer: string | null, response: string): boolean {
  const given = normalise(response);
  return given.length > 0 && acceptedBlanks(answer).includes(given);
}

/**
 * Whether a question can be put on an online paper: it has a prompt, and a choice or
 * fill-in-the-blank question has an answer key the server can mark against. Written
 * answers (short / long) need no key; the model answer is shown when there is one.
 */
export function isUsableOnline(q: BankQuestionRow): boolean {
  if (!q.question?.trim()) return false;
  switch (q.question_type) {
    case "mcq":
    case "true_false":
      return correctOptionIndex(q) !== null;
    case "fill_blank":
      return acceptedBlanks(q.answer).length > 0;
    default:
      return true;
  }
}
