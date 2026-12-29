// Imports the AbroadRoute IELTS Reading developer kit (banks/*.server.json) into the online
// test: each passage into study_passages, each of its questions into study_questions, linked.
//
// Usage (from the project root, after migration 0046):
//   npm run import:ielts-reading -- --kit "<path>/ielts-developer-handoff" [options]
//
// Options:
//   --status approved|draft   status of NEW questions (default draft). Re-imports keep each
//                             existing question's status, so review decisions are not undone.
//   --exam ielts              exam slug (default ielts); questions go to its "Reading" section
//   --retire-material <id>    set that study material's approved questions back to draft
//                             (e.g. the same passages extracted from a text upload earlier)
//   --dry-run                 check and report only; write nothing
//
// Safe to run again: passages and questions are matched by their kit ids (source_key).

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { isUsableOnline, type BankQuestionRow } from "../src/lib/testPrep/answerKey.ts";

interface KitOption {
  id: string;
  text: string;
}
interface KitQuestion {
  id: string;
  number: number;
  prompt: string;
  acceptedAnswers: string[];
  evidence?: { paragraph: string; quote: string; kind?: string }[];
  explanation?: string;
  options?: KitOption[];
}
interface KitGroup {
  id: string;
  passageId: string;
  type: string;
  instructions: string;
  wordLimit?: number;
  options?: KitOption[];
  context?: string;
  table?: { columns: string[]; rows: string[][] };
  flow?: string[];
  visual?: { assetPath: string; alt: string };
  questions: KitQuestion[];
}
interface KitBank {
  testId: string;
  contentVersion: number | string;
  visibility: string;
  title: string;
  contentStatus: string;
  passages: {
    id: string;
    number: number;
    title: string;
    subtitle?: string;
    paragraphs: { label?: string; text: string }[];
  }[];
  groups: KitGroup[];
}

// ---------- arguments and environment ----------

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
const kitDir = arg("kit");
const status = arg("status") ?? "draft";
const examSlug = arg("exam") ?? "ielts";
const retireMaterial = arg("retire-material");
const dryRun = process.argv.includes("--dry-run");

if (!kitDir) throw new Error('Pass --kit "<path>/ielts-developer-handoff".');
if (!["approved", "draft"].includes(status)) throw new Error("--status must be approved or draft.");

const root = process.cwd();
const env = Object.fromEntries(
  fs
    .readFileSync(path.join(root, ".env.local"), "utf8")
    .split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i), l.slice(i + 1).trim().replace(/^["']|["']$/g, "")];
    }),
);
const key = env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY;
if (!env.NEXT_PUBLIC_SUPABASE_URL || !key) throw new Error("Supabase URL / secret key missing from .env.local.");
const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, key, { auth: { persistSession: false } });

// ---------- mapping ----------

const DIFFICULTY_BY_PASSAGE: Record<number, "easy" | "medium" | "hard"> = { 1: "easy", 2: "medium", 3: "hard" };
const PUBLIC_ASSET_DIR = "/test-prep/ielts";

/** Same as questionHash() in src/lib/studyMaterials/questionExtraction.ts (server-only there). */
function questionHash(question: string): string {
  const normalised = question.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  return crypto.createHash("sha1").update(normalised).digest("hex");
}

/** "A. To prove…", "i. Establishing…"; a bare letter or TRUE/FALSE stays as it is. */
const optionLabel = (o: KitOption) => (o.text.trim() === o.id ? o.id : `${o.id}. ${o.text.trim()}`);

function explanationOf(q: KitQuestion): string | null {
  const evidence = (q.evidence ?? []).map(
    (e) => `Paragraph ${e.paragraph}${e.kind && e.kind !== "support" ? ` (${e.kind})` : ""}: “${e.quote}”`,
  );
  const text = [q.explanation?.trim(), evidence.length ? `Evidence — ${evidence.join(" ")}` : null]
    .filter(Boolean)
    .join("\n");
  return text || null;
}

function questionRow(bank: KitBank, group: KitGroup, q: KitQuestion) {
  const options = q.options ?? group.options ?? null;
  if (options) {
    if (q.acceptedAnswers.length !== 1) throw new Error(`${q.id}: a choice question needs exactly one answer.`);
    const correct = options.find((o) => o.id === q.acceptedAnswers[0]);
    if (!correct) throw new Error(`${q.id}: answer ${q.acceptedAnswers[0]} is not one of the options.`);
    return {
      question_type: "mcq" as const,
      options: options.map(optionLabel),
      answer: optionLabel(correct),
    };
  }
  if (q.acceptedAnswers.some((a) => a.includes("|"))) throw new Error(`${q.id}: an answer contains "|".`);
  // Every accepted wording, "|"-separated, as fill-in-the-blank answers are stored
  return { question_type: "fill_blank" as const, options: [] as string[], answer: q.acceptedAnswers.join("|") };
}

// ---------- import ----------

