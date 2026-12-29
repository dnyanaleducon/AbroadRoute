"use client";

import { useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  Upload,
  X,
} from "lucide-react";
import type { Country, Program, University } from "@/types";
import {
  CITIES_SPEC_ID,
  UNIVERSITIES_SPEC_ID,
  loadCityRefs,
  masterImportSpecs,
  mergeRefs,
  slugify,
  toImportRefs,
  type ImportRefs,
} from "@/lib/excelImport/specs";
import type { OpenedWorkbook, ParsedFile, ParsedRow, SheetPlan } from "@/lib/excelImport/workbook";
import type { RowResult } from "@/lib/excelImport/run";
import { RowList } from "@/components/admin/ExcelImportExport";

interface Props {
  countriesList: Country[];
  programsList: Program[];
  universitiesList: University[];
  /** Called after an import saved at least one row, to reload the admin lists */
  onImported?: () => void;
}

interface SheetPreview {
  plan: SheetPlan;
  parsed: ParsedFile;
  missing: boolean; // sheet not in the file
}

interface SheetResult {
  sheetName: string;
  saved: number;
  failed: RowResult[];
  skipped: number; // rows with errors, not sent
  sheetError?: string;
}

const buttonClass =
  "flex items-center justify-center gap-1.5 rounded-xl border border-ink-200 bg-white px-3.5 py-2.5 text-xs font-bold text-ink-700 hover:bg-ink-50 disabled:opacity-60 cursor-pointer shrink-0";

const validCount = (p: ParsedFile) => p.rows.filter((r) => r.errors.length === 0).length;

const okRows = (rows: ParsedRow[]) => rows.filter((r) => r.errors.length === 0);

/** Cities the Cities sheet adds or renames count as known for later sheets */
function withSheetCities(refs: ImportRefs, rows: ParsedRow[]): ImportRefs {
  const cities = [...(refs.cities ?? [])];
  for (const { values } of okRows(rows)) {
    const name = String(values.renameTo || values.name);
    const countryId = String(values.countryId);
    if (!cities.some((c) => c.countryId === countryId && c.name.toLowerCase() === name.toLowerCase())) {
      cities.push({ id: `pending:${slugify(name)}`, name, countryId });
    }
  }
  return { ...refs, cities };
}

/**
 * Universities the Universities sheet adds or renames count as known for
 * later sheets. Placeholder ids: the real ones are read once it is saved.
 */
function withSheetUniversities(refs: ImportRefs, rows: ParsedRow[]): ImportRefs {
  const universities = [...refs.universities];
  const has = (label: string) => universities.some((u) => u.label.toLowerCase() === label.toLowerCase());
  for (const { values } of okRows(rows)) {
    const target = values.university as { slug?: string; newName?: string };
    const renameTo = values.renameTo ? String(values.renameTo) : null;
    if (target.slug) {
      const current = universities.find((u) => u.slug === target.slug);
      if (current && renameTo && !has(renameTo)) universities.push({ ...current, name: renameTo, label: renameTo });
      continue;
    }
    const name = renameTo ?? String(target.newName);
    if (!has(name)) universities.push({ id: `pending:${slugify(name)}`, slug: slugify(name), name, label: name });
  }
  return { ...refs, universities };
}

/**
 * One workbook for every kind of site data: a sheet per admin page. The
 * import checks every sheet first, then saves them in order (countries and
 * cities before universities, universities before their courses), so a
 * sheet can refer to entries added earlier in the same file.
 */
