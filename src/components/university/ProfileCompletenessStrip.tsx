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
          ? "border-sage-300 bg-sage-50"
          : "border-copper-200 bg-copper-50/60"
      }`}
    >
      <div className="flex items-center gap-3 sm:w-64 sm:shrink-0">
        <span className="relative text-lg font-black text-[#1D5A6C]">
          {percent}%
          {gain && (
            <span
              key={gain.key}
              className="absolute -top-3 left-full ml-1 whitespace-nowrap rounded-full bg-sage-600 px-1.5 py-0.5 text-[10px] font-black text-white motion-safe:animate-pop-in"
              aria-live="polite"
            >
              +{gain.value}%
            </span>
          )}
        </span>
        <div className="min-w-0 flex-1">
          <div className="font-bold text-ink-700">
            {level} profile · {nextLevel.min - percent}% to {nextLevel.name}
          </div>
          <div
            className="relative mt-1 h-1.5 overflow-hidden rounded-full bg-copper-100"
            role="progressbar"
            aria-valuenow={percent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Profile completeness"
          >
            <div
              className="relative h-1.5 overflow-hidden rounded-full bg-[#D89A3E] transition-[width] duration-1000 ease-out motion-reduce:transition-none"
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

      <p className="min-w-0 flex-1 text-ink-600">
        <span className="font-bold text-ink-900">Next: {step.title}</span>{" "}
        <span className="text-[#A67E2F] font-bold">+{step.points}%</span>
        <span className="hidden md:inline"> · {step.why}</span>
      </p>

      <div className="flex shrink-0 items-center gap-3">
        <button
          onClick={() => onAction(step.action)}
          className="rounded-xl bg-[#1D5A6C] px-3.5 py-2 font-bold text-white hover:bg-[#103B47] cursor-pointer motion-safe:animate-soft-pulse"
        >
          {step.cta}
        </button>
        <button
          onClick={onViewAll}
          className="group flex items-center gap-1 font-bold text-[#A67E2F] hover:underline cursor-pointer"
        >
          View all{" "}
          <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
        </button>
      </div>
    </div>
  );
}
