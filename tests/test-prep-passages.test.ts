// Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  expandPassage,
  paperInstructions,
  renumberGaps,
  stripGapLabel,
  type StoredPassage,
} from "../src/lib/testPrep/passages.ts";
import { shortfall, formatSize } from "../src/lib/testPrep/scopes.ts";
import type { PaperBlueprintGroup, PassagePoolEntry } from "../src/lib/testPrep/types.ts";

const passage: StoredPassage = {
  id: "p2",
  section_id: "reading",
  difficulty: "medium",
  title: "Making room for deliveries",
  subtitle: null,
  paragraphs: [{ label: "A", text: "..." }],
  question_groups: [
    {
      key: "G4",
      type: "matching_features",
      instructions: "Questions 14–18. Match each contribution with the person who made it. Choose A–C.",
    },
    {
      key: "G5",
      type: "table_completion",
      instructions: "Questions 19–22. Complete the table with NO MORE THAN TWO WORDS from Passage 2 for each answer.",
      wordLimit: 2,
      table: { columns: ["Site", "Feature"], rows: [["Market Row", "Q19: _____"], ["Station Lane", "Q20: _____"]] },
    },
  ],
};

const q = (id: string, group: string, order: number) => ({ id, passage_group: group, passage_order: order });

test("instructions drop their own question range and name the paper's passage number", () => {
  assert.equal(
    paperInstructions("Questions 1–7. Do the statements agree with the information in Passage 1?", 3),
    "Do the statements agree with the information in Passage 3?",
  );
  assert.equal(paperInstructions("Question 7: Answer briefly.", 1), "Answer briefly.");
  assert.equal(paperInstructions("  ", 1), null);
});

test("gap labels follow the paper's numbering; unknown labels stay", () => {
  const numbers = new Map([[19, 6], [20, 7]]);
  assert.equal(renumberGaps("Included a Q19: _____ and Q20: _____ (Q99)", numbers), "Included a Q6: _____ and Q7: _____ (Q99)");
  assert.equal(stripGapLabel("Q19 — Market Row feature"), "Market Row feature");
  assert.equal(stripGapLabel("Paragraph B"), "Paragraph B");
});

test("a passage becomes one paper group per question group, numbered from where it starts", () => {
  // Drawn as the first passage of the paper: its questions become 1–6, not 14–20
  const questions = [q("q20", "G5", 20), q("q14", "G4", 14), q("q19", "G5", 19), q("q15", "G4", 15)];
  const out = expandPassage(passage, questions, 0, 1, 1);
  assert.deepEqual(out.questions.map((x) => x.id), ["q14", "q15", "q19", "q20"]);
  assert.deepEqual(out.questions.map((x) => x.groupOffset), [0, 0, 1, 1]);
  assert.equal(out.groups[0].title, "Questions 1–2");
  assert.equal(out.groups[1].title, "Questions 3–4");
  assert.equal(out.groups[1].instructions, "Complete the table with NO MORE THAN TWO WORDS from Passage 1 for each answer.");
  assert.deepEqual(out.groups[1].display?.table?.rows, [["Market Row", "Q3: _____"], ["Station Lane", "Q4: _____"]]);
  assert.equal(out.groups[1].display?.wordLimit, 2);
  assert.equal(out.groups[0].display, null, "matching has nothing extra to show");
  assert.ok(out.groups.every((g) => g.passageIndex === 0));
});

test("questions of an unknown group are kept, after the known groups", () => {
  const out = expandPassage(passage, [q("x", "G9", 40), q("q14", "G4", 14)], 1, 2, 10);
  assert.deepEqual(out.questions.map((x) => x.id), ["q14", "x"]);
  assert.equal(out.groups[1].title, "Question 11");
  assert.equal(out.groups[1].instructions, null);
});

test("a diagram notes printed labels whose number changed", () => {
  const withDiagram: StoredPassage = {
    ...passage,
    question_groups: [
      { key: "G2", type: "diagram_label", instructions: null, visual: { src: "/d.svg", alt: "Q6 points to the tank" } },
    ],
  };
  const moved = expandPassage(withDiagram, [q("a", "G2", 6)], 1, 2, 19);
  assert.equal(moved.groups[0].display?.visual?.labelNote, "Label Q6 is question 19");
  assert.equal(moved.groups[0].display?.visual?.alt, "Q19 points to the tank");
  const same = expandPassage(withDiagram, [q("a", "G2", 6)], 0, 1, 6);
  assert.equal(same.groups[0].display?.visual?.labelNote, null);
});

// ---------- passage slots in the paper format ----------

const slot = (difficulty: "easy" | "medium" | "hard" | "any"): PaperBlueprintGroup => ({
  id: difficulty,
  kind: "passage",
  title: `Passage (${difficulty})`,
  instructions: null,
  sectionId: "reading",
  questionType: "mcq",
  items: [{ marks: 1, difficulty }],
});
const pool = (id: string, difficulty: "easy" | "medium" | "hard", questionCount: number): PassagePoolEntry => ({
  passageId: id,
  sectionId: "reading",
  difficulty,
  questionCount,
});

test("each passage slot needs a different passage of its difficulty", () => {
  const ielts = [slot("easy"), slot("medium"), slot("hard")];
  const passages = [pool("1", "easy", 13), pool("2", "medium", 13), pool("3", "hard", 14)];
  assert.equal(shortfall(ielts, { questions: [], passages }), null);
  assert.match(shortfall(ielts, { questions: [], passages: passages.slice(0, 2) }) ?? "", /passages for "Passage \(hard\)"/);
  // Two open slots cannot share the one passage there is
  assert.match(shortfall([slot("any"), slot("any")], { questions: [], passages: [pool("1", "easy", 13)] }) ?? "", /not enough/);
});

test("format size counts passage questions, flagging passages of different lengths", () => {
  const size = formatSize([slot("easy"), slot("hard")], [pool("1", "easy", 13), pool("3", "hard", 14), pool("4", "hard", 16)]);
  assert.deepEqual(size, { questionCount: 27, totalMarks: 27, varies: true, passageCount: 2 });
});
