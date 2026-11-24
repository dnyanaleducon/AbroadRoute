import React from "react";
import Link from "next/link";
import { CONSENT_LINKS, type ConsentNotice } from "@/lib/consent/notices";

// Longest phrase first, so "Terms and Conditions" wins over "Terms"
const PHRASES = Object.keys(CONSENT_LINKS).sort((a, b) => b.length - a.length);
const SPLIT = new RegExp(
  `(${PHRASES.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`,
);

/**
 * A consent notice's wording exactly as recorded (src/lib/consent/notices.ts), with its policy
 * names linked. `university` fills the {university} placeholder of a claim declaration.
 */
export function ConsentText({
  notice,
  university,
  linkClassName = "font-medium text-[#103B47] underline underline-offset-2 hover:text-[#1D5A6C]",
}: {
  notice: ConsentNotice;
  university?: string;
  linkClassName?: string;
}) {
  const [before, after] = notice.text.split("{university}");
  const render = (text: string) =>
    text.split(SPLIT).map((part, i) =>
      CONSENT_LINKS[part] ? (
        <Link
          key={i}
          href={CONSENT_LINKS[part]}
          target="_blank"
          rel="noopener"
          className={linkClassName}
          onClick={(e) => e.stopPropagation()}
        >
          {part}
        </Link>
      ) : (
        <React.Fragment key={i}>{part}</React.Fragment>
      ),
    );

  if (after === undefined) return <>{render(notice.text)}</>;
  return (
    <>
      {render(before)}
      <strong>{university || "this university"}</strong>
      {render(after)}
    </>
  );
}

/** The standard required lead-form consent checkbox. */
export function LeadConsentCheckbox({
  notice,
  checked,
  onChange,
  tone = "light",
}: {
  notice: ConsentNotice;
  checked: boolean;
  onChange: (checked: boolean) => void;
  tone?: "light" | "dark";
}) {
  const dark = tone === "dark";
  return (
    <label
      className={`flex cursor-pointer select-none items-start gap-2 text-[11px] leading-snug ${
        dark ? "text-[#FDFCF7]/80" : "text-[#6B6B6B]"
      }`}
    >
      <input
        type="checkbox"
        required
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-[#D9CFB8] accent-[#1D5A6C]"
      />
      <span>
        <ConsentText
          notice={notice}
          linkClassName={
            dark
              ? "font-medium text-[#EBC783] underline underline-offset-2"
              : undefined
          }
        />{" "}
        <span className="font-bold text-copper-500">*</span>
      </span>
    </label>
  );
}
