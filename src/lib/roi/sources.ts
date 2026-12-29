/**
 * Research source registry for the EMBA ROI calculator.
 *
 * The single maintained list of every external source the calculator cites.
 * Rule: a survey observation is not proof that the degree caused a salary
 * change, and no figure below is an India-specific forecast. Only EMBAC's
 * 17.5% is attached to a number in the UI (the optional uplift preset);
 * GMAC and FT are contextual references and must never be shown beside a
 * computed return.
 *
 * Update `lastReviewed` whenever a source is re-checked against its URL.
 */

export interface ResearchSource {
  id: "embac-2025" | "gmac-crs-2026" | "ft-emba-2026";
  organisation: string;
  study: string;
  year: number;
  url: string;
  /** Finding as verified on the source page (wording kept close to the source). */
  verifiedFinding: string;
  /** Population / scope limits that must be shown to users. */
  limitations: string;
  /** How the calculator is allowed to use this source. */
  permittedUse: string;
  /** ISO date this entry was last checked against the source URL. */
  lastReviewed: string;
  /** Verification status of the finding at lastReviewed. */
  verification: "verified" | "partially_verified" | "not_verified";
  verificationNote?: string;
}

export const RESEARCH_SOURCES: ResearchSource[] = [
  {
    id: "embac-2025",
    organisation: "Executive MBA Council (EMBAC)",
    study: "2025 EMBAC Student Exit Survey (reported in “Research in Context”)",
    year: 2025,
    url: "https://embac.org/research-in-context.html",
    verifiedFinding:
      "EMBA graduates reported an average 17.5% salary increase between programme start and completion (average $192,644 at start to $226,428 by the end). 40% of students who completed the survey received a promotion during the programme.",
    limitations:
      "724 students from 25 EMBA programmes, plus 476 students from 17 MBA and specialised master’s programmes, primarily based in the United States. A self-reported survey observation: not a causal estimate of the EMBA’s financial benefit and not an India-specific prediction.",
    permittedUse:
      "Optional illustrative salary-uplift preset (+17.5%), always labelled and qualified. The promotion figure is context only and is never modelled as a personal probability.",
    lastReviewed: "2026-12-17",
    verification: "verified",
  },
  {
    id: "gmac-crs-2026",
    organisation: "Graduate Management Admission Council (GMAC)",
    study: "2026 Corporate Recruiters Survey Report",
    year: 2026,
    url: "https://www.gmac.com/market-intelligence-and-research/research-library/employment-outlook/2026-corporate-recruiters-survey-report",
    verifiedFinding:
      "Based on responses from more than 620 corporate recruiters and hiring managers worldwide (fielded January–May 2026); examines skill demand, hiring, compensation and perceptions of MBA and business master’s graduates.",
    limitations:
      "Covers employer demand for MBA and business master’s graduates in general. It is not EMBA-specific and does not measure individual salary uplift.",
    permittedUse:
      "Contextual reference only. Not used as a multiplier or attached to any calculated number.",
    lastReviewed: "2026-12-17",
    verification: "partially_verified",
    verificationNote:
      "The public abstract states “more than 620” respondents; the blueprint’s exact figures (621 respondents, 39 countries) were not visible on the abstract page and are not displayed.",
  },
  {
    id: "ft-emba-2026",
    organisation: "Financial Times",
    study: "Executive MBA Ranking 2026: methodology",
    year: 2026,
    url: "https://www.ft.com/content/f6ea4ba8-de0d-4b30-8a36-e71b49bf3024",
    verifiedFinding:
      "Ranks participating programmes using alumni salary, salary increase and career metrics, with salaries adjusted for purchasing-power parity (PPP).",
    limitations:
      "Programme-level alumni data for ranked schools only. PPP-adjusted figures are not INR salaries and are not suitable as personal inputs. Ranking tables are proprietary and are not reproduced.",
    permittedUse:
      "Methodology context only. No FT data is used in any calculation.",
    lastReviewed: "2026-12-17",
    verification: "not_verified",
    verificationNote:
      "The FT page is paywalled and could not be retrieved automatically on the review date; description taken from the blueprint. Re-check the wording before production publication.",
  },
];

export function getSource(id: ResearchSource["id"]): ResearchSource {
  const s = RESEARCH_SOURCES.find((x) => x.id === id);
  if (!s) throw new Error(`Unknown research source: ${id}`);
  return s;
}

/** The blueprint this methodology implements (internal reference). */
export const METHODOLOGY_REFERENCE =
  "Abroadroute EMBA ROI Calculator Implementation Blueprint v1.0 (14 December 2026)";
