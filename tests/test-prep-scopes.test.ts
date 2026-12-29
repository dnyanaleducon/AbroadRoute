// Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { scopeDuration, shortfall, testScopes } from "../src/lib/testPrep/scopes.ts";
import type {
  PaperBlueprintGroup,
  QuestionPoolCount,
  TestModuleSettings,
} from "../src/lib/testPrep/types.ts";

const READING = "00000000-0000-4000-8000-000000000001";
const WRITING = "00000000-0000-4000-8000-000000000002";
const LISTENING = "00000000-0000-4000-8000-000000000003";

const group = (over: Partial<PaperBlueprintGroup>): PaperBlueprintGroup => ({
  id: "g",
  title: "Group",
  instructions: null,
  sectionId: READING,
  questionType: "mcq",
  topic: null,
  items: [{ marks: 1, difficulty: "any" }],
  ...over,
});

const pool = (over: Partial<QuestionPoolCount>): QuestionPoolCount => ({
  sectionId: READING,
  topic: null,
  questionType: "mcq",
  difficulty: "medium",
  count: 1,
  ...over,
});

const settings = (over: Partial<TestModuleSettings>): TestModuleSettings => ({
  examSlug: "ielts",
  examName: "IELTS Academic",
  examId: "exam",
  sections: [
    { id: READING, name: "Reading" },
    { id: WRITING, name: "Writing" },
    { id: LISTENING, name: "Listening" },
  ],
  blueprint: [],
  questionPool: [],
  passagePool: [],
  enabled: true,
  durationMinutes: 120,
  sectionDurations: {},
  questionsPerPaper: 0,
  showAnswerReview: true,
  instructions: null,
  updatedAt: null,
  ...over,
});

const items = (n: number) => Array.from({ length: n }, () => ({ marks: 1, difficulty: "any" as const }));

// The live IELTS case: Reading can be filled, Writing has no questions yet
const ielts = settings({
  blueprint: [
    group({ title: "Reading MCQ", items: items(20) }),
    group({ title: "Reading blanks", questionType: "fill_blank", items: items(20) }),
    group({ title: "Writing Task 1", sectionId: WRITING, questionType: "long_answer", topic: "Task 1" }),
    group({ title: "Writing Task 2", sectionId: WRITING, questionType: "long_answer", topic: "Task 2" }),
  ],
  questionPool: [pool({ count: 31 }), pool({ questionType: "fill_blank", count: 24 })],
  sectionDurations: { [READING]: 60 },
});

test("a section the bank can fill is available even when another section is not", () => {
  const byName = Object.fromEntries(testScopes(ielts).map((t) => [t.name, t]));
  assert.equal(byName.Reading.available, true);
  assert.equal(byName.Reading.questionCount, 40);
  assert.equal(byName.Reading.durationMinutes, 60);
  assert.equal(byName.Writing.available, false);
  assert.equal(byName.Writing.durationMinutes, 120, "no own time: uses the full test duration");
  assert.equal(byName.Listening.available, false, "not in the format: coming soon");
  assert.equal(byName["Full test"].available, false, "the full test needs every section");
  assert.equal(byName["Full test"].questionCount, 42);
});

test("the full test is offered only when the format spans several sections", () => {
  const readingOnly = settings({ blueprint: [group({})], questionPool: [pool({})] });
  assert.deepEqual(testScopes(readingOnly).map((t) => t.key), [READING, WRITING, LISTENING]);
  const openGroup = settings({ blueprint: [group({ sectionId: null })] });
  assert.ok(testScopes(openGroup).some((t) => t.key === "full"));
});

test("topic-specific slots are filled before open ones", () => {
  // One "Task 1" question: the open slot must not take it from the Task 1 slot
  const groups = [
    group({ questionType: "long_answer" }),
    group({ questionType: "long_answer", topic: "Task 1" }),
  ];
  const twoQuestions = [
    pool({ questionType: "long_answer", topic: "Task 1" }),
    pool({ questionType: "long_answer", topic: "Task 2" }),
  ];
  assert.equal(shortfall(groups, { questions: twoQuestions, passages: [] }), null);
  assert.match(shortfall(groups, { questions: twoQuestions.slice(0, 1), passages: [] }) ?? "", /not enough/);
});

test("section time limits fall back to the full test duration", () => {
  assert.equal(scopeDuration(ielts, READING), 60);
  assert.equal(scopeDuration(ielts, WRITING), 120);
  assert.equal(scopeDuration(ielts, "full"), 120);
});
