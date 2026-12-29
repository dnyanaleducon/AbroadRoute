"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Clock, Loader2, Send } from "lucide-react";
import { CHOICE_TYPES, type GeneratedPaper, type PaperAnswer } from "@/lib/testPrep/types";

/** Question id → option index (choice questions) or text (the others). */
export type PaperAnswers = Record<string, PaperAnswer>;

interface Props {
  examShortName: string;
  paper: GeneratedPaper;
  submitting: boolean;
  error: string | null;
  onSubmit: (answers: PaperAnswers) => void;
}

function formatTime(totalSeconds: number) {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

const isAnswered = (answer: PaperAnswer | undefined) =>
  typeof answer === "number" || (typeof answer === "string" && answer.trim().length > 0);

const marksLabel = (marks: number) => `${marks} mark${marks === 1 ? "" : "s"}`;

const inputClass =
  "w-full rounded-xl border border-[#D9CFB8] bg-[#FDFCF7] px-3 py-2.5 text-sm text-ink-900 outline-none focus:border-[#D89A3E] focus:ring-2 focus:ring-[#D89A3E]/20";

export function OnlineTestPaper({ examShortName, paper, submitting, error, onSubmit }: Props) {
  const [answers, setAnswers] = useState<PaperAnswers>({});
  const [current, setCurrent] = useState(0);
  const [endsAt] = useState(() => Date.now() + paper.durationMinutes * 60_000);
  const [secondsLeft, setSecondsLeft] = useState(paper.durationMinutes * 60);
  const submittedRef = useRef(false);
  const answersRef = useRef(answers);
  answersRef.current = answers;

  const submit = useCallback(() => {
    if (submittedRef.current) return;
    submittedRef.current = true;
    onSubmit(answersRef.current);
  }, [onSubmit]);

  // Let the student retry if the grading request failed.
  useEffect(() => {
    if (error) submittedRef.current = false;
  }, [error]);

  useEffect(() => {
    const timer = setInterval(() => {
      const left = Math.max(0, Math.round((endsAt - Date.now()) / 1000));
      setSecondsLeft(left);
      if (left === 0) {
        clearInterval(timer);
        submit();
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [endsAt, submit]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (!submittedRef.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  const question = paper.questions[current];
  const group = paper.groups[question.groupIndex];
  // Number of this sub-question within its group: Q2 (c)
  const positionInGroup = paper.questions
    .slice(0, current + 1)
    .filter((q) => q.groupIndex === question.groupIndex).length;
  const groupSize = paper.questions.filter((q) => q.groupIndex === question.groupIndex).length;
  const total = paper.questions.length;
  const answeredCount = paper.questions.filter((q) => isAnswered(answers[q.id])).length;
  const isLast = current === total - 1;
  const lowTime = secondsLeft <= 60;
  const setAnswer = (value: PaperAnswer) => setAnswers({ ...answers, [question.id]: value });
  const textAnswer = typeof answers[question.id] === "string" ? (answers[question.id] as string) : "";

  const handleFinish = () => {
    const unanswered = total - answeredCount;
    if (
      unanswered > 0 &&
      !window.confirm(`You have ${unanswered} unanswered question${unanswered > 1 ? "s" : ""}. Submit anyway?`)
    ) {
      return;
    }
    submit();
  };

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="sticky top-0 z-10 flex items-center justify-between rounded-2xl border border-[#D9CFB8]/80 bg-white px-4 py-3 shadow-sm">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#D89A3E]">
            {examShortName} Mock Test · {paper.totalMarks} marks
          </p>
          <p className="text-xs font-semibold text-ink-500">
            {answeredCount} of {total} answered
          </p>
        </div>
        <div
          className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-bold tabular-nums ${
            lowTime ? "bg-copper-50 text-copper-600" : "bg-[#103B47]/5 text-[#103B47]"
          }`}
          aria-live={lowTime ? "polite" : "off"}
        >
          <Clock className="h-4 w-4" />
          {formatTime(secondsLeft)}
        </div>
      </div>

      <div className="rounded-3xl border border-[#D9CFB8]/80 bg-white p-6 sm:p-8 shadow-sm">
        {group && (
          <div className="mb-4 border-b border-[#D9CFB8]/60 pb-3">
            <p className="text-sm font-bold text-[#103B47]">
              Q{question.groupIndex + 1}. {group.title}
            </p>
            {group.instructions && (
              <p className="mt-1 whitespace-pre-line text-xs text-ink-500">{group.instructions}</p>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-ink-400">
            Question {current + 1} / {total}
            {groupSize > 1 && ` · Part ${String.fromCharCode(96 + positionInGroup)}`}
          </span>
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-[#D89A3E]/10 px-3 py-1 text-[11px] font-bold text-[#103B47]">
              {marksLabel(question.marks)}
            </span>
            <span className="rounded-full bg-[#FDFCF7] border border-[#D9CFB8]/70 px-3 py-1 text-[11px] font-semibold text-ink-600">
              {question.section}
            </span>
          </div>
        </div>

        <h2 className="mt-4 whitespace-pre-line text-base font-bold text-ink-900">
          {question.prompt}
        </h2>

        {CHOICE_TYPES.includes(question.type) ? (
          <fieldset className="mt-4 space-y-2">
            <legend className="sr-only">Answer options</legend>
            {question.options.map((option, idx) => {
              const selected = answers[question.id] === idx;
              return (
                <label
                  key={idx}
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 text-sm transition ${
                    selected
                      ? "border-[#D89A3E] bg-[#D89A3E]/10 text-ink-900"
                      : "border-[#D9CFB8] bg-white text-ink-700 hover:bg-[#FDFCF7]"
                  }`}
                >
                  <input
                    type="radio"
                    name={question.id}
                    checked={selected}
                    onChange={() => setAnswer(idx)}
                    className="mt-0.5 accent-[#D89A3E]"
                  />
                  <span>{option}</span>
                </label>
              );
            })}
          </fieldset>
        ) : question.type === "fill_blank" ? (
          <div className="mt-4">
            <label htmlFor={`answer-${question.id}`} className="text-xs font-bold text-ink-700">
              Your answer
            </label>
            <input
              id={`answer-${question.id}`}
              type="text"
              autoComplete="off"
              maxLength={500}
              value={textAnswer}
              onChange={(e) => setAnswer(e.target.value)}
              placeholder="Type the missing word or phrase"
              className={`mt-1 min-h-[44px] ${inputClass}`}
            />
          </div>
        ) : (
          <div className="mt-4">
            <label htmlFor={`answer-${question.id}`} className="text-xs font-bold text-ink-700">
              Your answer
            </label>
            <textarea
              id={`answer-${question.id}`}
              rows={question.type === "long_answer" ? 10 : 4}
              maxLength={10000}
              value={textAnswer}
              onChange={(e) => setAnswer(e.target.value)}
              placeholder={question.type === "long_answer" ? "Write your answer in full" : "Write a short answer"}
              className={`mt-1 ${inputClass}`}
            />
            <p className="mt-1 text-[11px] text-ink-400">
              Written answers aren&apos;t marked online; you&apos;ll see a model answer with your result.
            </p>
          </div>
        )}

        {error && (
          <p role="alert" className="mt-4 rounded-xl bg-copper-50 px-3 py-2 text-xs font-semibold text-copper-600">
            {error}
          </p>
        )}

        <div className="mt-6 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setCurrent(current - 1)}
            disabled={current === 0 || submitting}
            className="min-h-[44px] rounded-xl border border-[#D9CFB8] bg-[#FDFCF7] px-4 py-2 text-sm font-bold text-[#103B47] inline-flex items-center gap-2 disabled:opacity-40"
          >
            <ArrowLeft className="h-4 w-4" />
            Previous
          </button>

          {isLast ? (
            <button
              type="button"
              onClick={handleFinish}
              disabled={submitting}
              className="min-h-[44px] rounded-xl bg-[#D89A3E] px-5 py-2 text-sm font-bold text-ink-950 shadow-md hover:bg-[#EBC783] inline-flex items-center gap-2 disabled:opacity-70"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              {submitting ? "Submitting…" : "Submit Test"}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setCurrent(current + 1)}
              disabled={submitting}
              className="min-h-[44px] rounded-xl bg-[#103B47] px-5 py-2 text-sm font-bold text-white hover:bg-[#0c2e38] inline-flex items-center gap-2"
            >
              Next
              <ArrowRight className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      <nav aria-label="Question navigator" className="flex flex-wrap gap-2">
        {paper.questions.map((q, idx) => (
          <button
            key={q.id}
            type="button"
            onClick={() => setCurrent(idx)}
            aria-current={idx === current ? "step" : undefined}
            className={`h-9 w-9 rounded-lg text-xs font-bold transition ${
              idx === current
                ? "bg-[#103B47] text-white"
                : isAnswered(answers[q.id])
                  ? "bg-[#D89A3E]/20 text-[#103B47]"
                  : "border border-[#D9CFB8] bg-white text-ink-500"
            }`}
          >
            {idx + 1}
          </button>
        ))}
      </nav>
    </div>
  );
}
