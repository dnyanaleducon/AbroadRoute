import { z } from "zod";

// Admin view and save request of a `cities` row (migration 0013).
// Client-safe: types, validation and the row mapper.

export interface AdminCity {
  id: string;
  countryId: string;
  name: string;
  stateRegion: string | null;
  overview: string | null;
  avgLivingCostINR: string | null;
  imageUrl: string | null;
  // INR / month; null = not set
  monthlyAccommodationCost: number | null;
  monthlyFoodGroceriesCost: number | null;
  monthlyPublicTransportCost: number | null;
  miscellaneous: number | null;
  costBufferPercentage: number | null; // % on top of living costs
  isActive: boolean;
  updatedAt: string | null;
}

const num = (v: unknown) =>
  v === null || v === undefined || v === "" ? null : Number(v);

export function mapAdminCity(r: any): AdminCity {
  return {
    id: r.id,
    countryId: r.country_id,
    name: r.name,
    stateRegion: r.state_region ?? null,
    overview: r.overview ?? null,
    avgLivingCostINR: r.avg_living_cost_inr ?? null,
    imageUrl: r.image_url ?? null,
    monthlyAccommodationCost: num(r.monthly_accommodation_cost),
    monthlyFoodGroceriesCost: num(r.monthly_food_groceries_cost),
    monthlyPublicTransportCost: num(r.monthly_public_transport_cost),
    miscellaneous: num(r.miscellaneous),
    costBufferPercentage: num(r.cost_buffer_percentage),
    isActive: r.is_active !== false,
    updatedAt: r.updated_at ?? null,
  };
}

/** "Atlanta, GA" → "atlanta-ga" (same rule the claims flow uses for new cities) */
export const slugifyCity = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

// Optional fields: not sent = keep the stored value; null or "" = clear it
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .optional()
    .transform((v) => (v === undefined ? undefined : v ? v : null));

const monthlyCost = z
  .number()
  .int("Costs must be whole rupees")
  .min(0)
  .max(10_000_000)
  .nullable()
  .optional();

/**
 * Body of POST /api/admin/cities. With `id`, updates that city; without,
 * updates the country's city of the same name, or adds a new one.
 */
export const citySaveSchema = z.object({
  id: z
    .string()
    .trim()
    .max(128)
    .regex(/^[a-z0-9-]*$/, "City ID may only use lowercase letters, digits and dashes")
    .optional()
    .transform((v) => (v ? v : undefined)),
  countryId: z.string().trim().min(1, "Country is required").max(32),
  name: z.string().trim().min(1, "City name is required").max(128),
  stateRegion: optionalText(128),
  overview: optionalText(5000),
  avgLivingCostINR: optionalText(64),
  imageUrl: optionalText(2048).refine(
    (v) => !v || /^https?:\/\/\S+$/i.test(v),
    "Image URL must start with https://",
  ),
  monthlyAccommodationCost: monthlyCost,
  monthlyFoodGroceriesCost: monthlyCost,
  monthlyPublicTransportCost: monthlyCost,
  miscellaneous: monthlyCost,
  costBufferPercentage: z.number().int().min(0).max(100).nullable().optional(),
  isActive: z.boolean().optional(),
});

export type CitySaveInput = z.infer<typeof citySaveSchema>;

/** Columns to write: only the fields that were sent */
export function toCityColumns(c: CitySaveInput): Record<string, unknown> {
  const map: Record<string, unknown> = {
    country_id: c.countryId,
    name: c.name,
    state_region: c.stateRegion,
    overview: c.overview,
    avg_living_cost_inr: c.avgLivingCostINR,
    image_url: c.imageUrl,
    monthly_accommodation_cost: c.monthlyAccommodationCost,
    monthly_food_groceries_cost: c.monthlyFoodGroceriesCost,
    monthly_public_transport_cost: c.monthlyPublicTransportCost,
    miscellaneous: c.miscellaneous,
    cost_buffer_percentage: c.costBufferPercentage,
    is_active: c.isActive,
  };
  return Object.fromEntries(Object.entries(map).filter(([, v]) => v !== undefined));
}
