// Saves parsed rows through the admin APIs. Browser-only.

import { getAuthHeaders } from "@/lib/supabase/client";
import { mergeRefs, toImportRefs, type ImportRefs, type ImportSpec } from "./specs";
import type { ParsedRow } from "./workbook";

const usesType = (specs: ImportSpec[], ...types: string[]) =>
  specs.some((s) => s.columns.some((c) => types.includes(c.type)));

/**
 * Countries, programs and universities the specs refer to, loaded when the
 * page doesn't have them (its lists load once at sign-in and can come back
 * empty). Without them every value would be reported as unknown, so a list
 * that still can't be loaded stops here with a clear message.
 */
async function withCoreLists(specs: ImportSpec[], base: ImportRefs): Promise<ImportRefs> {
  const need = {
    countries: usesType(specs, "country") && base.countries.length === 0,
    programs: usesType(specs, "program") && base.programs.length === 0,
    universities: usesType(specs, "university", "university-or-new") && base.universities.length === 0,
  };
  if (!need.countries && !need.programs && !need.universities) return base;

  const live = await import("@/lib/supabase/dataFetchers");
  const [countries, programs, universities] = await Promise.all([
    need.countries ? live.fetchLiveCountries() : undefined,
    need.programs ? live.fetchLivePrograms() : undefined,
    need.universities ? live.fetchLiveUniversities() : undefined,
  ]);
  const fresh = toImportRefs({ countries, programs, universities });
  const refs: ImportRefs = {
    ...base,
    countries: need.countries ? fresh.countries : base.countries,
    programs: need.programs ? fresh.programs : base.programs,
    universities: need.universities ? fresh.universities : base.universities,
  };

  const missing = [
    need.countries && refs.countries.length === 0 && "countries",
    need.programs && refs.programs.length === 0 && "programs",
    need.universities && refs.universities.length === 0 && "universities",
  ].filter(Boolean);
  if (missing.length) {
    throw new Error(`Could not load the list of ${missing.join(" and ")} from the site. Reload the page and try again.`);
  }
  return refs;
}

/**
 * The page's lists (loaded again if missing) plus the extra lists the
 * specs need (cities, settings, existing categories), each loaded once.
 */
export async function resolveRefs(specs: ImportSpec[], base: ImportRefs): Promise<ImportRefs> {
  const core = await withCoreLists(specs, base);
  const loaders = [...new Set(specs.map((s) => s.loadRefs).filter((l) => l !== undefined))];
  if (loaders.length === 0) return core;
  const headers = await getAuthHeaders();
  const extras = await Promise.all(loaders.map((load) => load(headers)));
  return extras.reduce<ImportRefs>((refs, extra) => mergeRefs(refs, extra), core);
}

export interface RowResult {
  rowNumber: number;
  ok: boolean;
  message?: string;
}

const CONCURRENCY = 4;

/**
 * Saves each row through the spec's request, a few at a time. Rows with
 * errors are not sent. Results come back in row order.
 */
export async function importRows(
  spec: ImportSpec,
  rows: ParsedRow[],
  onProgress?: () => void,
): Promise<RowResult[]> {
  const valid = rows.filter((r) => r.errors.length === 0);
  if (valid.length === 0) return [];

  const existing = spec.loadExisting ? await spec.loadExisting(await getAuthHeaders()) : undefined;
  const out: RowResult[] = [];
  let next = 0;

  const saveRow = async (row: ParsedRow): Promise<RowResult> => {
    const request = spec.toRequest(row.values, existing);
    if ("error" in request) return { rowNumber: row.rowNumber, ok: false, message: request.error };
    try {
      const res = await fetch(request.url, {
        method: request.method,
        headers: { "Content-Type": "application/json", ...(await getAuthHeaders()) },
        body: JSON.stringify(request.body),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.success === false) {
        return { rowNumber: row.rowNumber, ok: false, message: json.error || `Failed (${res.status})` };
      }
      return { rowNumber: row.rowNumber, ok: true };
    } catch {
      return { rowNumber: row.rowNumber, ok: false, message: "Network error" };
    }
  };

  const worker = async () => {
    while (next < valid.length) {
      const row = valid[next++];
      out.push(await saveRow(row));
      onProgress?.();
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, valid.length) }, worker));
  return out.sort((a, b) => a.rowNumber - b.rowNumber);
}
