// Turning a stored reading passage into paper groups. Pure (no server-only import), so
// `npm test` can load it; the passage text and keys are only read on the server (paper.ts).
import type { PaperGroup, PaperGroupDisplay } from "./types.ts";

/** One question group of a passage, as stored in study_passages.question_groups. */
export interface StoredPassageGroup {
  /** study_questions.passage_group of the group's questions. */
  key: string;
  type: string;
  /** May start "Questions 1–7." and name "Passage 1": both are renumbered for the paper. */
  instructions: string | null;
  wordLimit?: number | null;
  context?: string | null;
  table?: { columns: string[]; rows: string[][] } | null;
  flow?: string[] | null;
  visual?: { src: string; alt: string } | null;
}

/** A study_passages row as the paper builder reads it. */
export interface StoredPassage {
  id: string;
  section_id: string | null;
  difficulty: "easy" | "medium" | "hard" | null;
  title: string;
  subtitle: string | null;
  paragraphs: { label: string | null; text: string }[];
  question_groups: StoredPassageGroup[];
}

/** A passage question as the paper builder needs it. */
export interface PassageQuestionRef {
  id: string;
  passage_group: string | null;
  /** Source question number, used to order the questions and to renumber "Q19" gaps. */
  passage_order: number | null;
}

/** "Questions 14–19" or "Question 7". */
export function questionRange(first: number, last: number): string {
  return first === last ? `Question ${first}` : `Questions ${first}–${last}`;
}

/** Instructions without their own "Questions 1–7." lead-in, naming this paper's passage number. */
export function paperInstructions(instructions: string | null, passageNumber: number): string | null {
  if (!instructions?.trim()) return null;
  return instructions
    .trim()
    .replace(/^Questions?\s+\d+(?:\s*[–-]\s*\d+)?\s*[.:]\s*/i, "")
    .replace(/\bPassage\s+\d+\b/g, `Passage ${passageNumber}`);
}

/** Replaces "Q19" gap labels with the paper's number for that question; unknown labels stay. */
export function renumberGaps(text: string, numbers: Map<number, number>): string {
  return text.replace(/\bQ(\d+)\b/g, (label, n: string) => {
    const paperNumber = numbers.get(Number(n));
    return paperNumber === undefined ? label : `Q${paperNumber}`;
  });
}

/** "Q19 — Market Row feature" → "Market Row feature": the paper shows its own number. */
export function stripGapLabel(prompt: string): string {
  return prompt.replace(/^Q\d+\s*[—–-]\s*/, "").trim() || prompt;
}

function display(group: StoredPassageGroup, numbers: Map<number, number>): PaperGroupDisplay | null {
  const renumber = (t: string) => renumberGaps(t, numbers);
  const table = group.table
    ? { columns: group.table.columns, rows: group.table.rows.map((row) => row.map(renumber)) }
    : null;
  // A diagram's labels are printed in the image, so they cannot be renumbered: say which
  // paper question each printed label is when the numbers differ
  const moved = [...numbers].filter(([from, to]) => from !== to);
  const visual = group.visual
    ? {
        src: group.visual.src,
        alt: renumber(group.visual.alt),
        labelNote: moved.length
          ? moved.map(([from, to]) => `Label Q${from} is question ${to}`).join(" · ")
          : null,
      }
    : null;
  const context = group.context ? renumber(group.context) : null;
  const flow = group.flow?.length ? group.flow.map(renumber) : null;
  if (!table && !visual && !context && !flow && !group.wordLimit) return null;
  return { type: group.type, wordLimit: group.wordLimit ?? null, context, table, flow, visual };
}

export interface ExpandedPassage {
  /** One paper group per question group of the passage that has questions on the paper. */
  groups: PaperGroup[];
  /** The passage's questions in paper order, each with the index of its group in `groups`. */
  questions: { id: string; groupOffset: number }[];
}

/**
 * Lays out a passage's questions on the paper, group by group in the passage's order, numbered
 * from `firstNumber`. Questions whose group is not in question_groups come last, in their own
 * group, so an edited passage never loses a question.
 */
export function expandPassage(
  passage: StoredPassage,
  questions: PassageQuestionRef[],
  passageIndex: number,
  passageNumber: number,
  firstNumber: number,
): ExpandedPassage {
  const byOrder = [...questions].sort(
    (a, b) => (a.passage_order ?? Number.MAX_SAFE_INTEGER) - (b.passage_order ?? Number.MAX_SAFE_INTEGER),
  );
  const known = new Set(passage.question_groups.map((g) => g.key));
  const buckets: { group: StoredPassageGroup | null; questions: PassageQuestionRef[] }[] = [
    ...passage.question_groups.map((group) => ({
      group,
      questions: byOrder.filter((q) => q.passage_group === group.key),
    })),
    { group: null, questions: byOrder.filter((q) => !q.passage_group || !known.has(q.passage_group)) },
  ].filter((b) => b.questions.length > 0);

  const groups: PaperGroup[] = [];
  const laidOut: ExpandedPassage["questions"] = [];
  let next = firstNumber;
  for (const { group, questions: qs } of buckets) {
    const first = next;
    const numbers = new Map<number, number>();
    for (const q of qs) {
      if (q.passage_order !== null) numbers.set(q.passage_order, next);
      laidOut.push({ id: q.id, groupOffset: groups.length });
      next += 1;
    }
    groups.push({
      title: questionRange(first, next - 1),
      instructions: group ? paperInstructions(group.instructions, passageNumber) : null,
      passageIndex,
      display: group ? display(group, numbers) : null,
    });
  }
  return { groups, questions: laidOut };
}
