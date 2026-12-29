// Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import {
  buildMasterTemplate,
  buildTemplate,
  openWorkbook,
  parseSheet,
  parseWorkbook,
  planMasterSheets,
} from "../src/lib/excelImport/workbook.ts";
import type { ImportRefs, ImportSpec } from "../src/lib/excelImport/specs.ts";

const refs: ImportRefs = {
  countries: [
    { id: "de", name: "Germany", slug: "germany" },
    { id: "ca", name: "Canada", slug: "canada" },
  ],
  programs: [{ id: "ms", name: "Master of Science", slug: "ms" }],
  universities: [
    {
      id: "11111111-2222-3333-4444-555555555555",
      name: "University of Toronto",
      slug: "university-of-toronto",
      label: "University of Toronto",
    },
    { id: "22222222-2222-3333-4444-555555555555", name: "Trinity College", slug: "trinity-college-dublin", label: "Trinity College (Ireland)" },
    { id: "33333333-2222-3333-4444-555555555555", name: "Trinity College", slug: "trinity-college-toronto", label: "Trinity College (Canada)" },
  ],
  cities: [
    { id: "munich", name: "Munich", countryId: "de" },
    { id: "toronto", name: "Toronto", countryId: "ca" },
  ],
  settings: [{ key: "contact_email", label: "General contact email" }],
};

const spec: ImportSpec = {
  id: "test-sheet",
  title: "Test Sheet",
  description: "For tests.",
  mode: "add",
  blankMeans: "Not provided.",
  columns: [
    { key: "name", header: "Name", type: "text", required: true, maxLength: 20, example: "Example name" },
    { key: "countryId", header: "Country", type: "country", required: true, example: "Germany" },
    { key: "universityId", header: "University", type: "university" },
    { key: "year", header: "Year", type: "integer", min: 2000, max: 2100, example: 2027 },
    { key: "deadline", header: "Deadline", type: "date", example: "2027-01-15" },
    { key: "rolling", header: "Rolling", type: "boolean", example: false },
    {
      key: "kind",
      header: "Kind",
      type: "enum",
      options: [
        { value: "full", label: "Fully Funded" },
        { value: "partial", label: "Partial" },
      ],
    },
    {
      key: "levels",
      header: "Levels",
      type: "enum",
      multi: true,
      options: [
        { value: "masters", label: "Master's" },
        { value: "phd", label: "PhD" },
      ],
    },
    { key: "intakes", header: "Intakes", type: "list" },
  ],
  toRequest: (values) => ({ url: "/x", method: "POST", body: values }),
};

async function template(): Promise<ArrayBuffer> {
  return (await buildTemplate(spec, refs)).arrayBuffer();
}

test("the sample has headings, hints, an example, dropdowns and the reference lists", async () => {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await template());
  assert.deepEqual(wb.worksheets.map((s) => s.name), ["Instructions", "Data", "Lists"]);

  const data = wb.getWorksheet("Data")!;
  assert.equal(data.getCell("A1").value, "Name *");
  assert.equal(data.getCell("C1").value, "University");
  assert.match(String(data.getCell("A2").value), /^Required/);
  assert.equal(data.getCell("A3").value, "Example name");
  // A multi-value column lists its allowed values in its hint
  assert.match(String(data.getCell("H2").value), /Allowed: Master's, PhD/);

  // Fixed lists refuse other values; a university that isn't listed only warns
  assert.equal(data.getCell("B4").dataValidation?.type, "list");
  assert.equal(data.getCell("B4").dataValidation?.errorStyle ?? "stop", "stop");
  assert.equal(data.getCell("C4").dataValidation?.type, "list");
  assert.equal(data.getCell("C4").dataValidation?.errorStyle, "warning");
  assert.equal(data.getCell("F4").dataValidation?.formulae?.[0], '"Yes,No"');
  // Every cell explains itself and is checked as it is typed
  assert.equal(data.getCell("A4").dataValidation?.type, "textLength");
  assert.equal(data.getCell("A4").dataValidation?.formulae?.[0], 20);
  assert.equal(data.getCell("A4").dataValidation?.promptTitle, "Name");
  assert.equal(data.getCell("D4").dataValidation?.type, "whole");
  assert.deepEqual(data.getCell("D4").dataValidation?.formulae, [2000, 2100]);
  assert.equal(data.getCell("E4").dataValidation?.type, "date");
  // Multi-value columns can't have a dropdown
  assert.equal(data.getCell("H4").dataValidation?.type, "textLength");

  const lists = wb.getWorksheet("Lists")!;
  assert.equal(lists.state, "hidden");
  assert.equal(lists.getCell("A1").value, "Countries");
  assert.equal(lists.getCell("B1").value, "Universities");
  assert.equal(lists.getCell("A2").value, "Germany"); // in the order given
  assert.equal(lists.getCell("B2").value, "University of Toronto");
  assert.equal(lists.getCell("B3").value, "Trinity College (Ireland)");
});

