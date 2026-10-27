// Profile completeness of a university, from data it manages in the
// portal. Client-safe: the portal card and the public page's badge use
// the same score. Weights follow how much each item helps a student
// decide; they add up to 100.
import type { CompareUniversity } from "@/lib/compareTypes";

/** Where the portal sends the university to fix an item. */
export type CompletenessAction =
  | "profile" // the Edit Profile form
  | "programs" // Programs tab (programs and courses)
  | "scholarships"
  | "deadlines";

export interface CompletenessItem {
  key: string;
  label: string;
  points: number;
  done: boolean;
  action: CompletenessAction;
  // Step shown in the "next steps" list: title, why it matters, button
  title: string;
  why: string;
  cta: string;
  // Optional extra: suggested after every other missing item
  suggestLast?: boolean;
}

export interface CompletenessSection {
  name: string;
  total: number;
  earned: number;
  items: CompletenessItem[];
}

export type CompletenessLevel = "Basic" | "Good" | "Complete";

export const COMPLETENESS_LEVELS: { name: CompletenessLevel; min: number }[] = [
  { name: "Basic", min: 0 },
  { name: "Good", min: 40 },
  { name: "Complete", min: 85 },
];

/** Score at which the public "Complete Profile" badge shows. */
export const COMPLETE_PROFILE_MIN = 85;

export interface ProfileCompleteness {
  percent: number;
  level: CompletenessLevel;
  nextLevel: { name: CompletenessLevel; min: number } | null;
  sections: CompletenessSection[];
  /** Missing items, biggest gain first (optional extras last) */
  nextSteps: CompletenessItem[];
}

const has = (v: unknown) =>
  v !== null && v !== undefined && String(v).trim() !== "";

type ItemSpec = Omit<CompletenessItem, "done"> & { done: unknown };

