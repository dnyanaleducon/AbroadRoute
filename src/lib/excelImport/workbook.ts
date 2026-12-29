// Builds sample workbooks for import specs and reads filled-in ones back
// into typed rows. A page sample holds one spec (sheet "Data"); the master
// sample holds every spec, one sheet each. Browser-only in the app: exceljs
// is loaded on demand.

import type { Workbook, Worksheet, Cell } from "exceljs";
import type { ImportColumn, ImportRefs, ImportSpec, ImportValues } from "./specs";

const DATA_SHEET = "Data";
const LISTS_SHEET = "Lists";
const GUIDE_SHEET = "Instructions";
const HEADER_ROW = 1;
const HINT_ROW = 2;
const EXAMPLE_ROW = 3;
const FIRST_DATA_ROW = 4;
const TEMPLATE_ROWS = 500; // rows given dropdowns and formats
const TEMPLATE_MARK = "AbroadRoute import template:";
export const MASTER_TEMPLATE_ID = "master";

const TEAL = "FF1D5A6C";
const FONT = "Arial";
const RESERVED_SHEETS = new Set([GUIDE_SHEET.toLowerCase(), LISTS_SHEET.toLowerCase()]);

async function excel() {
  const mod: any = await import("exceljs");
  return (mod.default ?? mod) as typeof import("exceljs");
}

/** A spec and the sheet it lives on */
export interface SheetPlan {
  spec: ImportSpec;
  sheetName: string;
}

/** Sheet names for the master workbook: the spec titles, made valid and unique */
export function planMasterSheets(specs: ImportSpec[]): SheetPlan[] {
  const used = new Set<string>(RESERVED_SHEETS);
  return specs.map((spec) => {
    const base = (spec.sheetName ?? spec.title).replace(/[:\\/?*[\]]/g, " ").trim().slice(0, 31);
    let name = base;
    for (let n = 2; used.has(name.toLowerCase()); n++) {
      name = `${base.slice(0, 31 - String(n).length - 1)} ${n}`;
    }
    used.add(name.toLowerCase());
    return { spec, sheetName: name };
  });
}

// ------------------------------------------------------------------
// Describing columns
// ------------------------------------------------------------------

/** Distinct city names, sorted */
const cityNames = (refs: ImportRefs) =>
  [...new Set((refs.cities ?? []).map((c) => c.name))].sort((a, b) => a.localeCompare(b));

/** Values a column's dropdown offers */
function optionsFor(col: ImportColumn, refs: ImportRefs): string[] {
  if (col.suggestions) return col.suggestions;
  if (col.suggestKey) return refs.suggestions?.[col.suggestKey] ?? [];
  switch (col.type) {
    case "enum":
      return (col.options ?? []).map((o) => o.label);
    case "country":
      return refs.countries.map((c) => c.name);
    case "program":
      return refs.programs.map((p) => p.name);
    case "university":
    case "university-or-new":
      return refs.universities.map((u) => u.label);
    case "city":
      return cityNames(refs);
    case "setting":
      return (refs.settings ?? []).map((s) => s.label);
    case "boolean":
      return ["Yes", "No"];
    default:
      return [];
  }
}

/** Columns showing the same values share one list on the Lists sheet */
function listIdentity(col: ImportColumn): { id: string; heading: string } {
  if (col.suggestions) return { id: `suggest:${col.suggestions.join("|")}`, heading: col.header };
  if (col.suggestKey) return { id: `suggestKey:${col.suggestKey}`, heading: col.header };
  switch (col.type) {
    case "university":
    case "university-or-new":
      return { id: "university", heading: "Universities" };
    case "country":
      return { id: "country", heading: "Countries" };
    case "program":
      return { id: "program", heading: "Programs" };
    case "city":
      return { id: "city", heading: "Cities" };
    case "setting":
      return { id: "setting", heading: "Settings" };
    default:
      return {
        id: `enum:${(col.options ?? []).map((o) => o.label).join("|")}`,
        heading: col.header,
      };
  }
}

/**
 * How Excel treats a value missing from the dropdown: "stop" refuses it,
 * "warning" asks before keeping it, "information" only says it is new.
 */
