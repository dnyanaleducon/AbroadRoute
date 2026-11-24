import type { Country } from "@/types";

// Brand Guidelines §10: the Anchor Six (USA, UK, Canada, Australia, Ireland,
// New Zealand) always appear first in destination lists, in this order.
// Everything else follows by strategic tier (1 → 2 → 3), then name.
const ANCHOR_SIX_ORDER: Record<string, number> = {
  US: 0,
  GB: 1,
  UK: 1,
  CA: 2,
  AU: 3,
  IE: 4,
  NZ: 5,
};

export function sortCountriesForDisplay<T extends Pick<Country, "code" | "tier" | "name">>(
  list: T[],
): T[] {
  const anchorRank = (c: T) =>
    ANCHOR_SIX_ORDER[(c.code || "").toUpperCase()] ?? 99;
  const tierRank = (c: T) => Number(String(c.tier ?? "").match(/[123]/)?.[0] ?? 9);
  return [...list].sort(
    (a, b) =>
      anchorRank(a) - anchorRank(b) ||
      tierRank(a) - tierRank(b) ||
      (a.name || "").localeCompare(b.name || ""),
  );
}
