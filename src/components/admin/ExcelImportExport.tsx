"use client";

import { useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  Upload,
  X,
} from "lucide-react";
import type { ImportRefs, ImportSpec } from "@/lib/excelImport/specs";
import type { ParsedRow } from "@/lib/excelImport/workbook";
import type { RowResult } from "@/lib/excelImport/run";

interface Props {
  spec: ImportSpec;
  refs: ImportRefs;
  /** Called after an import saved at least one row */
  onImported?: () => void;
  /** Button wording when a page has several sheets, e.g. "Streams Excel" */
  label?: string;
}

const buttonClass =
  "flex items-center justify-center gap-1.5 rounded-xl border border-ink-200 bg-white px-3.5 py-2.5 text-xs font-bold text-ink-700 hover:bg-ink-50 disabled:opacity-60 cursor-pointer shrink-0";

/**
 * "Sample Excel" and "Import Excel" buttons for an admin page. The sample
 * has the page's columns, dropdowns and an example row; an import shows
 * every problem by row number, then saves each row through the page's own
 * API, so it is validated like a manual entry.
 */
export function ExcelImportExport({ spec, refs, onImported, label = "Excel" }: Props) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [downloading, setDownloading] = useState(false);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Import dialog
  const [fileName, setFileName] = useState<string | null>(null);
  const [rows, setRows] = useState<ParsedRow[]>([]);
  const [fileErrors, setFileErrors] = useState<string[]>([]);
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [results, setResults] = useState<RowResult[] | null>(null);

  const validRows = rows.filter((r) => r.errors.length === 0);
  const invalidRows = rows.filter((r) => r.errors.length > 0);

  const downloadSample = async () => {
    setDownloading(true);
    setError(null);
    try {
      const [{ buildTemplate }, { resolveRefs }] = await Promise.all([
        import(/* webpackChunkName: "excel-workbook-v2" */ "@/lib/excelImport/workbook"),
        import(/* webpackChunkName: "excel-run-v2" */ "@/lib/excelImport/run"),
      ]);
      const blob = await buildTemplate(spec, await resolveRefs([spec], refs));
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `abroadroute-${spec.id}-sample.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err: any) {
      setError(err?.message || "Could not build the sample file");
    } finally {
      setDownloading(false);
    }
  };

  const readFile = async (file: File) => {
    setReading(true);
    setError(null);
    try {
      const [{ parseWorkbook }, { resolveRefs }] = await Promise.all([
        import(/* webpackChunkName: "excel-workbook-v2" */ "@/lib/excelImport/workbook"),
        import(/* webpackChunkName: "excel-run-v2" */ "@/lib/excelImport/run"),
      ]);
      const parsed = await parseWorkbook(await file.arrayBuffer(), spec, await resolveRefs([spec], refs));
      setFileName(file.name);
      setRows(parsed.rows);
      setFileErrors(parsed.fileErrors);
      setResults(null);
      setProgress(0);
    } catch (err: any) {
      setError(err?.message || "Could not read the file");
    } finally {
      setReading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  };

  const closeDialog = () => {
    if (importing) return;
    const saved = results?.some((r) => r.ok);
    setFileName(null);
    setRows([]);
    setFileErrors([]);
    setResults(null);
    if (saved) onImported?.();
  };

  const runImport = async () => {
    setImporting(true);
    setProgress(0);
    let out: RowResult[] = [];
    try {
      const { importRows } = await import(/* webpackChunkName: "excel-run-v2" */ "@/lib/excelImport/run");
      out = await importRows(spec, rows, () => setProgress((p) => p + 1));
    } catch (err: any) {
      setFileErrors([err?.message || "Import stopped"]);
    } finally {
      setResults(out);
      setImporting(false);
    }
  };

  const savedCount = results?.filter((r) => r.ok).length ?? 0;
  const failed = results?.filter((r) => !r.ok) ?? [];
  const verb = spec.mode === "add" ? "added" : "saved";

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <button onClick={downloadSample} disabled={downloading} className={buttonClass}>
          {downloading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4 text-[#D89A3E]" />}
          Sample {label}
        </button>
        <button
          onClick={() => fileInput.current?.click()}
          disabled={reading}
          className={buttonClass}
        >
          {reading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4 text-[#1D5A6C]" />}
          Import {label}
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
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl border border-ink-200 bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-ink-100 pb-4 mb-5">
              <div className="flex items-center gap-2.5 min-w-0">
                <FileSpreadsheet className="h-5 w-5 shrink-0 text-[#1D5A6C]" />
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-ink-900">Import · {spec.title}</h3>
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

            {fileErrors.length > 0 && (
              <div className="mb-4 rounded-2xl border border-copper-200 bg-copper-50 p-4 text-xs font-semibold text-copper-700">
                {fileErrors.map((e) => (
                  <p key={e} className="flex items-start gap-2">
                    <AlertCircle className="h-4 w-4 shrink-0" /> {e}
                  </p>
                ))}
              </div>
            )}

            {results ? (
              <div className="space-y-3">
                <p className="flex items-center gap-2 rounded-2xl border border-sage-200 bg-sage-50 p-4 text-xs font-semibold text-sage-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  {savedCount} row{savedCount === 1 ? "" : "s"} {verb}.
                  {failed.length > 0 && ` ${failed.length} failed.`}
                  {invalidRows.length > 0 && ` ${invalidRows.length} skipped because of errors.`}
                </p>
                {failed.length > 0 && (
                  <RowList
                    title="Rows the server refused (fix them in the file and import only these again)"
                    items={failed.map((r) => ({ rowNumber: r.rowNumber, messages: [r.message ?? "Failed"] }))}
                  />
                )}
              </div>
            ) : (
              rows.length > 0 && (
                <div className="space-y-3">
                  <p className="text-xs text-ink-700">
                    <strong>{validRows.length}</strong> row{validRows.length === 1 ? "" : "s"} ready
                    {invalidRows.length > 0 && (
                      <>
                        , <strong className="text-copper-700">{invalidRows.length}</strong> with problems
                        (they will be skipped)
                      </>
                    )}
                    .{" "}
                    {spec.mode === "add"
                      ? "Each row is added as a new entry."
                      : spec.mode === "update"
                        ? "Each row updates an existing entry."
                        : "Each row updates its matching entry or adds a new one."}
                  </p>
                  {invalidRows.length > 0 && (
                    <RowList
                      title="Problems found"
                      items={invalidRows.map((r) => ({ rowNumber: r.rowNumber, messages: r.errors }))}
                    />
                  )}
                </div>
              )
            )}

            <div className="mt-6 flex items-center justify-end gap-2 border-t border-ink-100 pt-4">
              {importing && (
                <span className="mr-auto text-[11px] font-semibold text-ink-500">
                  Saving {progress} / {validRows.length}…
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
                  disabled={importing || validRows.length === 0 || fileErrors.length > 0}
                  className="flex items-center gap-1.5 rounded-xl bg-[#1D5A6C] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#103B47] disabled:opacity-60 cursor-pointer"
                >
                  {importing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Import {validRows.length} row{validRows.length === 1 ? "" : "s"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function RowList({
  title,
  items,
}: {
  title: string;
  items: { rowNumber: number; messages: string[] }[];
}) {
  return (
    <div className="rounded-2xl border border-ink-200">
      <p className="border-b border-ink-100 bg-ink-50 px-3.5 py-2 text-[11px] font-bold text-ink-600">
        {title}
      </p>
      <ul className="max-h-64 divide-y divide-ink-100 overflow-y-auto">
        {items.map((item) => (
          <li key={item.rowNumber} className="flex gap-3 px-3.5 py-2 text-[11px]">
            <span className="shrink-0 font-bold text-ink-900">Row {item.rowNumber}</span>
            <span className="text-copper-700">{item.messages.join(" · ")}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