function listStrictness(col: ImportColumn): { style: "stop" | "warning" | "information"; message: string } {
  if (col.suggestions || col.suggestKey) {
    return { style: "information", message: "Not one of the usual values: it will be saved as you typed it." };
  }
  switch (col.type) {
    case "university":
      return {
        style: "warning",
        message:
          "This university isn't on the site yet. Keep it only if the Universities sheet of this same file adds it; otherwise click No and pick from the list.",
      };
    case "university-or-new":
      return {
        style: "information",
        message: "This university isn't on the site yet: it will be added as a new one. Fill in its Country and City too.",
      };
    case "city":
      return col.mustExist
        ? {
            style: "warning",
            message:
              "This city isn't on the site yet. Keep it only if the Cities sheet of this same file adds it; otherwise add it on the Cities page first.",
          }
        : { style: "information", message: "This city isn't on the site yet: it will be added as a new city." };
    default:
      return { style: "stop", message: "Pick a value from the list." };
  }
}

function formatOf(col: ImportColumn): string {
  const range =
    col.min !== undefined && col.max !== undefined
      ? ` from ${col.min} to ${col.max}`
      : col.min !== undefined
        ? ` of at least ${col.min}`
        : "";
  switch (col.type) {
    case "number":
      return `Number${range}`;
    case "integer":
      return `Whole number${range}`;
    case "boolean":
      return "Yes or No";
    case "date":
      return "Date (YYYY-MM-DD)";
    case "list":
      return "Text, comma-separated";
    case "enum":
      return col.multi ? "Values from the list, comma-separated" : "Pick from the list";
    case "country":
      return col.multi ? "Country names, comma-separated" : "Pick a country";
    case "program":
      return col.multi ? "Program names, comma-separated" : "Pick a program";
    case "university":
      return "Pick a university";
    case "university-or-new":
      return "Pick a university, or type a new one's name";
    case "city":
      return col.mustExist ? "Pick a city" : "Pick a city, or type a new one";
    case "setting":
      return "Pick a setting";
    default:
      if (col.suggestions || col.suggestKey) return "Pick from the list, or type another value";
      return col.maxLength ? `Text (up to ${col.maxLength} characters)` : "Text";
  }
}

/** Allowed values of a comma-separated column, which can't have a dropdown */
function allowedValues(col: ImportColumn, refs: ImportRefs): string | null {
  if (!col.multi) return null;
  const values =
    col.type === "enum"
      ? (col.options ?? []).map((o) => o.label)
      : col.type === "program"
        ? refs.programs.map((p) => p.name)
        : [];
  return values.length ? `Allowed: ${values.join(", ")}` : null;
}

function hintOf(col: ImportColumn, refs: ImportRefs): string {
  return [col.required ? "Required" : "Optional", formatOf(col), col.help, allowedValues(col, refs)]
    .filter(Boolean)
    .join(". ");
}

function exampleText(col: ImportColumn): string {
  const v = col.example;
  if (v === undefined || v === null) return "";
  if (typeof v === "boolean") return v ? "Yes" : "No";
  return String(v);
}

function modeText(spec: ImportSpec): string {
  return spec.mode === "add"
    ? "Each row is added as a new entry. Importing the same row twice adds it twice."
    : spec.mode === "update"
      ? "Each row updates an existing entry. Nothing new is added."
      : "Each row updates the matching existing entry, or adds a new one if there is no match.";
}

const columnLetter = (index: number) => {
  let n = index;
  let s = "";
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
};

// ------------------------------------------------------------------
// Templates
// ------------------------------------------------------------------

/** The sample workbook for one admin page, as an .xlsx Blob */
export async function buildTemplate(spec: ImportSpec, refs: ImportRefs): Promise<Blob> {
  return buildBook(
    [{ spec, sheetName: DATA_SHEET }],
    refs,
    spec.id,
    (ws, plans) => writePageGuide(ws, plans[0].spec),
  );
}

