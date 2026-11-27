/** Arabic translation layer: only human-readable fields are translated; ids, pages and answer keys never change. */
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
process.env.SMLE_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "smle-tr-"));

test("only human-readable strings are extracted; identifiers, answers, enums and crossword answers are not", async () => {
  const { translatableFields } = await import("../../src/lib/translate/engine");
  const mcq = { id: "q3", stem: "Which enzyme conjugates bilirubin?", options: ["UGT1A1", "Heme oxygenase", "Biliverdin reductase", "ALT"], answer: 0, pages: [5], hints: ["It adds glucuronic acid.", "Microsomal enzyme."], priority: "high", provenance: "lecture", diagramId: "d2" };
  const texts = translatableFields(mcq).map((f) => f.text);
  assert.ok(texts.includes("Which enzyme conjugates bilirubin?"));
  assert.ok(texts.includes("Heme oxygenase"));
  assert.ok(!texts.includes("q3") && !texts.includes("high") && !texts.includes("d2") && !texts.includes("UGT1A1"), "ids, enums, references and identifier-like tokens are skipped");
  const crossword = { id: "a1", type: "crossword", title: "Bilirubin words", entries: [{ answer: "LIGANDIN", clue: "Cytosolic binding protein in hepatocytes" }] };
  const cw = translatableFields(crossword).map((f) => f.text);
  assert.ok(cw.includes("Cytosolic binding protein in hepatocytes") && !cw.includes("LIGANDIN"), "crossword answers stay typed letters");
});

test("assembly keeps the exact shape, ids and answer index; coverage counts untranslated strings", async () => {
  const { assemble, translatableFields } = await import("../../src/lib/translate/engine");
  const crypto = await import("node:crypto");
  const h = (s: string) => crypto.createHash("sha1").update(s.trim()).digest("hex").slice(0, 20);
  const mcq = { id: "q1", stem: "What is the normal blood pH range?", options: ["7.35-7.45", "6.8-7.0", "7.6-7.8", "8.0-8.2"], answer: 0, pages: [2] };
  const tm = { [h("What is the normal blood pH range?")]: "ما هو المدى الطبيعي لدرجة حموضة الدم (pH)؟" };
  const a = assemble(mcq, tm);
  assert.equal(a.value.id, "q1");
  assert.equal(a.value.answer, 0);
  assert.deepEqual(a.value.pages, [2]);
  assert.equal(a.value.options[0], "7.35-7.45", "number-only options are not translatable and stay");
  assert.match(a.value.stem, /حموضة/);
  assert.equal(a.total, translatableFields(mcq).length);
  assert.equal(a.translated, 1);
});

test("per-string checks: Arabic required, numbers preserved (Arabic-Indic digits allowed), omissions caught", async () => {
  const { translationProblem } = await import("../../src/lib/translate/engine");
  assert.equal(translationProblem("Normal pH is 7.35 to 7.45.", "الرقم الهيدروجيني الطبيعي بين ٧٫٣٥ و ٧٫٤٥."), null);
  assert.match(translationProblem("Normal pH is 7.35 to 7.45.", "الرقم الهيدروجيني الطبيعي بين 7.3 و 7.45.") ?? "", /numbers/);
  assert.equal(translationProblem("Hepatocytes conjugate bilirubin.", "Hepatocytes conjugate bilirubin."), "not Arabic");
  assert.equal(translationProblem("ALT", "ALT"), null, "a single abbreviation may stay as is");
});
