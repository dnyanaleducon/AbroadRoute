"use client";

import { FormEvent, useCallback, useRef, useState } from "react";
import { LeadConsentCheckbox } from "@/components/ui/ConsentText";
import { LEAD_NOTICE, newSubmissionId } from "@/lib/consent/notices";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Clock, Loader2, Mail, Phone, User } from "lucide-react";
import { FULL_TEST, type GeneratedPaper, type PaperResponse, type TestResult, type TestScope } from "@/lib/testPrep/types";
import { OnlineTestPaper, PaperAnswers } from "./OnlineTestPaper";
import { OnlineTestResult } from "./OnlineTestResult";

export interface OnlineTestExam {
  slug: string;
  name: string;
  shortName: string;
  fullName: string;
  /** Section tests and the full test, in display order. */
  tests: TestScope[];
  instructions: string | null;
}

const COMING_SOON_MESSAGE =
  "We're preparing the question paper for this test — please check back shortly.";

function testSummary(test: TestScope): string {
  const passages = test.passageCount
    ? `${test.passageCount} passage${test.passageCount === 1 ? "" : "s"} · `
    : "";
  // Passages of different lengths: the paper has at least this many questions
  const more = test.questionCountVaries ? "+" : "";
  return `${passages}${test.questionCount}${more} questions · ${test.durationMinutes} min`;
}

export interface OnlineTestCandidate {
  fullName: string;
  phone: string;
  email: string;
}

interface Props {
  exam: OnlineTestExam;
}

type Stage = "register" | "coming-soon" | "test" | "result";

const PHONE_REGEX = /^[6-9]\d{9}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validate(candidate: OnlineTestCandidate): string | null {
  if (candidate.fullName.trim().length < 2) {
    return "Please enter your full name.";
  }
  if (!PHONE_REGEX.test(candidate.phone)) {
    return "Please enter a valid 10-digit Indian mobile number.";
  }
  if (!EMAIL_REGEX.test(candidate.email.trim())) {
    return "Please enter a valid email address.";
  }
  return null;
}