/** One workbook with a sheet per spec, in import order, as an .xlsx Blob */
export async function buildMasterTemplate(specs: ImportSpec[], refs: ImportRefs): Promise<Blob> {
  return buildBook(planMasterSheets(specs), refs, MASTER_TEMPLATE_ID, writeMasterGuide);
}

async function buildBook(
  plans: SheetPlan[],
  refs: ImportRefs,
  templateId: string,
  writeGuide: (ws: Worksheet, plans: SheetPlan[]) => void,
): Promise<Blob> {
  const ExcelJS = await excel();
  const wb: Workbook = new ExcelJS.Workbook();
  wb.creator = "AbroadRoute Admin";
  wb.created = new Date();

  const guide = wb.addWorksheet(GUIDE_SHEET);
  const sheets = plans.map((p) =>
    wb.addWorksheet(p.sheetName, { views: [{ state: "frozen", ySplit: HINT_ROW }] }),
  );
  const lists = wb.addWorksheet(LISTS_SHEET);

  writeGuide(guide, plans);
  const mark = guide.getCell("A2");
  mark.value = `${TEMPLATE_MARK} ${templateId}`;
  mark.font = { name: FONT, size: 8, color: { argb: "FF999999" } };

  const listRange = writeLists(lists, plans, refs);
  plans.forEach((p, i) =>
    writeData(sheets[i], p.spec, refs, (col) => listRange.get(listIdentity(col).id)),
  );
  // The dropdown values: kept out of sight so nobody edits them by mistake
  lists.state = "hidden";

  wb.views = [{ x: 0, y: 0, width: 20000, height: 12000, firstSheet: 0, activeTab: 1, visibility: "visible" }];

  const buffer = await wb.xlsx.writeBuffer();
  return new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

function writeGuideLines(ws: Worksheet, startRow: number, lines: [string, string][]): number {
  lines.forEach(([label, text], i) => {
    const r = startRow + i;
    const row = ws.getRow(r);
    row.getCell(1).value = label;
    row.getCell(1).font = { name: FONT, bold: true };
    row.getCell(1).alignment = { vertical: "top" };
    ws.mergeCells(r, 2, r, 4);
    row.getCell(2).value = text;
    row.getCell(2).font = { name: FONT };
    row.getCell(2).alignment = { wrapText: true, vertical: "top" };
  });
  return startRow + lines.length;
}

function writeTableHead(ws: Worksheet, rowNumber: number, headings: string[]) {
  const head = ws.getRow(rowNumber);
  headings.forEach((h, i) => {
    const cell = head.getCell(i + 1);
    cell.value = h;
    cell.font = { name: FONT, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: TEAL } };
  });
}

function setGuideColumns(ws: Worksheet) {
  ws.getColumn(1).width = 34;
  ws.getColumn(2).width = 22;
  ws.getColumn(3).width = 34;
  ws.getColumn(4).width = 70;
}

const COMMON_GUIDE_LINES: [string, string][] = [
  ["Row 2", "Says what each column expects. It is skipped on import. Clicking any cell below it shows the same note."],
  ["Row 3 (grey)", "An example showing the format. It is skipped on import; you can also delete it."],
  [
    "Dropdowns",
    "Countries, cities, universities, programs, settings and fixed choices offer a dropdown of what is already on the site: pick from it rather than typing. Where a new entry is allowed (a new university or city), Excel tells you when the value is new.",
  ],
  ["Checks", "Excel stops numbers outside the allowed range, text that is too long and values not in a fixed list, as you type."],
  ["Dates", "Type them as YYYY-MM-DD (e.g. 2027-01-15), or pick a date in Excel."],
  ["Several values", "Where a column takes several values, separate them with commas. The allowed values are listed in row 2."],
];

