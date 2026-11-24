"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { AIStar } from "@/components/ui/BrandSignatures";
import type {
  CompletenessAction,
  ProfileCompleteness,
} from "@/lib/profileCompleteness";

interface Props {
  universityId: string;
  completeness: ProfileCompleteness;
  /** Don't pop up over another dialog (e.g. Edit Profile) */
  blocked: boolean;
  onAction: (action: CompletenessAction) => void;
}

const DAY = 24 * 60 * 60 * 1000;
const SNOOZE_DAYS = 3;
const SHOW_DELAY_MS = 1200;

// Per-browser "don't show until" time. Storage can be unavailable
// (private mode, blocked site data): then the popup just shows once per visit.
const storageKey = (universityId: string) => `profile-reminder:${universityId}`;
function hiddenUntil(universityId: string): number {
  try {
    return Number(localStorage.getItem(storageKey(universityId))) || 0;
  } catch {
    return 0;
  }
}
function hideFor(universityId: string, ms: number) {
  try {
    localStorage.setItem(storageKey(universityId), String(Date.now() + ms));
  } catch {
    // Ignore: it simply shows again next visit
  }
}

/**
 * Reminder popup when the portal opens with an incomplete profile.
 * Closing hides it for a day; "Remind me later" for three days.
 */
export function ProfileReminderModal({
  universityId,
  completeness,
  blocked,
  onAction,
}: Props) {
  const { percent, level, nextLevel, nextSteps } = completeness;
  const [open, setOpen] = useState(false);
  const shownThisVisit = useRef(false);
  const primaryRef = useRef<HTMLButtonElement>(null);

  // Decide once per visit, after a short delay so the page settles first
  useEffect(() => {
    if (shownThisVisit.current || blocked || !nextLevel) return;
    if (hiddenUntil(universityId) > Date.now()) return;
    const timer = setTimeout(() => {
      shownThisVisit.current = true;
      setOpen(true);
    }, SHOW_DELAY_MS);
    return () => clearTimeout(timer);
  }, [universityId, blocked, nextLevel]);

  const close = useCallback(
    (ms: number) => {
      hideFor(universityId, ms);
      setOpen(false);
    },
    [universityId],
  );

  useEffect(() => {
    if (!open) return;
    primaryRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close(DAY);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, close]);

  if (!open || !nextLevel || nextSteps.length === 0) return null;

  const steps = nextSteps.slice(0, 3);
  const gainAvailable = steps.reduce((sum, s) => sum + s.points, 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink-900/40 p-4 backdrop-blur-[2px] sm:items-center motion-safe:animate-overlay-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) close(DAY);
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-reminder-title"
        className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl motion-safe:animate-reminder-in"
      >
        <div className="flex items-start justify-between gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-copper-50">
            <AIStar className="h-5 w-5 text-[#D89A3E]" />
          </span>
          <button
            onClick={() => close(DAY)}
            aria-label="Close"
            className="rounded-full p-1.5 text-ink-400 hover:bg-ink-100 hover:text-ink-600 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <h2
          id="profile-reminder-title"
          className="mt-4 text-lg font-black text-[#1D5A6C]"
        >
          Your profile is {percent}% complete
        </h2>
        <p className="mt-1 text-sm text-ink-600">
          {level} profile · {nextLevel.min - percent}% more to reach{" "}
          {nextLevel.name}.{" "}
          {nextLevel.name === "Complete"
            ? "Complete profiles earn a badge on their public page."
            : "Fuller profiles help students choose you."}
        </p>

        <div
          className="mt-4 h-2 overflow-hidden rounded-full bg-ink-100"
          role="progressbar"
          aria-valuenow={percent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Profile completeness"
        >
          <div
            className="h-2 rounded-full bg-[#D89A3E]"
            style={{ width: `${percent}%` }}
          />
        </div>

        <p className="mt-5 text-xs font-bold uppercase tracking-wider text-ink-500">
          Next steps · up to +{gainAvailable}%
        </p>
        <ul className="mt-2 space-y-2">
          {steps.map((s) => (
            <li key={s.key}>
              <button
                onClick={() => {
                  close(DAY);
                  onAction(s.action);
                }}
                className="flex w-full items-center justify-between gap-3 rounded-xl border border-ink-200 px-3.5 py-2.5 text-left text-sm hover:border-[#1D5A6C] hover:bg-ink-50 cursor-pointer"
              >
                <span className="font-bold text-ink-900">{s.title}</span>
                <span className="shrink-0 rounded-full bg-copper-50 px-2 py-0.5 text-[11px] font-black text-[#A67E2F]">
                  +{s.points}%
                </span>
              </button>
            </li>
          ))}
        </ul>

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            onClick={() => close(SNOOZE_DAYS * DAY)}
            className="rounded-xl border border-ink-200 px-4 py-2.5 text-sm font-bold text-ink-600 hover:bg-ink-50 cursor-pointer"
          >
            Remind me later
          </button>
          <button
            ref={primaryRef}
            onClick={() => {
              close(DAY);
              onAction(steps[0].action);
            }}
            className="rounded-xl bg-[#1D5A6C] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#103B47] cursor-pointer"
          >
            Do it now
          </button>
        </div>
      </div>
    </div>
  );
}