export function OnlineTestRegistration({ exam }: Props) {
  const anyAvailable = exam.tests.some((t) => t.available);
  // Nothing can be taken yet: say so before asking for the student's details
  const [stage, setStage] = useState<Stage>(anyAvailable ? "register" : "coming-soon");
  const [selectedKey, setSelectedKey] = useState(
    () => exam.tests.find((t) => t.available)?.key ?? null,
  );
  const selected = exam.tests.find((t) => t.key === selectedKey) ?? null;
  // "IELTS Reading" for a section test, "IELTS" for the full test
  const testTitle =
    selected && selected.key !== FULL_TEST ? `${exam.shortName} ${selected.name}` : exam.shortName;
  const [candidate, setCandidate] = useState<OnlineTestCandidate>({
    fullName: "",
    phone: "",
    email: "",
  });
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [consent, setConsent] = useState(false);
  // One id per registration, kept across retries so the server never saves it twice
  const submissionId = useRef("");
  const [paper, setPaper] = useState<GeneratedPaper | null>(null);
  /** The test `paper` was drawn for. */
  const paperScope = useRef<string | null>(null);
  const [comingSoonMessage, setComingSoonMessage] = useState(COMING_SOON_MESSAGE);
  const [result, setResult] = useState<TestResult | null>(null);

  /** Draws a paper for the chosen test; null when it is coming soon. */
  const drawPaper = async (scope: string): Promise<GeneratedPaper | null> => {
    const res = await fetch("/api/test-prep/paper", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ examSlug: exam.slug, scope }),
    });
    const data = (await res.json()) as PaperResponse & { error?: string };
    if (!res.ok) {
      throw new Error(data.error || "Could not prepare your paper. Please try again.");
    }
    if ("comingSoon" in data) {
      setComingSoonMessage(data.message);
      setStage("coming-soon");
      return null;
    }
    // Never open the test on a reply that isn't a complete paper
    if (
      typeof data.paperId !== "string" ||
      !Array.isArray(data.groups) ||
      !Array.isArray(data.questions) ||
      data.questions.length === 0
    ) {
      throw new Error("Could not prepare your paper. Please refresh the page and try again.");
    }
    return data;
  };

  const submitTest = useCallback(
    async (answers: PaperAnswers) => {
      if (!paper) return;
      setSubmitting(true);
      setError(null);
      try {
        const res = await fetch("/api/test-prep/grade", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            examSlug: exam.slug,
            paperId: paper.paperId,
            candidate: {
              fullName: candidate.fullName.trim(),
              phone: candidate.phone,
              email: candidate.email.trim(),
            },
            answers: paper.questions.map((q) => {
              const answer = answers[q.id];
              return typeof answer === "number"
                ? { questionId: q.id, selectedIndex: answer }
                : { questionId: q.id, text: answer ?? null };
            }),
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Could not submit your test. Please try again.");
        }
        setResult(data as TestResult);
        setStage("result");
        window.scrollTo({ top: 0 });
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not submit your test. Please try again.");
      } finally {
        setSubmitting(false);
      }
    },
    [paper, exam.slug, candidate],
  );

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const validationError = validate(candidate);
    if (validationError) {
      setError(validationError);
      return;
    }
    if (!consent) {
      setError("Please accept the consent to continue.");
      return;
    }
    if (!selected?.available) {
      setError("Please choose a test to take.");
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      // Check the paper format and draw the paper first: if the test isn't ready, say
      // "coming soon" instead of registering the student for a test that can't start.
      // A paper drawn on an earlier try (when saving the details failed) is reused if it
      // is for the same test.
      const drawn =
        paper && paperScope.current === selected.key ? paper : await drawPaper(selected.key);
      if (!drawn) return;
      paperScope.current = selected.key;
      setPaper(drawn);

      submissionId.current ||= newSubmissionId();
      const res = await fetch("/api/leads/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          consent,
          submissionId: submissionId.current,
          formSource: "test-prep-registration",
          fullName: candidate.fullName.trim(),
          phone: candidate.phone,
          email: candidate.email.trim(),
          // The form asks no program or destination: record only the exam taken
          testPrepExam: exam.slug,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Registration failed. Please try again.");
      }

      try {
        sessionStorage.setItem(
          `online-test:${exam.slug}:candidate`,
          JSON.stringify(candidate),
        );
      } catch {
        // Storage can be unavailable (private mode); the in-memory state is enough.
      }

      setStage("test");
      window.scrollTo({ top: 0 });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  if (stage === "result" && result) {
    return (
      <OnlineTestResult
        examShortName={testTitle}
        candidateName={candidate.fullName}
        result={result}
      />
    );
  }

  if (stage === "test" && paper) {
    return (
      <OnlineTestPaper
        examShortName={testTitle}
        paper={paper}
        submitting={submitting}
        error={error}
        onSubmit={submitTest}
      />
    );
  }

  if (stage === "coming-soon") {
    return (
      <div
        role="status"
        className="mx-auto max-w-xl rounded-3xl border border-[#D9CFB8]/80 bg-white p-8 text-center shadow-sm"
      >
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#D89A3E]/15">
          <Clock className="h-6 w-6 text-[#D89A3E]" />
        </span>
        <p className="mt-4 text-[11px] font-bold uppercase tracking-wider text-[#D89A3E]">
          Coming Soon
        </p>
        <h1 className="mt-1 font-display text-xl font-bold text-[#103B47]">
          {anyAvailable ? testTitle : exam.shortName} Online Test
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-500">{comingSoonMessage}</p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          {anyAvailable && (
            <button
              type="button"
              onClick={() => {
                setError(null);
                setStage("register");
              }}
              className="inline-flex min-h-[44px] items-center rounded-xl border border-[#D9CFB8] px-5 py-2 text-sm font-bold text-[#103B47] hover:bg-[#FDFCF7]"
            >
              Choose another test
            </button>
          )}
          <Link
            href={`/test-prep/${exam.slug}`}
            className="inline-flex min-h-[44px] items-center rounded-xl bg-[#D89A3E] px-5 py-2 text-sm font-bold text-ink-950"
          >
            Back to {exam.shortName} Guide
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl rounded-3xl border border-[#D9CFB8]/80 bg-white p-6 sm:p-8 shadow-sm">
      <span className="text-[11px] font-bold uppercase tracking-wider text-[#D89A3E]">
        Free Online Mock Test
      </span>
      <h1 className="mt-2 font-display text-2xl font-bold text-[#103B47]">
        {exam.name} Online Test
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-ink-500">
        Choose a section or the full test, then fill in your details to start. Your paper is
        generated as soon as you submit.
      </p>

      {exam.instructions && (
        <div className="mt-4 whitespace-pre-line rounded-2xl border border-[#D9CFB8]/70 bg-[#FDFCF7] p-4 text-xs leading-relaxed text-ink-600">
          {exam.instructions}
        </div>
      )}

      <fieldset className="mt-5">
        <legend className="text-xs font-bold text-ink-700">Choose your test</legend>
        <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {exam.tests.map((test) => {
            const isSelected = test.key === selectedKey;
            return (
              <label
                key={test.key}
                className={`flex min-h-[44px] items-start gap-3 rounded-2xl border px-4 py-3 transition ${
                  !test.available
                    ? "cursor-not-allowed border-[#D9CFB8]/50 bg-ink-50/60 opacity-70"
                    : isSelected
                      ? "cursor-pointer border-[#D89A3E] bg-[#D89A3E]/10 ring-2 ring-[#D89A3E]/20"
                      : "cursor-pointer border-[#D9CFB8] bg-[#FDFCF7] hover:border-[#D89A3E]/60"
                }`}
              >
                <input
                  type="radio"
                  name="ot-test"
                  value={test.key}
                  checked={isSelected}
                  disabled={!test.available || submitting}
                  onChange={() => setSelectedKey(test.key)}
                  className="mt-0.5 accent-[#D89A3E]"
                />
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-[#103B47]">{test.name}</span>
                  <span className="block text-[11px] text-ink-500">
                    {test.available ? testSummary(test) : "Coming soon"}
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
        <div>
          <label htmlFor="ot-name" className="text-xs font-bold text-ink-700">
            Full Name
          </label>
          <div className="relative mt-1">
            <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
            <input
              id="ot-name"
              type="text"
              autoComplete="name"
              required
              value={candidate.fullName}
              onChange={(e) => setCandidate({ ...candidate, fullName: e.target.value })}
              placeholder="e.g. Priya Sharma"
              className="w-full min-h-[44px] rounded-xl border border-[#D9CFB8] bg-[#FDFCF7] py-2.5 pl-10 pr-3 text-sm text-ink-900 outline-none focus:border-[#D89A3E] focus:ring-2 focus:ring-[#D89A3E]/20"
            />
          </div>
        </div>

        <div>
          <label htmlFor="ot-phone" className="text-xs font-bold text-ink-700">
            Mobile Number
          </label>
          <div className="relative mt-1">
            <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
            <input
              id="ot-phone"
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              required
              maxLength={10}
              value={candidate.phone}
              onChange={(e) =>
                setCandidate({ ...candidate, phone: e.target.value.replace(/\D/g, "").slice(0, 10) })
              }
              placeholder="10-digit mobile number"
              className="w-full min-h-[44px] rounded-xl border border-[#D9CFB8] bg-[#FDFCF7] py-2.5 pl-10 pr-3 text-sm text-ink-900 outline-none focus:border-[#D89A3E] focus:ring-2 focus:ring-[#D89A3E]/20"
            />
          </div>
        </div>

        <div>
          <label htmlFor="ot-email" className="text-xs font-bold text-ink-700">
            Email ID
          </label>
          <div className="relative mt-1">
            <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
            <input
              id="ot-email"
              type="email"
              autoComplete="email"
              required
              value={candidate.email}
              onChange={(e) => setCandidate({ ...candidate, email: e.target.value })}
              placeholder="you@example.com"
              className="w-full min-h-[44px] rounded-xl border border-[#D9CFB8] bg-[#FDFCF7] py-2.5 pl-10 pr-3 text-sm text-ink-900 outline-none focus:border-[#D89A3E] focus:ring-2 focus:ring-[#D89A3E]/20"
            />
          </div>
          <p className="mt-1 text-[11px] text-ink-400">
            We&apos;ll email your test results to this address.
          </p>
        </div>

        <LeadConsentCheckbox
          notice={LEAD_NOTICE}
          checked={consent}
          onChange={setConsent}
        />

        {error && (
          <p role="alert" className="rounded-xl bg-copper-50 px-3 py-2 text-xs font-semibold text-copper-600">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full min-h-[44px] rounded-xl bg-[#D89A3E] py-3 text-sm font-bold text-ink-950 shadow-md hover:bg-[#EBC783] transition flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed disabled:opacity-70"
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Preparing your paper…</span>
            </>
          ) : (
            <>
              <span>Start My {testTitle} Test</span>
              <ArrowRight className="h-4 w-4" />
            </>
          )}
        </button>

        <div className="flex items-center gap-2 text-[11px] text-ink-400">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-sage-600" />
          <span>Your details are kept private and DPDP Act 2023 compliant.</span>
        </div>
      </form>
    </div>
  );
}