const picks: ImportSpec = {
  id: "picks",
  title: "Picks",
  description: "For tests.",
  mode: "add-or-update",
  blankMeans: "Unchanged.",
  columns: [
    { key: "university", header: "University", type: "university-or-new", required: true },
    { key: "city", header: "City", type: "city", mustExist: true },
    { key: "setting", header: "Setting", type: "setting" },
    { key: "currency", header: "Currency", type: "text", suggestions: ["INR", "EUR"] },
    { key: "uni", header: "Linked university", type: "university" },
  ],
  toRequest: (values) => ({ url: "/x", method: "POST", body: values }),
};

test("existing entries are picked by name; new ones are allowed only where they can be added", async () => {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await (await buildTemplate(picks, refs)).arrayBuffer());
  const data = wb.getWorksheet("Data")!;
  // New universities and other currencies are accepted with a note; settings must be listed
  assert.equal(data.getCell("A4").dataValidation?.errorStyle, "information");
  assert.equal(data.getCell("B4").dataValidation?.errorStyle, "warning");
  assert.equal(data.getCell("C4").dataValidation?.errorStyle ?? "stop", "stop");
  assert.equal(data.getCell("D4").dataValidation?.errorStyle, "information");
  const lists = wb.getWorksheet("Lists")!;
  const headings: string[] = [];
  lists.getRow(1).eachCell((c) => headings.push(String(c.value)));
  assert.deepEqual(headings, ["Universities", "Cities", "Settings", "Currency"]);

  data.getRow(4).values = ["Trinity College (Canada)", "toronto", "General contact email", "CHF", "University of Toronto"];
  data.getRow(5).values = ["A Brand New University", "Atlantis", "No such setting", "", "Nowhere University"];
  data.getRow(6).values = ["Trinity College"];
  const parsed = await parseWorkbook((await wb.xlsx.writeBuffer()) as ArrayBuffer, picks, refs);

  assert.deepEqual(parsed.rows[0].errors, []);
  assert.deepEqual(parsed.rows[0].values, {
    university: { slug: "trinity-college-toronto" },
    city: "Toronto",
    setting: "contact_email",
    currency: "CHF",
    uni: "11111111-2222-3333-4444-555555555555",
  });
  assert.deepEqual(parsed.rows[1].values, { university: { newName: "A Brand New University" } });
  assert.equal(parsed.rows[1].errors.length, 3);
  assert.match(parsed.rows[1].errors[0], /"Atlantis" is not a city on the site yet/);
  assert.match(parsed.rows[1].errors[2], /"Nowhere University" is not a university on the site/);
  // A shared name must be picked with its country
  assert.match(parsed.rows[2].errors[0], /matches 2 universities called "Trinity College"/);
});

test("an untouched sample has no rows to import", async () => {
  const parsed = await parseWorkbook(await template(), spec, refs);
  assert.equal(parsed.rows.length, 0);
  assert.match(parsed.fileErrors[0], /No rows found/);
});

test("filled-in rows are typed, and problems are reported by row number", async () => {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await template());
  const data = wb.getWorksheet("Data")!;
  data.getRow(4).values = [
    "DAAD",
    "germany", // slug works as well as the name
    "university-of-toronto",
    2027,
    new Date(Date.UTC(2027, 0, 15)),
    "Yes",
    "Partial",
    "Master's, phd",
    "Fall, Winter",
  ];
  data.getRow(5).values = ["Second", "Canada", "", "", "15/02/2027", "no"];
  data.getRow(6).values = [
    "A name that is far too long",
    "Atlantis",
    "unknown-uni",
    1999,
    "31/02/2027",
    "maybe",
    "Lots",
    "Bachelor's",
  ];
  data.getRow(8).values = ["", "Germany"]; // required name missing
  const filled = await wb.xlsx.writeBuffer();

  const parsed = await parseWorkbook(filled as ArrayBuffer, spec, refs);
  assert.deepEqual(parsed.fileErrors, []);
  assert.deepEqual(
    parsed.rows.map((r) => r.rowNumber),
    [4, 5, 6, 8],
  );

  const [first, second, bad, missing] = parsed.rows;
  assert.deepEqual(first.errors, []);
  assert.deepEqual(first.values, {
    name: "DAAD",
    countryId: "de",
    universityId: "11111111-2222-3333-4444-555555555555",
    year: 2027,
    deadline: "2027-01-15",
    rolling: true,
    kind: "partial",
    levels: ["masters", "phd"],
    intakes: ["Fall", "Winter"],
  });

  assert.deepEqual(second.errors, []);
  assert.deepEqual(second.values, {
    name: "Second",
    countryId: "ca",
    deadline: "2027-02-15", // day first
    rolling: false,
  });

  assert.equal(bad.errors.length, 8);
  assert.ok(bad.errors.includes("Name must be at most 20 characters"));
  assert.ok(bad.errors.includes('Country unknown country "Atlantis"'));
  assert.ok(bad.errors.includes("Year must be at least 2000"));
  assert.ok(bad.errors.includes("Deadline must be a date like 2027-01-15"));
  assert.ok(bad.errors.includes("Rolling must be Yes or No"));

  assert.deepEqual(missing.errors, ["Name is required"]);
});