function writePageGuide(ws: Worksheet, spec: ImportSpec) {
  setGuideColumns(ws);
  const title = ws.getCell("A1");
  title.value = `${spec.title}: sample sheet`;
  title.font = { name: FONT, size: 14, bold: true, color: { argb: TEAL } };

  const end = writeGuideLines(ws, 4, [
    ["What this sheet fills", spec.description],
    ["How rows are saved", modeText(spec)],
    ["Empty cells", spec.blankMeans],
    ["Where to type", `Fill in the "${DATA_SHEET}" sheet, from row ${FIRST_DATA_ROW} down. Don't rename or reorder the headings in row ${HEADER_ROW}.`],
    ...COMMON_GUIDE_LINES,
    ["Import", "On the same admin page, click Import Excel and choose this file. You see every problem by row number before anything is saved."],
  ]);

  const tableStart = end + 2;
  writeTableHead(ws, tableStart, ["Column", "Required", "Format", "Notes"]);
  spec.columns.forEach((col, i) => {
    const row = ws.getRow(tableStart + 1 + i);
    row.getCell(1).value = col.header;
    row.getCell(2).value = col.required ? "Yes" : "";
    row.getCell(3).value = formatOf(col);
    row.getCell(4).value = col.help ?? "";
    for (let c = 1; c <= 4; c++) {
      row.getCell(c).font = { name: FONT, bold: c === 1 && col.required };
      row.getCell(c).alignment = { wrapText: true, vertical: "top" };
    }
  });
}

function writeMasterGuide(ws: Worksheet, plans: SheetPlan[]) {
  setGuideColumns(ws);
  const title = ws.getCell("A1");
  title.value = "AbroadRoute: master data sheet";
  title.font = { name: FONT, size: 14, bold: true, color: { argb: TEAL } };

  const end = writeGuideLines(ws, 4, [
    ["What this file is", "Every kind of site data in one file: one sheet per kind. Fill in only the sheets you have data for; empty sheets are skipped."],
    ["Where to type", `On each sheet, from row ${FIRST_DATA_ROW} down. Don't rename the sheets, or rename or reorder the headings in row ${HEADER_ROW}.`],
    ...COMMON_GUIDE_LINES,
    ["Order", "Sheets are imported in the order below, so a university added on the Universities sheet can be used on the Streams, Courses, Scholarships and Deadlines sheets of the same file."],
    ["Import", "In the admin panel, click Import Master Excel and choose this file. You see every problem by sheet and row number before anything is saved."],
  ]);

  const tableStart = end + 2;
  writeTableHead(ws, tableStart, ["Sheet", "How rows are saved", "What it fills", "Empty cells"]);
  plans.forEach((p, i) => {
    const row = ws.getRow(tableStart + 1 + i);
    row.getCell(1).value = `${i + 1}. ${p.sheetName}`;
    row.getCell(2).value =
      p.spec.mode === "add" ? "Adds new entries" : p.spec.mode === "update" ? "Updates existing" : "Adds or updates";
    row.getCell(3).value = p.spec.description;
    row.getCell(4).value = p.spec.blankMeans;
    for (let c = 1; c <= 4; c++) {
      row.getCell(c).font = { name: FONT, bold: c === 1 };
      row.getCell(c).alignment = { wrapText: true, vertical: "top" };
    }
  });
}

/** One column per distinct dropdown list; returns list id → range formula */
function writeLists(ws: Worksheet, plans: SheetPlan[], refs: ImportRefs): Map<string, string> {
  const ranges = new Map<string, string>();
  let col = 1;
  for (const { spec } of plans) {
    for (const c of spec.columns) {
      if (c.multi || c.type === "boolean") continue;
      const { id, heading } = listIdentity(c);
      if (ranges.has(id)) continue;
      const values = optionsFor(c, refs);
      if (values.length === 0) continue;
      const letter = columnLetter(col);
      const head = ws.getCell(`${letter}1`);
      head.value = heading;
      head.font = { name: FONT, bold: true };
      values.forEach((v, i) => {
        ws.getCell(`${letter}${i + 2}`).value = v;
      });
      ws.getColumn(col).width = Math.min(45, Math.max(14, heading.length + 2, ...values.map((v) => v.length + 2)));
      ranges.set(id, `'${LISTS_SHEET}'!$${letter}$2:$${letter}$${values.length + 1}`);
      col++;
    }
  }
  if (col === 1) ws.getCell("A1").value = "No dropdown lists for this file.";
  return ranges;
}

