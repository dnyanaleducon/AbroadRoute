"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import type {
  CompletenessAction,
  ProfileCompleteness,
} from "@/lib/profileCompleteness";

interface Props {
  completeness: ProfileCompleteness;
  /** The open tab, so its own missing item is suggested first */
  currentTab: string;
  onAction: (action: CompletenessAction) => void;
  onViewAll: () => void;
}

/**
 * Slim reminder shown on every portal tab until the profile is complete.
 * Animations (all skipped with reduced motion): the bar fills on load, a
 * shimmer sweeps it, the next-step button pulses, and a "+N%" pops up
 * when a save raises the score.
 */
export function ProfileCompletenessStrip({
  completeness,
  currentTab,
  onAction,
  onViewAll,
}: Props) {
  const { percent, level, nextLevel, nextSteps } = completeness;

  // Starts empty so the bar visibly fills to the score
  const [barPercent, setBarPercent] = useState(0);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setBarPercent(percent));
    return () => cancelAnimationFrame(frame);
  }, [percent]);

  // Points gained since the last score, shown briefly after a save
  const previous = useRef(percent);
  const [gain, setGain] = useState<{ value: number; key: number } | null>(null);
  useEffect(() => {
    const diff = percent - previous.current;
    previous.current = percent;
    if (diff <= 0) return;
    setGain({ value: diff, key: Date.now() });
    const timer = setTimeout(() => setGain(null), 3000);
    return () => clearTimeout(timer);
  }, [percent]);

  if (!nextLevel || nextSteps.length === 0) return null;

  const step =
    nextSteps.find((s) => s.action === currentTab) ?? nextSteps[0];

  return (
    <div
      className={`flex flex-col gap-3 rounded-2xl border px-4 py-3 text-xs transition-colors duration-700 sm:flex-row sm:items-center ${
        gain
          ? "border-emerald-300 bg-emerald-50"
          : "border-orange-200 bg-orange-50/60"
      }`}
    >
      <div className="flex items-center gap-3 sm:w-64 sm:shrink-0">
        <span className="relative text-lg font-black text-[#102C57]">
          {percent}%
          {gain && (
            <span
              key={gain.key}
              className="absolute -top-3 left-full ml-1 whitespace-nowrap rounded-full bg-emerald-600 px-1.5 py-0.5 text-[10px] font-black text-white motion-safe:animate-pop-in"
              aria-live="polite"
            >
              +{gain.value}%
            </span>
          )}
        </span>
        <div className="min-w-0 flex-1">
          <div className="font-bold text-slate-700">
            {level} profile · {nextLevel.min - percent}% to {nextLevel.name}
          </div>
          <div
            className="relative mt-1 h-1.5 overflow-hidden rounded-full bg-orange-100"
            role="progressbar"
            aria-valuenow={percent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Profile completeness"
          >
            <div
              className="relative h-1.5 overflow-hidden rounded-full bg-[#EA5C2B] transition-[width] duration-1000 ease-out motion-reduce:transition-none"
              style={{ width: `${barPercent}%` }}
            >
              <span
                aria-hidden="true"
                className="absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/70 to-transparent motion-safe:animate-shimmer motion-reduce:hidden"
              />
            </div>
          </div>
        </div>
      </div>

      <p className="min-w-0 flex-1 text-slate-600">
        <span className="font-bold text-slate-900">Next: {step.title}</span>{" "}
        <span className="text-[#B8451C] font-bold">+{step.points}%</span>
        <span className="hidden md:inline"> · {step.why}</span>
      </p>

      <div className="flex shrink-0 items-center gap-3">
        <button
          onClick={() => onAction(step.action)}
          className="rounded-xl bg-[#102C57] px-3.5 py-2 font-bold text-white hover:bg-[#0c2242] cursor-pointer motion-safe:animate-soft-pulse"
        >
          {step.cta}
        </button>
        <button
          onClick={onViewAll}
          className="group flex items-center gap-1 font-bold text-[#B8451C] hover:underline cursor-pointer"
        >
          View all{" "}
          <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
        </button>
      </div>
    </div>
  );
}