test("a sample from another page is refused", async () => {
  const other = await buildTemplate({ ...spec, id: "other-sheet" }, refs);
  const parsed = await parseWorkbook(await other.arrayBuffer(), spec, refs);
  assert.equal(parsed.rows.length, 0);
  assert.match(parsed.fileErrors[0], /sample for "other-sheet"/);
});

const second: ImportSpec = {
  ...spec,
  id: "second-sheet",
  title: "A title that is much longer than thirty-one characters",
  columns: [
    { key: "label", header: "Label", type: "text", required: true },
    { key: "countryId", header: "Country", type: "country" },
  ],
};

test("master sheet names are valid, unique and in order", () => {
  const plans = planMasterSheets([spec, second, { ...spec, id: "copy" }, { ...spec, id: "x", title: "Lists" }]);
  assert.deepEqual(
    plans.map((p) => p.sheetName),
    ["Test Sheet", "A title that is much longer tha", "Test Sheet 2", "Lists 2"],
  );
  assert.ok(plans.every((p) => p.sheetName.length <= 31));
});

test("the master file has a sheet per spec, shared lists, and each sheet reads on its own", async () => {
  const blob = await buildMasterTemplate([spec, second], refs);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await blob.arrayBuffer());
  assert.deepEqual(wb.worksheets.map((s) => s.name), [
    "Instructions",
    "Test Sheet",
    "A title that is much longer tha",
    "Lists",
  ]);
  // One Countries list, used by both sheets
  const lists = wb.getWorksheet("Lists")!;
  const headings: string[] = [];
  lists.getRow(1).eachCell((c) => headings.push(String(c.value)));
  assert.equal(headings.filter((h) => h === "Countries").length, 1);
  const secondSheet = wb.getWorksheet("A title that is much longer tha")!;
  assert.equal(
    secondSheet.getCell("B4").dataValidation?.formulae?.[0],
    wb.getWorksheet("Test Sheet")!.getCell("B4").dataValidation?.formulae?.[0],
  );

  secondSheet.getRow(4).values = ["First label", "Canada"];
  secondSheet.getRow(5).values = ["", "Narnia"];
  const filled = await wb.xlsx.writeBuffer();

  const opened = await openWorkbook(filled as ArrayBuffer);
  assert.ok(!("error" in opened));
  if ("error" in opened) return;
  assert.equal(opened.templateId, "master");

  const [firstPlan, secondPlan] = planMasterSheets([spec, second]);
  const empty = parseSheet(opened.workbook.getWorksheet(firstPlan.sheetName)!, spec, refs);
  assert.equal(empty.empty, true);

  const parsed = parseSheet(opened.workbook.getWorksheet(secondPlan.sheetName)!, second, refs);
  assert.deepEqual(parsed.fileErrors, []);
  assert.deepEqual(parsed.rows[0].values, { label: "First label", countryId: "ca" });
  assert.deepEqual(parsed.rows[1].errors, ['Country unknown country "Narnia"', "Label is required"]);
});

test("a page import refuses the master file", async () => {
  const blob = await buildMasterTemplate([spec, second], refs);
  const parsed = await parseWorkbook(await blob.arrayBuffer(), spec, refs);
  assert.match(parsed.fileErrors[0], /master file/);
});

test("a file missing a required column is refused", async () => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Data");
  ws.getRow(1).values = ["Name", "Year"];
  ws.getRow(2).values = ["Something", 2027];
  const buffer = await wb.xlsx.writeBuffer();
  const parsed = await parseWorkbook(buffer as ArrayBuffer, spec, refs);
  assert.match(parsed.fileErrors[0], /Required column missing from row 1: Country/);
});