function writeData(
  ws: Worksheet,
  spec: ImportSpec,
  refs: ImportRefs,
  listRangeFor: (col: ImportColumn) => string | undefined,
) {
  spec.columns.forEach((col, i) => {
    const index = i + 1;
    const column = ws.getColumn(index);
    column.width = Math.min(48, Math.max(16, col.header.length + 4));

    const head = ws.getCell(HEADER_ROW, index);
    head.value = col.required ? `${col.header} *` : col.header;
    head.font = { name: FONT, bold: true, color: { argb: "FFFFFFFF" } };
    head.fill = { type: "pattern", pattern: "solid", fgColor: { argb: TEAL } };
    head.alignment = { wrapText: true, vertical: "middle" };

    const hint = ws.getCell(HINT_ROW, index);
    hint.value = hintOf(col, refs);
    hint.font = { name: FONT, italic: true, size: 9, color: { argb: "FF555555" } };
    hint.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF3F0E8" } };
    hint.alignment = { wrapText: true, vertical: "top" };

    const example = ws.getCell(EXAMPLE_ROW, index);
    example.value = exampleText(col) || null;
    example.font = { name: FONT, italic: true, color: { argb: "FF8A8A8A" } };
    example.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEDEDED" } };

    const validation = validationFor(col, hintOf(col, refs), listRangeFor(col));
    const keepAsTyped = TEXT_TYPES.has(col.type);
    for (let r = FIRST_DATA_ROW; r < FIRST_DATA_ROW + TEMPLATE_ROWS; r++) {
      const cell = ws.getCell(r, index);
      cell.font = { name: FONT };
      // Keeps phone numbers, codes and names as typed
      if (keepAsTyped) cell.numFmt = "@";
      if (col.type === "date") cell.numFmt = "yyyy-mm-dd";
    }
    // One range per column. Set cell by cell, exceljs sorts addresses as
    // text (A10 before A4) and writes overlapping ranges Excel calls damaged.
    const letter = columnLetter(index);
    (ws as any).dataValidations.add(
      `${letter}${FIRST_DATA_ROW}:${letter}${FIRST_DATA_ROW + TEMPLATE_ROWS - 1}`,
      validation,
    );
  });
  ws.getRow(HEADER_ROW).height = 30;
  ws.getRow(HINT_ROW).height = 60;
}

const TEXT_TYPES = new Set<ImportColumn["type"]>([
  "text",
  "list",
  "university",
  "university-or-new",
  "city",
  "setting",
]);

// Excel's limits for the note shown when a cell is selected
const clip = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);

/** Checks Excel applies as the cell is filled in, plus the note shown on selecting it */
function validationFor(
  col: ImportColumn,
  hint: string,
  listRange: string | undefined,
): Cell["dataValidation"] {
  const note = {
    allowBlank: true,
    showInputMessage: true,
    promptTitle: clip(col.header, 32),
    prompt: clip(hint, 255),
    showErrorMessage: true,
    errorTitle: clip(col.header, 32),
  };

  if (col.type === "boolean") {
    return { ...note, type: "list", formulae: ['"Yes,No"'], error: "Choose Yes or No." };
  }
  if (listRange && !col.multi) {
    const { style, message } = listStrictness(col);
    return { ...note, type: "list", formulae: [listRange], errorStyle: style, error: clip(message, 255) };
  }
  if (col.type === "number" || col.type === "integer") {
    const min = col.min ?? -1e12;
    const max = col.max ?? 1e12;
    const range =
      col.min !== undefined && col.max !== undefined
        ? `from ${col.min} to ${col.max}`
        : col.min !== undefined
          ? `of at least ${col.min}`
          : "";
    return {
      ...note,
      type: col.type === "integer" ? "whole" : "decimal",
      operator: "between",
      formulae: [min, max],
      error: `Type a ${col.type === "integer" ? "whole number" : "number"} ${range}`.trim() + ", without units.",
    };
  }
  if (col.type === "date") {
    return {
      ...note,
      type: "date",
      operator: "greaterThan",
      formulae: [new Date(Date.UTC(1900, 0, 1))],
      // Typed day-first dates may not be recognised by every Excel: warn only
      errorStyle: "warning",
      error: "This doesn't look like a date. Type it as YYYY-MM-DD, e.g. 2027-01-15.",
    };
  }
  return {
    ...note,
    type: "textLength",
    operator: "lessThanOrEqual",
    formulae: [col.maxLength ?? 32767],
    error: col.maxLength ? `Keep it to ${col.maxLength} characters or fewer.` : "This text is too long.",
  };
}