async function main() {
  const { data: exam, error: examError } = await sb
    .from("test_prep_exams")
    .select("id, name, test_prep_sections(id, name)")
    .eq("slug", examSlug)
    .single();
  if (examError || !exam) throw new Error(`Exam "${examSlug}" not found.`);
  const reading = (exam.test_prep_sections as { id: string; name: string }[]).find(
    (s) => s.name.toLowerCase() === "reading",
  );
  if (!reading) throw new Error(`${exam.name} has no "Reading" section.`);

  const banksDir = path.join(kitDir!, "banks");
  const files = fs.readdirSync(banksDir).filter((f) => f.endsWith(".server.json")).sort();
  if (files.length === 0) throw new Error(`No *.server.json banks in ${banksDir}.`);

  const { data: existingRows, error: existingError } = await sb
    .from("study_questions")
    .select("source_key")
    .not("source_key", "is", null);
  if (existingError) {
    if (!dryRun) throw new Error(`Is migration 0046 applied? ${existingError.message}`);
    // A dry run still checks every passage and question
    console.warn(`Note: ${existingError.message} — run migration 0046 before importing.`);
  }
  const existing = new Set((existingRows ?? []).map((r) => r.source_key as string));

  let passageCount = 0;
  let inserted = 0;
  let updated = 0;

  for (const file of files) {
    const bank = JSON.parse(fs.readFileSync(path.join(banksDir, file), "utf8")) as KitBank;
    if (bank.visibility !== "server_only") throw new Error(`${file}: not a server (answer-key) bank.`);
    console.log(`\n${bank.testId} — ${bank.title} (${bank.contentStatus})`);

    for (const passage of bank.passages) {
      const groups = bank.groups.filter((g) => g.passageId === passage.id);
      const difficulty = DIFFICULTY_BY_PASSAGE[passage.number] ?? null;

      const questionGroups = groups.map((g) => {
        let visual = null;
        if (g.visual) {
          const file = path.basename(g.visual.assetPath);
          if (!fs.existsSync(path.join(root, "public", PUBLIC_ASSET_DIR, file))) {
            throw new Error(`${g.id}: copy ${g.visual.assetPath} to public${PUBLIC_ASSET_DIR}/${file} first.`);
          }
          visual = { src: `${PUBLIC_ASSET_DIR}/${file}`, alt: g.visual.alt };
        }
        return {
          key: g.id,
          type: g.type,
          instructions: g.instructions,
          wordLimit: g.wordLimit ?? null,
          context: g.context ?? null,
          table: g.table ?? null,
          flow: g.flow ?? null,
          visual,
        };
      });

      const passageRow = {
        exam_id: exam.id,
        section_id: reading.id,
        source_key: passage.id,
        title: passage.title,
        subtitle: passage.subtitle ?? null,
        paragraphs: passage.paragraphs.map((p) => ({ label: p.label ?? null, text: p.text })),
        question_groups: questionGroups,
        difficulty,
        source_note: `${bank.title} · ${bank.testId} v${bank.contentVersion} · ${bank.contentStatus}`,
        updated_at: new Date().toISOString(),
      };

      const rows = groups.flatMap((g) =>
        g.questions.map((q) => ({
          ...questionRow(bank, g, q),
          question: q.prompt.trim(),
          explanation: explanationOf(q),
          topic: passage.title,
          difficulty,
          exam_id: exam.id,
          section_id: reading.id,
          material_id: null,
          origin: "extract",
          question_hash: questionHash(q.prompt),
          passage_group: g.id,
          passage_order: q.number,
          source_key: q.id,
        })),
      );

      // The online test must be able to mark every imported question
      for (const r of rows) {
        const check: BankQuestionRow = {
          id: r.source_key,
          section_id: r.section_id,
          topic: r.topic,
          question_type: r.question_type,
          difficulty: r.difficulty,
          question: r.question,
          options: r.options,
          answer: r.answer,
          explanation: r.explanation,
          passage_id: "check",
          passage_group: r.passage_group,
          passage_order: r.passage_order,
        };
        if (!isUsableOnline(check)) throw new Error(`${r.source_key}: the online test could not mark this question.`);
      }

      const fresh = rows.filter((r) => !existing.has(r.source_key));
      const known = rows.filter((r) => existing.has(r.source_key));
      console.log(
        `  Passage ${passage.number} (${difficulty}): "${passage.title}" — ${rows.length} questions in ${groups.length} groups` +
          ` (${fresh.length} new, ${known.length} updated)`,
      );
      passageCount += 1;
      inserted += fresh.length;
      updated += known.length;
      if (dryRun) continue;

      const { data: saved, error: passageError } = await sb
        .from("study_passages")
        .upsert(passageRow, { onConflict: "source_key" })
        .select("id")
        .single();
      if (passageError || !saved) throw new Error(`${passage.id}: ${passageError?.message ?? "not saved"}`);

      // New questions get --status; existing ones keep the status a reviewer gave them
      if (fresh.length) {
        const { error } = await sb
          .from("study_questions")
          .insert(fresh.map((r) => ({ ...r, passage_id: saved.id, status })));
        if (error) throw new Error(`${passage.id} questions: ${error.message}`);
      }
      if (known.length) {
        const { error } = await sb
          .from("study_questions")
          .upsert(
            known.map((r) => ({ ...r, passage_id: saved.id, updated_at: new Date().toISOString() })),
            { onConflict: "source_key" },
          );
        if (error) throw new Error(`${passage.id} questions: ${error.message}`);
      }
    }
  }

  let retired = 0;
  if (retireMaterial) {
    if (dryRun) {
      const { count } = await sb
        .from("study_questions")
        .select("id", { count: "exact", head: true })
        .eq("material_id", retireMaterial)
        .eq("status", "approved");
      retired = count ?? 0;
    } else {
      const { data, error } = await sb
        .from("study_questions")
        .update({ status: "draft", updated_at: new Date().toISOString() })
        .eq("material_id", retireMaterial)
        .eq("status", "approved")
        .select("id");
      if (error) throw new Error(`Retiring material questions: ${error.message}`);
      retired = data?.length ?? 0;
    }
  }

  console.log(
    `\n${dryRun ? "[dry run] would import" : "Imported"} ${passageCount} passages: ${inserted} new questions (${status}), ` +
      `${updated} updated.${retireMaterial ? ` ${retired} questions of material ${retireMaterial} set to draft.` : ""}`,
  );
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  // Not process.exit(): let pending network handles close (exiting early asserts on Windows)
  process.exitCode = 1;
});
