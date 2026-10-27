"use client";

import { useEffect, useState } from "react";
import { BadgeCheck, Check, ChevronDown, ChevronUp, Star } from "lucide-react";
import {
  COMPLETENESS_LEVELS,
  type CompletenessAction,
  type ProfileCompleteness,
} from "@/lib/profileCompleteness";

interface Props {
  completeness: ProfileCompleteness;
  /** Opens the place where an item is filled in */
  onAction: (action: CompletenessAction) => void;
}

const RING_CIRCUMFERENCE = 2 * Math.PI * 54;

/** Portal Overview card: score, level, next steps and the full breakdown. */
export function ProfileCompletenessCard({ completeness, onAction }: Props) {
  const { percent, level, nextLevel, sections, nextSteps } = completeness;
  const [showAll, setShowAll] = useState(false);
  // Starts empty so the ring visibly fills to the score
  const [ringPercent, setRingPercent] = useState(0);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setRingPercent(percent));
    return () => cancelAnimationFrame(frame);
  }, [percent]);
  const steps = nextSteps.slice(0, 3);
  const isComplete = nextLevel === null;

  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs">
      <div className="flex flex-col gap-6 lg:flex-row lg:gap-8">
        {/* Score and level */}
        <div className="flex flex-col items-center gap-4 lg:w-64 lg:shrink-0 lg:border-r lg:border-slate-100 lg:pr-8">
          <div className="relative h-36 w-36">
            <svg
              viewBox="0 0 120 120"
              className="h-full w-full"
              role="img"
              aria-label={`Profile ${percent}% complete`}
            >
              <circle cx="60" cy="60" r="54" fill="none" stroke="#E8EDF4" strokeWidth="10" />
              <circle
                cx="60"
                cy="60"
                r="54"
                fill="none"
                stroke="#EA5C2B"
                strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray={RING_CIRCUMFERENCE}
                strokeDashoffset={RING_CIRCUMFERENCE * (1 - ringPercent / 100)}
                transform="rotate(-90 60 60)"
                className="transition-[stroke-dashoffset] duration-1000 ease-out motion-reduce:transition-none"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-4xl font-black leading-none text-[#102C57]">
                {percent}%
              </span>
              <span className="mt-1 text-[11px] font-bold text-slate-500">
                complete
              </span>
            </div>
          </div>

          <div className="text-center">
            <span className="inline-block rounded-full bg-orange-50 px-3 py-1 text-xs font-black text-[#B8451C]">
              {level} profile
            </span>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              {nextLevel
                ? `${nextLevel.min - percent}% more to reach ${nextLevel.name}.`
                : "Your profile is complete. Keep it up to date each intake."}
            </p>
          </div>

          <ul className="w-full space-y-2 text-xs">
            {COMPLETENESS_LEVELS.map((l, i) => {
              const reached = percent >= l.min;
              const upTo = COMPLETENESS_LEVELS[i + 1]?.min;
              return (
                <li key={l.name} className="flex items-center gap-2.5">
                  {reached ? (
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#102C57]">
                      <Check className="h-3 w-3 text-white" strokeWidth={3} />
                    </span>
                  ) : (
                    <span className="h-5 w-5 rounded-full border-2 border-slate-300" />
                  )}
                  <span className="w-16 font-black text-[#102C57]">{l.name}</span>
                  <span className="text-slate-500">
                    {upTo ? `${l.min} to ${upTo - 1}%` : `${l.min}% and up`}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Next steps */}
        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h2 className="text-lg font-black text-[#102C57]">
                {isComplete
                  ? "Your profile is complete"
                  : "Finish your profile so students choose you"}
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                {isComplete
                  ? "Students see the Complete Profile badge on your page."
                  : "Your next steps, biggest impact first. Each one opens the right page."}
              </p>
            </div>
            <span className="flex shrink-0 items-center gap-1.5 self-start rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[11px] font-bold text-emerald-800">
              {isComplete ? (
                <BadgeCheck className="h-3.5 w-3.5" />
              ) : (
                <Star className="h-3.5 w-3.5" />
              )}
              {isComplete
                ? "Complete Profile badge is live"
                : "Complete unlocks the Complete Profile badge"}
            </span>
          </div>

          {steps.length > 0 ? (
            <ol className="space-y-3">
              {steps.map((s, i) => (
                <li
                  key={s.key}
                  className="flex flex-col gap-3 rounded-2xl border border-slate-200 p-4 sm:flex-row sm:items-center"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-sm font-black text-[#102C57]">
                    {i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-black text-slate-900">
                        {s.title}
                      </span>
                      <span className="rounded-full bg-orange-50 px-2 py-0.5 text-[10px] font-black text-[#B8451C]">
                        +{s.points}%
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      {s.why}
                    </p>
                  </div>
                  <button
                    onClick={() => onAction(s.action)}
                    className="shrink-0 rounded-xl bg-[#102C57] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#0c2242] cursor-pointer"
                  >
                    {s.cta}
                  </button>
                </li>
              ))}
            </ol>
          ) : (
            <p className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs font-semibold text-emerald-800">
              Every item is filled in. Nice work.
            </p>
          )}

          <button
            onClick={() => setShowAll((v) => !v)}
            className="flex items-center gap-1 self-start text-xs font-bold text-[#B8451C] hover:underline cursor-pointer"
            aria-expanded={showAll}
          >
            {showAll ? (
              <>
                Hide breakdown <ChevronUp className="h-3.5 w-3.5" />
              </>
            ) : (
              <>
                See everything that counts <ChevronDown className="h-3.5 w-3.5" />
              </>
            )}
          </button>
        </div>
      </div>

      {showAll && (
        <div className="mt-6 grid grid-cols-1 gap-4 border-t border-slate-100 pt-6 sm:grid-cols-2 lg:grid-cols-3">
          {sections.map((s) => (
            <div
              key={s.name}
              className="flex flex-col gap-3 rounded-2xl border border-slate-100 p-4"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-black text-slate-900">{s.name}</span>
                <span className="text-[11px] font-bold text-slate-500">
                  {s.earned} / {s.total}
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-2 rounded-full bg-[#102C57]"
                  style={{ width: `${Math.round((s.earned / s.total) * 100)}%` }}
                />
              </div>
              <ul className="space-y-1.5 text-xs">
                {s.items.map((it) => (
                  <li key={it.key} className="flex items-center gap-2">
                    {it.done ? (
                      <Check className="h-3.5 w-3.5 shrink-0 text-emerald-700" strokeWidth={3} />
                    ) : (
                      <span className="h-3.5 w-3.5 shrink-0 rounded-full border-2 border-slate-300" />
                    )}
                    {it.done ? (
                      <span className="text-slate-500">{it.label}</span>
                    ) : (
                      <button
                        onClick={() => onAction(it.action)}
                        className="text-left font-bold text-slate-900 hover:text-[#B8451C] hover:underline cursor-pointer"
                      >
                        {it.label}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