// ------------------------------------------------------------------
// Reading filled-in workbooks
// ------------------------------------------------------------------

export interface ParsedRow {
  rowNumber: number;
  values: ImportValues;
  errors: string[];
}

export interface ParsedFile {
  rows: ParsedRow[];
  /** Problems with the file or sheet as a whole; when set, nothing can be imported */
  fileErrors: string[];
  /** The sheet has no data rows */
  empty?: boolean;
}

export interface OpenedWorkbook {
  workbook: Workbook;
  /** Id written in the Instructions sheet by our templates; null for other files */
  templateId: string | null;
}

const normalize = (s: string) =>
  s.replace(/\*/g, "").replace(/\s+/g, " ").trim().toLowerCase();

/** Loads an .xlsx file; an error message when it can't be read */
export async function openWorkbook(file: ArrayBuffer): Promise<OpenedWorkbook | { error: string }> {
  const ExcelJS = await excel();
  const workbook: Workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(file);
  } catch {
    return { error: "This file could not be read. Save it as an Excel workbook (.xlsx) and try again." };
  }
  const mark = workbook.getWorksheet(GUIDE_SHEET)?.getCell("A2").value;
  const templateId =
    typeof mark === "string" && mark.startsWith(TEMPLATE_MARK)
      ? mark.slice(TEMPLATE_MARK.length).trim()
      : null;
  return { workbook, templateId };
}

/** Reads a filled-in page sample into typed rows */
export async function parseWorkbook(
  file: ArrayBuffer,
  spec: ImportSpec,
  refs: ImportRefs,
): Promise<ParsedFile> {
  const opened = await openWorkbook(file);
  if ("error" in opened) return { rows: [], fileErrors: [opened.error] };
  const { workbook, templateId } = opened;

  if (templateId === MASTER_TEMPLATE_ID) {
    return {
      rows: [],
      fileErrors: ["This is the master file. Import it with Import Master Excel at the top of the admin panel."],
    };
  }
  if (templateId && templateId !== spec.id) {
    return {
      rows: [],
      fileErrors: [`This file is the sample for "${templateId}", not "${spec.title}". Import it on its own page, or download this page's sample.`],
    };
  }

  const ws =
    workbook.getWorksheet(DATA_SHEET) ??
    workbook.worksheets.find((s) => !RESERVED_SHEETS.has(s.name.toLowerCase()));
  if (!ws) return { rows: [], fileErrors: [`No "${DATA_SHEET}" sheet found in this file.`] };
  return parseSheet(ws, spec, refs);
}

/** A cell's value as a plain string, number, boolean or Date (null when empty) */
function plainValue(value: unknown): string | number | boolean | Date | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value;
  if (typeof value === "object") {
    const v = value as Record<string, any>;
    if (Array.isArray(v.richText)) return v.richText.map((p: { text: string }) => p.text).join("");
    if ("result" in v) return plainValue(v.result);
    if ("text" in v) return plainValue(v.text);
    return null;
  }
  if (typeof value === "string") return value.trim() === "" ? null : value.trim();
  return value as number | boolean;
}

const pad = (n: number) => String(n).padStart(2, "0");

function toIsoDate(value: string | number | boolean | Date): string | null {
  let date: Date | null = null;
  if (value instanceof Date) {
    date = value;
  } else if (typeof value === "number") {
    // Excel serial day number
    date = new Date(Math.round((value - 25569) * 86400000));
  } else if (typeof value === "string") {
    let m = value.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (m) {
      date = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
      if (date.getUTCDate() !== +m[3]) return null;
    } else if ((m = value.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/))) {
      // Day first, as written in India
      date = new Date(Date.UTC(+m[3], +m[2] - 1, +m[1]));
      if (date.getUTCDate() !== +m[1]) return null;
    }
  }
  if (!date || Number.isNaN(date.getTime())) return null;
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

