"use client";

import { CheckCircle2, PenLine, XCircle } from "lucide-react";
import type { QuestionReview, TestResult } from "@/lib/testPrep/types";

interface Props {
  examShortName: string;
  candidateName: string;
  result: TestResult;
}

function yourAnswer(r: QuestionReview): string {
  if (r.selectedIndex !== null) return r.options[r.selectedIndex] ?? "Not answered";
  return r.response ?? "Not answered";
}

/**
 * Heading and encouragement that match the result. Practice papers are not calibrated, so
 * this never predicts an official score or band.
 */
function remark(result: TestResult, firstName: string): { heading: string; note: string } {
  if (result.answered === 0) {
    return {
      heading: `Let's try that again, ${firstName}`,
      note: "No questions were answered this time. Take the test again when you're ready.",
    };
  }
  if (result.maxScore === 0) {
    return {
      heading: `Thanks for completing the test, ${firstName}!`,
      note: "Your written answers aren't marked online. Compare them with the model answers below.",
    };
  }
  const p = result.percentage;
  if (p >= 85) return { heading: `Excellent work, ${firstName}!`, note: "An outstanding result. Keep your skills sharp with another paper." };
  if (p >= 70) return { heading: `Great job, ${firstName}!`, note: "A strong result. Review the few you missed to push even higher." };
  if (p >= 50) return { heading: `Good effort, ${firstName}!`, note: "You're on the right track. Go through the answer review to see where marks slipped." };
  if (p >= 30) return { heading: `Keep practising, ${firstName}`, note: "You've made a start. The answer review shows exactly where to focus next." };
  return {
    heading: `Every attempt helps, ${firstName}`,
    note: "This paper was a tough one. Read the explanations below, then try another test.",
  };
}

export function OnlineTestResult({ examShortName, candidateName, result }: Props) {
  const hasAutoMarked = result.maxScore > 0;
  const { heading, note } = remark(result, candidateName.trim().split(/\s+/)[0] || "there");

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="rounded-3xl border border-[#D9CFB8]/80 bg-white p-6 sm:p-8 text-center shadow-sm">
        <p className="text-[11px] font-bold uppercase tracking-wider text-[#D89A3E]">
          {examShortName} Mock Test Result
        </p>
        <h1 className="mt-2 font-display text-2xl font-bold text-[#103B47]">{heading}</h1>

        {hasAutoMarked ? (
          <>
            <p className="mt-4 text-5xl font-bold text-[#103B47] tabular-nums">
              {result.percentage}%
            </p>
            <p className="mt-1 text-sm text-ink-500">
              {result.score} of {result.maxScore} marks · {result.answered} of {result.total} answered
            </p>
          </>
        ) : (
          <p className="mt-4 text-sm text-ink-500">
            You answered {result.answered} of {result.total} questions.
          </p>
        )}
        <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-ink-600">{note}</p>

        {result.unmarkedMarks > 0 && (
          <p className="mx-auto mt-3 max-w-md text-xs leading-relaxed text-ink-500">
            {result.unmarkedMarks} marks are for written answers, which aren&apos;t marked online.
            {result.review ? " Compare yours with the model answers below." : ""}
          </p>
        )}

        {result.sections.length > 0 && (
          <ul className="mt-6 grid gap-3 sm:grid-cols-2 text-left">
            {result.sections.map((s) => (
              <li key={s.section} className="rounded-2xl border border-[#D9CFB8]/70 bg-[#FDFCF7] p-4">
                <p className="text-xs font-bold text-ink-700">{s.section}</p>
                <p className="mt-1 text-sm font-semibold text-[#103B47]">
                  {s.score} / {s.maxScore} marks
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>

      {result.review && (
        <div className="rounded-3xl border border-[#D9CFB8]/80 bg-white p-6 sm:p-8 shadow-sm">
          <h2 className="text-sm font-bold uppercase tracking-wider text-[#103B47]">
            Answer Review
          </h2>
          <ol className="mt-4 space-y-4">
            {result.review.map((r, idx) => (
              <li key={r.id} className="rounded-2xl border border-[#D9CFB8]/70 p-4">
                <div className="flex items-start gap-2">
                  {r.isCorrect === null ? (
                    <PenLine className="mt-0.5 h-4 w-4 shrink-0 text-ink-400" />
                  ) : r.isCorrect ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-sage-600" />
                  ) : (
                    <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-copper-500" />
                  )}
                  <p className="flex-1 whitespace-pre-line text-sm font-bold text-ink-900">
                    {idx + 1}. {r.prompt}
                  </p>
                  <span className="shrink-0 text-[11px] font-semibold text-ink-500">
                    {r.awarded === null ? `${r.marks} marks · not marked` : `${r.awarded} / ${r.marks}`}
                  </span>
                </div>
                <p className="mt-2 whitespace-pre-line text-xs text-ink-600">
                  Your answer:{" "}
                  <span
                    className={
                      r.isCorrect === null
                        ? "font-semibold text-ink-800"
                        : r.isCorrect
                          ? "font-semibold text-sage-700"
                          : "font-semibold text-copper-600"
                    }
                  >
                    {yourAnswer(r)}
                  </span>
                </p>
                {r.isCorrect !== true && r.answerIndex !== null && (
                  <p className="mt-1 text-xs text-ink-600">
                    Correct answer:{" "}
                    <span className="font-semibold text-sage-700">{r.options[r.answerIndex]}</span>
                  </p>
                )}
                {r.isCorrect !== true && r.modelAnswer && (
                  <p className="mt-1 whitespace-pre-line text-xs text-ink-600">
                    {r.isCorrect === null ? "Model answer" : "Correct answer"}:{" "}
                    <span className="font-semibold text-sage-700">{r.modelAnswer}</span>
                  </p>
                )}
                {r.explanation && (
                  <p className="mt-2 text-xs leading-relaxed text-ink-500">{r.explanation}</p>
                )}
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}
