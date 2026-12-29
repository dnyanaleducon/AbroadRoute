// Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  choiceOptions,
  correctOptionIndex,
  isBlankCorrect,
  isUsableOnline,
  type BankQuestionRow,
} from "../src/lib/testPrep/answerKey.ts";

const q = (over: Partial<BankQuestionRow>): BankQuestionRow => ({
  id: "q",
  section_id: null,
  topic: null,
  question_type: "mcq",
  difficulty: "easy",
  question: "Which?",
  options: ["Pacinian corpuscles", "Merkel’s receptors", "Meissner corpuscles"],
  answer: null,
  explanation: null,
  passage_id: null,
  passage_group: null,
  passage_order: null,
  ...over,
});

test("an MCQ answer is matched by option text, ignoring case and spacing", () => {
  assert.equal(correctOptionIndex(q({ answer: "Merkel’s receptors" })), 1);
  assert.equal(correctOptionIndex(q({ answer: "  merkel’s   RECEPTORS. " })), 1);
});

test("an MCQ answer can name the option by letter", () => {
  assert.equal(correctOptionIndex(q({ answer: "B" })), 1);
  assert.equal(correctOptionIndex(q({ answer: "(c)" })), 2);
  assert.equal(correctOptionIndex(q({ answer: "Option A" })), 0);
  assert.equal(correctOptionIndex(q({ answer: "b) Merkel" })), 1);
});

test("an answer that names no option gives no key", () => {
  assert.equal(correctOptionIndex(q({ answer: "a cat" })), null);
  assert.equal(correctOptionIndex(q({ answer: "E" })), null);
  assert.equal(correctOptionIndex(q({ answer: null })), null);
});

test("true/false without options uses True / False", () => {
  const tf = q({ question_type: "true_false", options: [], answer: "F" });
  assert.deepEqual(choiceOptions(tf), ["True", "False"]);
  assert.equal(correctOptionIndex(tf), 1);
  assert.equal(correctOptionIndex({ ...tf, answer: "true" }), 0);
});

test("fill in the blank accepts any alternative, ignoring case", () => {
  assert.equal(isBlankCorrect("colour|color", "Color"), true);
  assert.equal(isBlankCorrect("colour|color", " colour "), true);
  assert.equal(isBlankCorrect("colour|color", "colours"), false);
  assert.equal(isBlankCorrect("colour", ""), false);
});

test("only questions the server can mark go on a paper", () => {
  assert.equal(isUsableOnline(q({ answer: "B" })), true);
  assert.equal(isUsableOnline(q({ answer: "something else" })), false);
  assert.equal(isUsableOnline(q({ question_type: "fill_blank", options: [], answer: "" })), false);
  assert.equal(isUsableOnline(q({ question_type: "fill_blank", options: [], answer: "Paris" })), true);
  // Written answers need no key
  assert.equal(isUsableOnline(q({ question_type: "long_answer", options: [], answer: null })), true);
  assert.equal(isUsableOnline(q({ question_type: "short_answer", question: "  " })), false);
});