function asText(value: string | number | boolean | Date): string {
  if (value instanceof Date) return toIsoDate(value) ?? "";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return String(value).trim();
}

const splitList = (text: string) =>
  text
    .split(/[,\n;]/)
    .map((s) => s.trim())
    .filter(Boolean);

/** A university by its dropdown label, slug or (unshared) name; none when unknown */
function findUniversity(
  text: string,
  refs: ImportRefs,
): { university: ImportRefs["universities"][number] | null } | { error: string } {
  const l = text.toLowerCase();
  const exact = refs.universities.find((u) => u.label.toLowerCase() === l || u.slug.toLowerCase() === l);
  if (exact) return { university: exact };
  const byName = refs.universities.filter((u) => u.name.toLowerCase() === l);
  if (byName.length === 1) return { university: byName[0] };
  if (byName.length > 1) {
    return { error: `matches ${byName.length} universities called "${text}": pick the right one (with its country) from the list` };
  }
  return { university: null };
}

/** Converts one cell to the value the request expects, or an error message */
function typeValue(
  col: ImportColumn,
  raw: string | number | boolean | Date,
  refs: ImportRefs,
): { value: unknown } | { error: string } {
  const text = asText(raw);

  switch (col.type) {
    case "number":
    case "integer": {
      const num = typeof raw === "number" ? raw : Number(text.replace(/[,₹\s]/g, ""));
      if (!Number.isFinite(num)) return { error: "must be a number" };
      if (col.type === "integer" && !Number.isInteger(num)) return { error: "must be a whole number" };
      if (col.min !== undefined && num < col.min) return { error: `must be at least ${col.min}` };
      if (col.max !== undefined && num > col.max) return { error: `must be at most ${col.max}` };
      return { value: num };
    }
    case "boolean": {
      if (typeof raw === "boolean") return { value: raw };
      const t = text.toLowerCase();
      if (["yes", "y", "true", "1"].includes(t)) return { value: true };
      if (["no", "n", "false", "0"].includes(t)) return { value: false };
      return { error: "must be Yes or No" };
    }
    case "date": {
      const iso = toIsoDate(raw);
      return iso ? { value: iso } : { error: "must be a date like 2027-01-15" };
    }
    case "list":
      return { value: splitList(text) };
    case "enum": {
      const match = (t: string) =>
        col.options?.find(
          (o) => o.value.toLowerCase() === t.toLowerCase() || o.label.toLowerCase() === t.toLowerCase(),
        )?.value;
      if (col.multi) {
        const out: string[] = [];
        for (const part of splitList(text)) {
          const v = match(part);
          if (!v) return { error: `"${part}" is not one of: ${col.options?.map((o) => o.label).join(", ")}` };
          out.push(v);
        }
        return { value: out };
      }
      const v = match(text);
      return v ? { value: v } : { error: `must be one of: ${col.options?.map((o) => o.label).join(", ")}` };
    }
    case "country":
    case "program": {
      const list = col.type === "country" ? refs.countries : refs.programs;
      const find = (t: string) => {
        const l = t.toLowerCase();
        return list.find((x) => x.id.toLowerCase() === l || x.slug.toLowerCase() === l || x.name.toLowerCase() === l)?.id;
      };
      if (col.multi) {
        const out: string[] = [];
        for (const part of splitList(text)) {
          const id = find(part);
          if (!id) return { error: `unknown ${col.type} "${part}"` };
          out.push(id);
        }
        return { value: out };
      }
      const id = find(text);
      return id ? { value: id } : { error: `unknown ${col.type} "${text}"` };
    }
    case "university":
    case "university-or-new": {
      const found = findUniversity(text, refs);
      if ("error" in found) return found;
      if (found.university) {
        return { value: col.type === "university" ? found.university.id : { slug: found.university.slug } };
      }
      if (col.type === "university") {
        return { error: `"${text}" is not a university on the site: pick one from the list` };
      }
      if (col.maxLength && text.length > col.maxLength) {
        return { error: `must be at most ${col.maxLength} characters` };
      }
      return { value: { newName: text } };
    }
    case "city": {
      if (col.maxLength && text.length > col.maxLength) {
        return { error: `must be at most ${col.maxLength} characters` };
      }
      const l = text.toLowerCase();
      const city = refs.cities?.find((c) => c.name.toLowerCase() === l || c.id.toLowerCase() === l);
      if (city) return { value: city.name };
      if (col.mustExist && refs.cities) {
        return { error: `"${text}" is not a city on the site yet: add it on the Cities page (or the Cities sheet) first` };
      }
      return { value: text };
    }
    case "setting": {
      const l = text.toLowerCase();
      const setting = refs.settings?.find((s) => s.label.toLowerCase() === l || s.key.toLowerCase() === l);
      return setting ? { value: setting.key } : { error: `"${text}" is not one of the settings in the list` };
    }
    default: {
      if (col.maxLength && text.length > col.maxLength) {
        return { error: `must be at most ${col.maxLength} characters` };
      }
      return { value: text };
    }
  }
}

