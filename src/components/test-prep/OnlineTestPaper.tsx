"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, BookOpen, Clock, Loader2, Send } from "lucide-react";
import {
  CHOICE_TYPES,
  type GeneratedPaper,
  type PaperAnswer,
  type PaperGroupDisplay,
  type PaperPassage,
} from "@/lib/testPrep/types";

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

/** The reading passage, beside the questions on large screens. */
function PassageText({ passage }: { passage: PaperPassage }) {
  return (
    <article aria-label={`Passage ${passage.number}`}>
      <p className="text-[11px] font-bold uppercase tracking-wider text-[#D89A3E]">
        Reading Passage {passage.number}
      </p>
      <h2 className="mt-1 font-display text-lg font-bold text-[#103B47]">{passage.title}</h2>
      {passage.subtitle && <p className="mt-1 text-sm italic text-ink-500">{passage.subtitle}</p>}
      <div className="mt-4 space-y-3">
        {passage.paragraphs.map((p, i) => (
          <p key={i} className="flex gap-3 text-sm leading-relaxed text-ink-800">
            {p.label && <span className="w-4 shrink-0 font-bold text-[#103B47]">{p.label}</span>}
            <span>{p.text}</span>
          </p>
        ))}
      </div>
    </article>
  );
}

/** The notes, summary, table, flow chart or diagram a group of questions completes. */
function GroupDisplay({ display }: { display: PaperGroupDisplay }) {
  const { context, table, flow, visual } = display;
  if (!context && !table && !flow && !visual) return null;
  return (
    <div className="mt-3 space-y-3">
      {context && (
        <p
          className={`rounded-xl border border-[#D9CFB8]/70 bg-[#FDFCF7] px-4 py-3 text-sm leading-relaxed text-ink-800 ${
            display.type === "note_completion" ? "font-bold text-[#103B47]" : ""
          }`}
        >
          {context}
        </p>
      )}
      {table && (
        <div className="overflow-x-auto rounded-xl border border-[#D9CFB8]/70">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FDFCF7] text-[#103B47]">
              <tr>
                {table.columns.map((c, i) => (
                  <th key={i} scope="col" className="px-3 py-2 font-bold">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((row, r) => (
                <tr key={r} className="border-t border-[#D9CFB8]/50">
                  {row.map((cell, c) => (
                    <td key={c} className="px-3 py-2 text-ink-800">
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {flow && (
        <ol className="space-y-1">
          {flow.map((step, i) => (
            <li key={i} className="flex flex-col items-center">
              <span className="w-full rounded-xl border border-[#D9CFB8]/70 bg-[#FDFCF7] px-4 py-2 text-center text-sm text-ink-800">
                {step}
              </span>
              {i < flow.length - 1 && <ArrowDown aria-hidden className="my-1 h-4 w-4 text-[#D89A3E]" />}
            </li>
          ))}
        </ol>
      )}
      {visual && (
        <figure>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={visual.src}
            alt={visual.alt}
            className="w-full rounded-xl border border-[#D9CFB8]/70 bg-white"
          />
          {visual.labelNote && (
            <figcaption className="mt-1 text-[11px] font-semibold text-ink-500">{visual.labelNote}</figcaption>
          )}
        </figure>
      )}
    </div>
  );
}

export function OnlineTestPaper({ examShortName, paper, submitting, error, onSubmit }: Props) {
  const [answers, setAnswers] = useState<PaperAnswers>({});
  const [current, setCurrent] = useState(0);
  // On small screens the passage opens on demand; on large screens it is always beside the questions
  const [showPassage, setShowPassage] = useState(false);
  const [endsAt] = useState(() => Date.now() + paper.durationMinutes * 60_000);
  const [secondsLeft, setSecondsLeft] = useState(paper.durationMinutes * 60);
  const submittedRef = useRef(false);
  const answersRef = useRef(answers);
  const passageRef = useRef<HTMLDivElement>(null);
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
  const passageIndex = group?.passageIndex ?? null;
  const passage = passageIndex !== null ? (paper.passages[passageIndex] ?? null) : null;

  // A new passage starts at its top
  useEffect(() => {
    passageRef.current?.scrollTo({ top: 0 });
  }, [passageIndex]);

  // Stand-alone groups are numbered Q1, Q2… among themselves; passage groups say "Questions 14–19"
  const standaloneNumber =
    paper.groups.slice(0, question.groupIndex + 1).filter((g) => g.passageIndex === null).length;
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
  const wordLimit = group?.display?.wordLimit ?? null;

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

  const questionCard = (
    <div className="rounded-3xl border border-[#D9CFB8]/80 bg-white p-6 sm:p-8 shadow-sm">
      {group && (
        <div className="mb-4 border-b border-[#D9CFB8]/60 pb-3">
          {passage && (
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#D89A3E]">
              Passage {passage.number}
            </p>
          )}
          <p className="text-sm font-bold text-[#103B47]">
            {passage ? group.title : `Q${standaloneNumber}. ${group.title}`}
          </p>
          {group.instructions && (
            <p className="mt-1 whitespace-pre-line text-xs text-ink-500">{group.instructions}</p>
          )}
          {group.display && <GroupDisplay display={group.display} />}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold text-ink-400">
          Question {current + 1} / {total}
          {!passage && groupSize > 1 && ` · Part ${String.fromCharCode(96 + positionInGroup)}`}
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
        {passage && <span className="mr-2 text-[#D89A3E]">{current + 1}.</span>}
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
            placeholder={
              wordLimit
                ? `No more than ${wordLimit} word${wordLimit === 1 ? "" : "s"} from the passage`
                : "Type the missing word or phrase"
            }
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
  );

  return (
    <div className={`mx-auto space-y-4 ${paper.passages.length > 0 ? "max-w-6xl" : "max-w-3xl"}`}>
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

      {passage ? (
        <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
          <button
            type="button"
            onClick={() => setShowPassage(!showPassage)}
            aria-expanded={showPassage}
            aria-controls="reading-passage"
            className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#D9CFB8] bg-white px-4 py-2 text-sm font-bold text-[#103B47] lg:hidden"
          >
            <BookOpen className="h-4 w-4" />
            {showPassage ? "Hide" : "Read"} Passage {passage.number}: {passage.title}
          </button>
          <div
            id="reading-passage"
            ref={passageRef}
            className={`${showPassage ? "block" : "hidden"} rounded-3xl border border-[#D9CFB8]/80 bg-white p-6 shadow-sm lg:sticky lg:top-24 lg:block lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto`}
          >
            <PassageText passage={passage} />
          </div>
          {questionCard}
        </div>
      ) : (
        questionCard
      )}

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
