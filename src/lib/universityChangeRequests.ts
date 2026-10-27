// Requests from a university to change details it can't edit itself
// (`university_change_requests`, migrations 0032 and 0036). Client-safe.
import { z } from "zod";

export type ChangeRequestField =
  | "name"
  | "city"
  | "country"
  | "living_costs"
  | "other";
export type ChangeRequestStatus = "pending" | "approved" | "rejected";

// Choices in the general Change Requests form. Living costs are suggested
// from the Living Costs tab, which asks for the figures themselves.
export const CHANGE_REQUEST_FIELDS: { value: ChangeRequestField; label: string }[] = [
  { value: "name", label: "University Name" },
  { value: "city", label: "City" },
  { value: "country", label: "Country" },
  { value: "other", label: "Something Else" },
];

export const CHANGE_REQUEST_FIELD_LABELS: Record<ChangeRequestField, string> = {
  name: "University Name",
  city: "City",
  country: "Country",
  living_costs: "Living Costs",
  other: "Something Else",
};

export const CHANGE_REQUEST_STATUS_LABELS: Record<ChangeRequestStatus, string> = {
  pending: "Pending Review",
  approved: "Approved",
  rejected: "Not Approved",
};

/** Monthly living costs (INR) a university suggests for its city. */
export interface LivingCostsSuggestion {
  accommodationMonthly: number | null;
  foodMonthly: number | null;
  transportMonthly: number | null;
  miscMonthly: number | null;
}

export const LIVING_COST_FIELDS: {
  key: keyof LivingCostsSuggestion;
  label: string;
  column: string; // cities column the figure is written to
}[] = [
  { key: "accommodationMonthly", label: "Accommodation", column: "monthly_accommodation_cost" },
  { key: "foodMonthly", label: "Food & Groceries", column: "monthly_food_groceries_cost" },
  { key: "transportMonthly", label: "Transport", column: "monthly_public_transport_cost" },
  { key: "miscMonthly", label: "Miscellaneous", column: "miscellaneous" },
];

/** "Accommodation ₹65,000/month; Food & Groceries ₹20,000/month" */
export function describeLivingCosts(costs: Partial<LivingCostsSuggestion>): string {
  const parts = LIVING_COST_FIELDS.filter(
    (f) => costs[f.key] !== null && costs[f.key] !== undefined,
  ).map(
    (f) => `${f.label} ₹${Number(costs[f.key]).toLocaleString("en-IN")}/month`,
  );
  return parts.length ? parts.join("; ") : "Not set";
}

export interface UniversityChangeRequest {
  id: string;
  universityId: string;
  universityName: string | null;
  universitySlug: string | null;
  field: ChangeRequestField;
  currentValue: string | null;
  requestedValue: string;
  reason: string | null;
  status: ChangeRequestStatus;
  adminNote: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export const CHANGE_REQUEST_SELECT = "*, universities(name, slug)";

export function mapChangeRequest(r: any): UniversityChangeRequest {
  return {
    id: r.id,
    universityId: r.university_id,
    universityName: r.universities?.name ?? null,
    universitySlug: r.universities?.slug ?? null,
    field: r.field,
    currentValue: r.current_value ?? null,
    requestedValue: r.requested_value,
    reason: r.reason ?? null,
    status: r.status,
    adminNote: r.admin_note ?? null,
    reviewedAt: r.reviewed_at ?? null,
    createdAt: r.created_at,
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

const monthlyCost = z
  .number()
  .int("Costs must be whole rupees")
  .min(0, "Costs can't be negative")
  .max(10_000_000)
  .nullable()
  .default(null);

export const changeRequestInputSchema = z
  .object({
    field: z.enum(["name", "city", "country", "living_costs", "other"]),
    // Built by the server for living costs
    requestedValue: z
      .string()
      .trim()
      .max(500, "Keep the new value under 500 characters")
      .default(""),
    reason: optionalText(1000),
    livingCosts: z
      .object({
        accommodationMonthly: monthlyCost,
        foodMonthly: monthlyCost,
        transportMonthly: monthlyCost,
        miscMonthly: monthlyCost,
      })
      .optional(),
  })
  .superRefine((v, ctx) => {
    if (v.field === "living_costs") {
      const c = v.livingCosts;
      if (!c || Object.values(c).every((x) => x === null)) {
        ctx.addIssue({ code: "custom", message: "Enter at least one cost" });
      }
    } else if (!v.requestedValue) {
      ctx.addIssue({ code: "custom", message: "Enter the new value" });
    }
  });