export function computeProfileCompleteness(
  u: CompareUniversity,
): ProfileCompleteness {
  const section = (name: string, specs: ItemSpec[]): CompletenessSection => {
    const items = specs.map((s) => ({ ...s, done: Boolean(s.done) }));
    return {
      name,
      total: items.reduce((sum, i) => sum + i.points, 0),
      earned: items.filter((i) => i.done).reduce((sum, i) => sum + i.points, 0),
      items,
    };
  };

  const englishMinimum = [
    u.ieltsOverallMinScore,
    u.ieltsMinBand,
    u.toeflMinScore,
    u.pteMinScore,
    u.duolingoMinScore,
  ].some(has);
  // Country-wide entries are added by admins, so only the university's own count
  const ownDeadline = u.deadlines.some((d) => d.universitySpecific);
  const ownScholarship = u.scholarships.some((s) => s.universitySpecific);

  const sections = [
    section("Identity", [
      {
        key: "verified", label: "Claim verified", points: 5,
        done: u.claimedStatus === "verified", action: "profile",
        title: "Verify your claim", cta: "View profile",
        why: "Verified universities can manage their own page.",
      },
      {
        key: "logo", label: "Logo", points: 3, done: has(u.logoUrl), action: "profile",
        title: "Add your logo", cta: "Upload logo",
        why: "Your logo appears on your page so students recognise you at a glance.",
      },
      {
        key: "banner", label: "Banner image", points: 3, done: has(u.bannerUrl), action: "profile",
        title: "Add a campus banner", cta: "Upload banner",
        why: "A campus photo at the top of your page makes it feel real to students.",
      },
      {
        key: "about", label: "About the university", points: 4, done: has(u.about), action: "profile",
        title: "Write a short introduction", cta: "Write about",
        why: "Tell students what makes you different, in your own words, at the top of your page.",
      },
    ]),
    section("Programs", [
      {
        key: "program", label: "A program you offer", points: 17,
        done: u.programs.length > 0, action: "programs",
        title: "Add the programs you offer", cta: "Add programs",
        why: "Students search and compare by program. Without one, you don't appear in those results.",
      },
      {
        key: "course", label: "An approved course", points: 5,
        done: u.courses.length > 0, action: "programs", suggestLast: true,
        title: "Add a specific course", cta: "Add a course",
        why: "Named courses show on your page and in Compare Courses once our team approves them.",
      },
    ]),
    section("Admissions", [
      {
        key: "intakes", label: "Intakes", points: 3, done: u.intakes.length > 0, action: "profile",
        title: "Add your intakes", cta: "Add intakes",
        why: "Students plan around intakes. Show when they can start.",
      },
      {
        key: "english", label: "English test minimum", points: 5, done: englishMinimum, action: "profile",
        title: "Add your English test minimum", cta: "Add requirements",
        why: "The Eligibility Checker uses it to tell students if they qualify for you.",
      },
      {
        key: "academic", label: "Minimum academic score", points: 4,
        done: has(u.minPercentage), action: "profile",
        title: "Add your minimum academic score", cta: "Add requirements",
        why: "The Eligibility Checker uses it to tell students if they qualify for you.",
      },
      {
        key: "deadline", label: "Upcoming deadline", points: 6, done: ownDeadline, action: "deadlines",
        title: "Add an upcoming application deadline", cta: "Add a deadline",
        why: "Deadlines appear in students' Deadline Tracker with countdowns, so they apply on time.",
      },
      {
        key: "source", label: "Requirements source link", points: 6,
        done: has(u.requirementsSourceUrl), action: "profile",
        title: "Link your official requirements", cta: "Add link",
        why: "Students trust requirements they can check on your own website.",
      },
    ]),
    section("Costs & Funding", [
      {
        key: "tuition", label: "Tuition fee range", points: 8,
        done: has(u.tuitionFeeRangeINR), action: "profile",
        title: "Add your tuition fee range", cta: "Add fees",
        why: "Cost is one of the first things students check.",
      },
      {
        key: "scholarship", label: "A scholarship", points: 5, done: ownScholarship,
        action: "scholarships", suggestLast: true,
        title: "List your first scholarship", cta: "Add a scholarship",
        why: "Funding is a top question for students. Scholarships show on your page and in scholarship search.",
      },
    ]),
    section("Campus", [
      {
        key: "accommodation", label: "Hostel / accommodation", points: 3,
        done: has(u.accommodationAvailable), action: "profile",
        title: "Say whether you offer accommodation", cta: "Add campus details",
        why: "Where to live is one of the first questions international students ask.",
      },
      {
        key: "campusWork", label: "On-campus work", points: 2,
        done: has(u.onCampusWorkPermitted), action: "profile",
        title: "Say whether students can work on campus", cta: "Add campus details",
        why: "Many students plan to cover part of their living costs with on-campus jobs.",
      },
      {
        key: "campusArea", label: "Campus area", points: 1,
        done: has(u.campusAreaAcres), action: "profile",
        title: "Add your campus size", cta: "Add campus details",
        why: "Shown on your page and in Compare Universities.",
      },
    ]),
    section("Contact", [
      {
        key: "website", label: "Website", points: 4, done: has(u.websiteUrl), action: "profile",
        title: "Add your website", cta: "Add website",
        why: "Students want to read more on your official site.",
      },
      {
        key: "contact", label: "Admissions email or phone", points: 4,
        done: has(u.admissionsEmail) || has(u.admissionsPhone), action: "profile",
        title: "Add an admissions contact", cta: "Add contact",
        why: "Give students a direct way to reach your admissions team.",
      },
      {
        key: "address", label: "Campus address", points: 2, done: has(u.address), action: "profile",
        title: "Add your campus address", cta: "Add address",
        why: "Shown in the Contact card on your page.",
      },
    ]),
    section("Facts", [
      {
        key: "ranking", label: "Ranking", points: 2,
        done: has(u.rankingGlobal) || has(u.rankingNational), action: "profile",
        title: "Add your ranking", cta: "Add ranking",
        why: "Rankings are shown at the top of your page and in Compare Universities.",
      },
      {
        key: "acceptance", label: "Acceptance rate", points: 2,
        done: has(u.acceptanceRate), action: "profile",
        title: "Add your acceptance rate", cta: "Add rate",
        why: "Helps students judge their chances.",
      },
      {
        key: "psw", label: "Post-study work visa", points: 2,
        done: has(u.postStudyWorkMonths), action: "profile",
        title: "Add post-study work visa length", cta: "Add visa info",
        why: "Many students choose where to study by the work visa after graduation.",
      },
      {
        key: "students", label: "Total students", points: 2,
        done: has(u.totalStudents), action: "profile",
        title: "Add your number of students", cta: "Add facts",
        why: "Shown in the About section of your page.",
      },
      {
        key: "international", label: "% international students", points: 2,
        done: has(u.internationalStudentsPct), action: "profile",
        title: "Add your share of international students", cta: "Add facts",
        why: "Students look for a welcoming international community.",
      },
    ]),
  ];

  const percent = Math.min(
    100,
    sections.reduce((sum, s) => sum + s.earned, 0),
  );
  const level = [...COMPLETENESS_LEVELS].reverse().find((l) => percent >= l.min)!.name;
  const nextLevel = COMPLETENESS_LEVELS.find((l) => l.min > percent) ?? null;
  const nextSteps = sections
    .flatMap((s) => s.items)
    .filter((i) => !i.done)
    .sort(
      (a, b) =>
        Number(Boolean(a.suggestLast)) - Number(Boolean(b.suggestLast)) ||
        b.points - a.points,
    );

  return { percent, level, nextLevel, sections, nextSteps };
}
