import React from "react";
import Link from "next/link";

/**
 * Site logo: the compass-a symbol beside the "AbroadRoute" wordmark set in
 * type: "Abroad" in Fraunces semibold, "Route" in Instrument Serif italic
 * (Saffron Gold). This typeset wordmark is a deliberate product choice and
 * replaces the guideline's image wordmark on the site; keep its fonts.
 * The symbol is the approved file, trimmed (/public/brand/web).
 *
 *  - symbol    → the symbol alone
 *  - wordmark  → symbol + typeset wordmark (header, footer, page bars)
 *  - full      → same, with the "Study Abroad Simplified" tagline
 */
interface BrandLogoProps {
  variant?: "wordmark" | "full" | "symbol";
  theme?: "light" | "dark";
  size?: "sm" | "md" | "lg" | "xl";
  /** Adds the tagline under the wordmark (same as variant="full"). */
  showTagline?: boolean;
  className?: string;
  href?: string | null;
}

const ICON_SIZES = { sm: 28, md: 34, lg: 42, xl: 52 } as const;
const TEXT_SIZES = {
  sm: "text-base",
  md: "text-lg",
  lg: "text-xl",
  xl: "text-2xl",
} as const;

export function BrandLogo({
  variant = "wordmark",
  theme = "light",
  size = "md",
  showTagline = false,
  className = "",
  href = "/",
}: BrandLogoProps) {
  const isDark = theme === "dark";
  const iconDim = ICON_SIZES[size] ?? ICON_SIZES.md;
  const withTagline = showTagline || variant === "full";

  const symbol = (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/brand/web/logo-symbol-${theme}.png`}
      alt={variant === "symbol" ? "AbroadRoute" : ""}
      width={iconDim}
      height={iconDim}
      className="shrink-0 object-contain"
      style={{ height: iconDim, width: "auto" }}
      draggable={false}
    />
  );

  const content =
    variant === "symbol" ? (
      <span className={`inline-flex select-none items-center ${href ? "" : className}`}>
        {symbol}
      </span>
    ) : (
      <span
        className={`inline-flex select-none items-center gap-3 ${href ? "" : className}`}
      >
        {symbol}
        <span className="flex flex-col justify-center leading-none">
          <span
            className={`font-display font-semibold tracking-normal ${TEXT_SIZES[size] ?? TEXT_SIZES.md} ${
              isDark ? "text-white" : "text-[#103B47]"
            }`}
          >
            Abroad
            <span className="font-serif font-normal italic text-[#D89A3E]">
              Route
            </span>
          </span>
          {withTagline && (
            <span className="mt-1 flex items-center gap-1.5">
              <span className="h-px w-2.5 bg-[#D89A3E]" />
              <span className="font-sans text-[9px] font-bold uppercase tracking-[0.18em] text-[#D89A3E]">
                Study Abroad Simplified
              </span>
              <span className="h-px w-2.5 bg-[#D89A3E]" />
            </span>
          )}
        </span>
      </span>
    );

  if (href) {
    return (
      <Link
        href={href}
        aria-label="AbroadRoute home"
        className={`group inline-flex shrink-0 items-center rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D89A3E] ${className}`}
      >
        {content}
      </Link>
    );
  }

  return content;
}

/**
 * §11 · AI signature mark: the ✦ star (Saffron Gold by brand rule).
 * Replaces robot avatars and generic AI sparkles ("a librarian, not a
 * chatbot"). Sizes like a lucide icon via h-/w- classes and inherits the
 * text colour unless `color` is given; filled by design (brand glyph).
 */
export function AIStar({
  className = "h-4 w-4",
  color = "currentColor",
}: {
  className?: string;
  color?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={`inline-block shrink-0 ${className}`}
      fill={color}
    >
      <path d="M12 1.5c.5 5.6 4.9 10 10.5 10.5-5.6.5-10 4.9-10.5 10.5C11.5 16.9 7.1 12.5 1.5 12 7.1 11.5 11.5 7.1 12 1.5Z" />
    </svg>
  );
}

/**
 * §10 · Country strategic tier badge
 * Tier 1 Peacock · Tier 2 Amethyst · Tier 3 Copper.
 */
export function CountryTierBadge({
  tier,
  className = "",
}: {
  tier: string | null | undefined;
  className?: string;
}) {
  if (!tier) return null;
  const n = tier.match(/[123]/)?.[0];
  return (
    <span className={`country-tier-badge ${n ? `tier-${n}` : ""} ${className}`}>
      {tier}
    </span>
  );
}

/**
 * Signature 1: The Horizon Mark
 * A thin Peacock rule broken in the centre by a single Saffron Gold star ✦
 */
export function HorizonMark({
  size = "normal",
  className = "",
  onDark = false,
}: {
  size?: "normal" | "large";
  className?: string;
  /** Use on Peacock / dark grounds so the rule stays visible. */
  onDark?: boolean;
}) {
  const isLarge = size === "large";
  const rule = `h-px flex-1 ${onDark ? "bg-[#A8CDBD]/60" : "bg-[#1D5A6C]"} ${
    isLarge ? "max-w-[160px]" : "max-w-[110px]"
  }`;
  return (
    <div
      className={`my-6 flex w-full select-none items-center justify-center gap-3.5 ${className}`}
      aria-hidden="true"
    >
      <span className={rule} />
      <AIStar color="#D89A3E" className={isLarge ? "h-4 w-4" : "h-3.5 w-3.5"} />
      <span className={rule} />
    </div>
  );
}

/**
 * Signature 2: The Peacock Eye
 * Three rings: Peacock outer, Saffron Gold middle, Amethyst centre.
 * Ornament only; never on utility interfaces (calculators, comparators).
 */
export function PeacockEye({
  size = 14,
  className = "",
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      xmlns="http://www.w3.org/2000/svg"
      className={`inline-block shrink-0 ${className}`}
    >
      <circle cx="24" cy="24" r="22" fill="#1D5A6C" />
      <circle cx="24" cy="24" r="14" fill="#D89A3E" />
      <circle cx="24" cy="24" r="6" fill="#7C6BAE" />
    </svg>
  );
}

/**
 * Signature 3: The Compass Marks
 * Four Saffron Gold L-brackets at the corners of feature content.
 * Never a full border. One or two per screen maximum.
 */
export function CompassAperture({
  children,
  tight = false,
  className = "",
}: {
  children: React.ReactNode;
  tight?: boolean;
  className?: string;
}) {
  const arm = tight ? "h-4 w-4" : "h-6 w-6";
  const corner = `pointer-events-none absolute ${arm} border-[#D89A3E]`;
  return (
    <div className={`relative ${tight ? "p-4" : "p-6"} ${className}`}>
      <span aria-hidden="true" className={`${corner} left-0 top-0 border-l-2 border-t-2`} />
      <span aria-hidden="true" className={`${corner} right-0 top-0 border-r-2 border-t-2`} />
      <span aria-hidden="true" className={`${corner} bottom-0 left-0 border-b-2 border-l-2`} />
      <span aria-hidden="true" className={`${corner} bottom-0 right-0 border-b-2 border-r-2`} />
      {children}
    </div>
  );
}