/** Reads one data sheet into typed rows */
export function parseSheet(ws: Worksheet, spec: ImportSpec, refs: ImportRefs): ParsedFile {
  // Column index → spec column, matched by heading
  const byHeading = new Map(spec.columns.map((c) => [normalize(c.header), c]));
  const byKey = new Map(spec.columns.map((c) => [c.key.toLowerCase(), c]));
  const columnAt = new Map<number, ImportColumn>();
  ws.getRow(HEADER_ROW).eachCell((cell, index) => {
    const heading = plainValue(cell.value);
    if (heading === null) return;
    const h = normalize(String(heading));
    const col = byHeading.get(h) ?? byKey.get(h);
    if (col) columnAt.set(index, col);
  });

  const rows: ParsedRow[] = [];
  const lastRow = ws.actualRowCount > 0 ? ws.rowCount : 0;
  for (let r = HEADER_ROW + 1; r <= lastRow; r++) {
    const row = ws.getRow(r);
    const cells = new Map<ImportColumn, string | number | boolean | Date>();
    columnAt.forEach((col, index) => {
      const v = plainValue(row.getCell(index).value);
      if (v !== null) cells.set(col, v);
    });
    if (cells.size === 0) continue;

    // The template's hint and example rows
    if (r === HINT_ROW && [...cells.values()].some((v) => /^(Required|Optional)\. /.test(asText(v)))) continue;
    if (r <= EXAMPLE_ROW + 1 && isExampleRow(cells)) continue;

    const values: ImportValues = {};
    const errors: string[] = [];
    cells.forEach((raw, col) => {
      const result = typeValue(col, raw, refs);
      if ("error" in result) errors.push(`${col.header} ${result.error}`);
      else if (!(Array.isArray(result.value) && result.value.length === 0)) values[col.key] = result.value;
    });
    for (const col of spec.columns) {
      if (col.required && !(col.key in values) && !errors.some((e) => e.startsWith(col.header))) {
        errors.push(`${col.header} is required`);
      }
    }
    rows.push({ rowNumber: r, values, errors });
  }

  if (rows.length === 0) {
    return {
      rows: [],
      empty: true,
      fileErrors: [`No rows found. Fill in the sheet from row ${FIRST_DATA_ROW} down.`],
    };
  }

  const found = new Set([...columnAt.values()].map((c) => c.key));
  const missing = spec.columns.filter((c) => c.required && !found.has(c.key));
  if (missing.length > 0) {
    return {
      rows: [],
      fileErrors: [
        `Required column${missing.length > 1 ? "s" : ""} missing from row ${HEADER_ROW}: ${missing.map((c) => c.header).join(", ")}. Use the sample file.`,
      ],
    };
  }
  return { rows, fileErrors: [] };
}

function isExampleRow(cells: Map<ImportColumn, string | number | boolean | Date>): boolean {
  let compared = 0;
  for (const [col, v] of cells) {
    const example = exampleText(col);
    if (!example) return false; // a value where the example has none
    if (normalize(asText(v)) !== normalize(example)) return false;
    compared++;
  }
  return compared > 0;
}
