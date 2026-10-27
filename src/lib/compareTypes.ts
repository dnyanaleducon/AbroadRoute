// Data for the Compare Universities / Compare Courses tools and the
// university profile page.
// Every field comes straight from the database; null = not provided.
import type { CityLivingCosts } from "@/types";

export interface CompareDeadline {
  intakeTerm: string;
  intakeYear: number;
  roundName: string | null;
  deadlineDate: string;
  isRolling: boolean;
  programId: string | null;
  // Added by the university itself, not a country-wide one
  universitySpecific: boolean;
}

export interface CompareScholarship {
  id: string;
  name: string;
  awardSummary: string | null;
  universitySpecific: boolean;
}

export interface CompareProgramRef {
  id: string;
  name: string;
  level: string | null;
  duration: string | null;
  yearlyTuitionINR: number | null;
  // Disciplines offered within this stream; empty when none chosen
  disciplines: string[];
}

export interface CompareUniversity {
  id: string;
  slug: string;
  name: string;
  city: string | null;
  countryId: string | null;
  countryName: string | null;
  rankingGlobal: number | null;
  rankingNational: number | null;
  tuitionFeeRangeINR: string | null;
  ieltsMinScore: number | null; // overall score, else the section band
  ieltsOverallMinScore: number | null; // universities.ielts_min_score
  ieltsMinBand: number | null; // lowest section band (ielts_min_band)
  toeflMinScore: number | null;
  pteMinScore: number | null;
  duolingoMinScore: number | null;
  greGmatRequired: boolean | null;
  acceptanceRate: number | null;
  intakes: string[];
  postStudyWorkMonths: number | null;
  programs: CompareProgramRef[];
  // Courses the university added that admins approved
  courses: { id: string; name: string }[];
  deadlines: CompareDeadline[]; // upcoming, soonest first
  scholarships: CompareScholarship[]; // university-specific first
  nmcCompliant: boolean | null;
  minPercentage: number | null;
  apsRequired: boolean | null;
  fourYearDegreeRequired: boolean | null;
  maxBacklogs: number | null;
  requirementsSourceUrl: string | null;
  requirementsVerifiedOn: string | null;
  logoUrl: string | null;
  // Profile details the university provides (migration 0034)
  about: string | null;
  websiteUrl: string | null;
  admissionsEmail: string | null;
  admissionsPhone: string | null;
  address: string | null;
  establishedYear: number | null;
  totalStudents: number | null;
  internationalStudentsPct: number | null;
  // Campus details (migration 0037)
  accommodationAvailable: boolean | null;
  campusAreaAcres: number | null;
  onCampusWorkPermitted: boolean | null;
  bannerUrl: string | null;
  claimedStatus: string | null;
  // Monthly living costs of the university's city; null = no city on file
  livingCosts: CityLivingCosts | null;
}

// One program as offered by one university (a `university_programs` row)
export interface CompareCourse {
  id: string;
  programId: string;
  name: string;
  level: string | null;
  universityId: string;
  universitySlug: string;
  universityName: string;
  city: string | null;
  countryId: string | null;
  countryName: string | null;
  duration: string | null;
  yearlyTuitionINR: number | null;
  ieltsMinScore: number | null;
  greGmatRequired: boolean | null;
  postStudyWorkMonths: number | null;
  nextDeadline: CompareDeadline | null;
  roiScore: number | null;
  keyFields: string[];
}
