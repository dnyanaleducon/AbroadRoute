import { z } from "zod";

// Courses a university proposes from its portal (`university_courses`).
// Client-safe: types, labels, validation and the row mapper.

export type CourseStatus = "pending" | "approved" | "rejected";

export const COURSE_LEVELS = [
  "Bachelor's",
  "Master's",
  "PhD / Doctorate",
  "Diploma",
  "Certificate",
  "Foundation",
] as const;

export const COURSE_STATUS_LABELS: Record<CourseStatus, string> = {
  pending: "Pending review",
  approved: "Live",
  rejected: "Rejected",
};

export interface UniversityCourse {
  id: string;
  universityId: string;
  universityName: string | null;
  programId: string | null;
  programName: string | null;
  name: string;
  level: string | null;
  duration: string | null;
  yearlyTuitionINR: number | null;
  disciplines: string[];
  description: string | null;
  status: CourseStatus;
  adminNote: string | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export const COURSE_SELECT = "*, programs(name), universities(name)";

export function mapCourse(r: any): UniversityCourse {
  return {
    id: r.id,
    universityId: r.university_id,
    universityName: r.universities?.name ?? null,
    programId: r.program_id ?? null,
    programName: r.programs?.name ?? null,
    name: r.name,
    level: r.level ?? null,
    duration: r.duration ?? null,
    yearlyTuitionINR:
      r.yearly_tuition_inr === null || r.yearly_tuition_inr === undefined
        ? null
        : Number(r.yearly_tuition_inr),
    disciplines: Array.isArray(r.disciplines) ? r.disciplines : [],
    description: r.description ?? null,
    status: r.status,
    adminNote: r.admin_note ?? null,
    reviewedAt: r.reviewed_at ?? null,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .default(null)
    .transform((v) => (v ? v : null));

/** Body of the portal create/update course requests (camelCase). */
export const courseInputSchema = z.object({
  name: z.string().trim().min(1, "Course name is required").max(255),
  programId: optionalText(32),
  level: optionalText(32),
  duration: optionalText(32),
  yearlyTuitionINR: z
    .number()
    .int("Yearly tuition must be a whole number of rupees")
    .min(0)
    .max(100000000)
    .nullable()
    .default(null),
  disciplines: z
    .array(z.string().trim().min(1).max(128))
    .max(50)
    .default([])
    .transform((list) => [...new Set(list)]),
  description: optionalText(2000),
});

export type CourseInput = z.infer<typeof courseInputSchema>;

/** Body of the admin add-course request: a course for any university */
export const adminCourseInputSchema = courseInputSchema.extend({
  universityId: z.string().uuid("Choose a university"),
});

export function toCourseRow(c: CourseInput) {
  return {
    name: c.name,
    program_id: c.programId,
    level: c.level,
    duration: c.duration,
    yearly_tuition_inr: c.yearlyTuitionINR,
    disciplines: c.disciplines,
    description: c.description,
  };
}