export function MasterExcelImport({
  countriesList,
  programsList,
  universitiesList,
  onImported,
}: Props) {
  const fileInput = useRef<HTMLInputElement>(null);
  const workbookRef = useRef<OpenedWorkbook["workbook"] | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [fileName, setFileName] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [previews, setPreviews] = useState<SheetPreview[]>([]);
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState<{ sheet: string; done: number; total: number } | null>(null);
  const [results, setResults] = useState<SheetResult[] | null>(null);
  // The page's lists plus cities, settings and categories, loaded when needed
  const loadedRefs = useRef<ImportRefs | null>(null);

  const baseRefs = useMemo(
    () =>
      toImportRefs({
        countries: countriesList,
        programs: programsList,
        universities: universitiesList,
      }),
    [countriesList, programsList, universitiesList],
  );

  /** Fresh full lists for building or reading the file */
  const fullRefs = async (): Promise<ImportRefs> => {
    const { resolveRefs } = await import(/* webpackChunkName: "excel-run-v2" */ "@/lib/excelImport/run");
    loadedRefs.current = await resolveRefs(masterImportSpecs(), baseRefs);
    return loadedRefs.current;
  };

  const filled = previews.filter((p) => !p.missing && !p.parsed.empty);
  const readyRows = filled.reduce((n, p) => n + (p.parsed.fileErrors.length ? 0 : validCount(p.parsed)), 0);
  const problemRows = filled.reduce(
    (n, p) => n + p.parsed.rows.filter((r) => r.errors.length > 0).length,
    0,
  );
  const sheetErrors = filled.filter((p) => p.parsed.fileErrors.length > 0);

  const download = async () => {
    setDownloading(true);
    setError(null);
    try {
      const { buildMasterTemplate } = await import(/* webpackChunkName: "excel-workbook-v2" */ "@/lib/excelImport/workbook");
      const blob = await buildMasterTemplate(masterImportSpecs(), await fullRefs());
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "abroadroute-master-data.xlsx";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err: any) {
      setError(err?.message || "Could not build the master file");
    } finally {
      setDownloading(false);
    }
  };

  /** Parses every sheet; cities and universities added by a sheet count as known for later sheets */
  const previewAll = async (workbook: OpenedWorkbook["workbook"]) => {
    const { planMasterSheets, parseSheet } = await import(/* webpackChunkName: "excel-workbook-v2" */ "@/lib/excelImport/workbook");
    let current: ImportRefs = await fullRefs();
    const out: SheetPreview[] = [];
    for (const plan of planMasterSheets(masterImportSpecs())) {
      const ws = workbook.getWorksheet(plan.sheetName);
      if (!ws) {
        out.push({ plan, parsed: { rows: [], fileErrors: [], empty: true }, missing: true });
        continue;
      }
      const parsed = parseSheet(ws, plan.spec, current);
      out.push({ plan, parsed, missing: false });
      if (parsed.fileErrors.length) continue;
      if (plan.spec.id === CITIES_SPEC_ID) current = withSheetCities(current, parsed.rows);
      if (plan.spec.id === UNIVERSITIES_SPEC_ID) current = withSheetUniversities(current, parsed.rows);
    }
    return out;
  };

  const readFile = async (file: File) => {
    setReading(true);
    setError(null);
    try {
      const { openWorkbook, MASTER_TEMPLATE_ID } = await import(/* webpackChunkName: "excel-workbook-v2" */ "@/lib/excelImport/workbook");
      const opened = await openWorkbook(await file.arrayBuffer());
      setFileName(file.name);
      setResults(null);
      setProgress(null);
      if ("error" in opened) {
        setFileError(opened.error);
        setPreviews([]);
        return;
      }
      if (opened.templateId && opened.templateId !== MASTER_TEMPLATE_ID) {
        setFileError(
          `This file is the sample for one page ("${opened.templateId}"). Import it with the Import Excel button on that page, or download the master file here.`,
        );
        setPreviews([]);
        return;
      }
      workbookRef.current = opened.workbook;
      const parsed = await previewAll(opened.workbook);
      setPreviews(parsed);
      setFileError(
        parsed.every((p) => p.missing || p.parsed.empty)
          ? "No rows found in any sheet. Fill in the sheets from row 4 down."
          : null,
      );
    } catch (err: any) {
      setError(err?.message || "Could not read the file");
    } finally {
      setReading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  };

  const runImport = async () => {
    const workbook = workbookRef.current;
    if (!workbook) return;
    setImporting(true);
    const out: SheetResult[] = [];
    try {
      const { planMasterSheets, parseSheet } = await import(/* webpackChunkName: "excel-workbook-v2" */ "@/lib/excelImport/workbook");
      const { importRows } = await import(/* webpackChunkName: "excel-run-v2" */ "@/lib/excelImport/run");
      const { fetchLiveUniversities } = await import("@/lib/supabase/dataFetchers");
      const { getAuthHeaders } = await import("@/lib/supabase/client");
      let current: ImportRefs = loadedRefs.current ?? (await fullRefs());

      for (const plan of planMasterSheets(masterImportSpecs())) {
        const ws = workbook.getWorksheet(plan.sheetName);
        if (!ws) continue;
        // Parsed again with what earlier sheets saved (e.g. new universities)
        const parsed = parseSheet(ws, plan.spec, current);
        if (parsed.empty) continue;
        if (parsed.fileErrors.length > 0) {
          out.push({ sheetName: plan.sheetName, saved: 0, failed: [], skipped: 0, sheetError: parsed.fileErrors[0] });
          continue;
        }
        const total = validCount(parsed);
        setProgress({ sheet: plan.sheetName, done: 0, total });
        const rowResults = await importRows(plan.spec, parsed.rows, () =>
          setProgress((p) => (p ? { ...p, done: p.done + 1 } : p)),
        );
        out.push({
          sheetName: plan.sheetName,
          saved: rowResults.filter((r) => r.ok).length,
          failed: rowResults.filter((r) => !r.ok),
          skipped: parsed.rows.length - total,
        });

        // Later sheets are read with what this one saved
        if (plan.spec.id === CITIES_SPEC_ID && rowResults.some((r) => r.ok)) {
          current = mergeRefs(current, await loadCityRefs(await getAuthHeaders()));
        }
        if (plan.spec.id === UNIVERSITIES_SPEC_ID && rowResults.some((r) => r.ok)) {
          current = {
            ...current,
            universities: toImportRefs({ universities: await fetchLiveUniversities() }).universities,
          };
        }
      }
    } catch (err: any) {
      out.push({ sheetName: "Import", saved: 0, failed: [], skipped: 0, sheetError: err?.message || "Import stopped" });
    } finally {
      setResults(out);
      setProgress(null);
      setImporting(false);
    }
  };

  const closeDialog = () => {
    if (importing) return;
    const saved = results?.some((r) => r.saved > 0);
    setFileName(null);
    setFileError(null);
    setPreviews([]);
    setResults(null);
    workbookRef.current = null;
    if (saved) onImported?.();
  };

  const totalSaved = results?.reduce((n, r) => n + r.saved, 0) ?? 0;
  const totalFailed = results?.reduce((n, r) => n + r.failed.length, 0) ?? 0;

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <button onClick={download} disabled={downloading} className={buttonClass}>
          {downloading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4 text-[#D89A3E]" />}
          Download Master Excel
        </button>
        <button onClick={() => fileInput.current?.click()} disabled={reading} className={buttonClass}>
          {reading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4 text-[#1D5A6C]" />}
          Import Master Excel
        </button>
        <input
          ref={fileInput}
          type="file"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) readFile(file);
          }}
        />
      </div>
      {error && (
        <p className="mt-2 flex items-center gap-1.5 text-[11px] font-semibold text-copper-700">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" /> {error}
        </p>
      )}

      {fileName && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink-950/60 p-4"
          onClick={closeDialog}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-3xl border border-ink-200 bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-ink-100 pb-4 mb-5">
              <div className="flex items-center gap-2.5 min-w-0">
                <FileSpreadsheet className="h-5 w-5 shrink-0 text-[#1D5A6C]" />
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-ink-900">Import · Master Excel</h3>
                  <p className="truncate text-[11px] text-ink-500">{fileName}</p>
                </div>
              </div>
              <button
                onClick={closeDialog}
                disabled={importing}
                className="text-ink-400 hover:text-ink-600 cursor-pointer"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {fileError && (
              <p className="mb-4 flex items-start gap-2 rounded-2xl border border-copper-200 bg-copper-50 p-4 text-xs font-semibold text-copper-700">
                <AlertCircle className="h-4 w-4 shrink-0" /> {fileError}
              </p>
            )}

            {results ? (
              <div className="space-y-3">
                <p className="flex items-center gap-2 rounded-2xl border border-sage-200 bg-sage-50 p-4 text-xs font-semibold text-sage-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  {totalSaved} row{totalSaved === 1 ? "" : "s"} saved across {results.filter((r) => r.saved > 0).length}{" "}
                  sheet{results.filter((r) => r.saved > 0).length === 1 ? "" : "s"}.
                  {totalFailed > 0 && ` ${totalFailed} refused by the server.`}
                </p>
                <SheetTable
                  rows={results.map((r) => ({
                    sheet: r.sheetName,
                    cells: [
                      String(r.saved),
                      r.failed.length ? String(r.failed.length) : "",
                      r.skipped ? String(r.skipped) : "",
                    ],
                    error: r.sheetError,
                  }))}
                  headings={["Saved", "Refused", "Skipped (errors)"]}
                />
                {results
                  .filter((r) => r.failed.length > 0)
                  .map((r) => (
                    <RowList
                      key={r.sheetName}
                      title={`${r.sheetName}: rows the server refused`}
                      items={r.failed.map((f) => ({ rowNumber: f.rowNumber, messages: [f.message ?? "Failed"] }))}
                    />
                  ))}
              </div>
            ) : (
              filled.length > 0 && (
                <div className="space-y-3">
                  <p className="text-xs text-ink-700">
                    <strong>{readyRows}</strong> row{readyRows === 1 ? "" : "s"} ready in {filled.length} sheet
                    {filled.length === 1 ? "" : "s"}
                    {problemRows > 0 && (
                      <>
                        , <strong className="text-copper-700">{problemRows}</strong> with problems (they will be skipped)
                      </>
                    )}
                    . Sheets are saved in the order shown.
                  </p>
                  <SheetTable
                    rows={filled.map((p) => ({
                      sheet: p.plan.sheetName,
                      cells: [
                        p.parsed.fileErrors.length ? "" : String(validCount(p.parsed)),
                        String(p.parsed.rows.filter((r) => r.errors.length > 0).length || ""),
                        p.plan.spec.mode === "add" ? "Adds" : p.plan.spec.mode === "update" ? "Updates" : "Adds / updates",
                      ],
                      error: p.parsed.fileErrors[0],
                    }))}
                    headings={["Ready", "Problems", "Rows"]}
                  />
                  {filled
                    .filter((p) => p.parsed.rows.some((r) => r.errors.length > 0))
                    .map((p) => (
                      <RowList
                        key={p.plan.sheetName}
                        title={`${p.plan.sheetName}: problems found`}
                        items={p.parsed.rows
                          .filter((r) => r.errors.length > 0)
                          .map((r) => ({ rowNumber: r.rowNumber, messages: r.errors }))}
                      />
                    ))}
                  {sheetErrors.length > 0 && (
                    <p className="text-[11px] text-copper-700">
                      Sheets with a problem in their headings are skipped; fix them and import again.
                    </p>
                  )}
                </div>
              )
            )}

            <div className="mt-6 flex items-center justify-end gap-2 border-t border-ink-100 pt-4">
              {progress && (
                <span className="mr-auto text-[11px] font-semibold text-ink-500">
                  {progress.sheet}: saving {progress.done} / {progress.total}…
                </span>
              )}
              <button
                onClick={closeDialog}
                disabled={importing}
                className="rounded-xl border border-ink-200 px-4 py-2.5 text-xs font-bold text-ink-600 hover:bg-ink-50 cursor-pointer"
              >
                {results ? "Done" : "Cancel"}
              </button>
              {!results && (
                <button
                  onClick={runImport}
                  disabled={importing || readyRows === 0}
                  className="flex items-center gap-1.5 rounded-xl bg-[#1D5A6C] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#103B47] disabled:opacity-60 cursor-pointer"
                >
                  {importing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Import {readyRows} row{readyRows === 1 ? "" : "s"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function SheetTable({
  headings,
  rows,
}: {
  headings: string[];
  rows: { sheet: string; cells: string[]; error?: string }[];
}) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-ink-200">
      <table className="w-full text-[11px]">
        <thead className="bg-ink-50 text-ink-500">
          <tr>
            <th className="px-3.5 py-2 text-left font-bold">Sheet</th>
            {headings.map((h) => (
              <th key={h} className="px-3.5 py-2 text-right font-bold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-ink-100">
          {rows.map((r) => (
            <tr key={r.sheet}>
              <td className="px-3.5 py-2 font-semibold text-ink-900">
                {r.sheet}
                {r.error && <span className="block font-normal text-copper-700">{r.error}</span>}
              </td>
              {r.cells.map((c, i) => (
                <td key={i} className="px-3.5 py-2 text-right text-ink-700">
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
