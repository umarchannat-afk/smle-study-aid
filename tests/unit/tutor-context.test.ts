import assert from "node:assert/strict";
import test from "node:test";
import { contextualTutorQuestion, offlineAnswer } from "../../src/lib/tutor";
import type { StudyContent } from "../../src/lib/schema/lecture";

const study = {
  pages: [], keywords: [], concepts: [], interlinks: [],
  summaries: { mnemonics: [], traps: [], comparisonTables: [], fiveMinute: [] },
  diagrams: [{ id: "bilirubin-flow", title: "Bilirubin transport", caption: "Albumin carries bilirubin to the liver", nodes: [{ id: "blood", label: "Bilirubin in plasma" }, { id: "liver", label: "Uptake into hepatocyte" }], edges: [], legend: [], pages: [4] }],
} as unknown as StudyContent;

test("diagram quick action uses the prior question as its topic", () => {
  assert.equal(contextualTutorQuestion("diagram", "", "Why does bilirubin bind albumin?"), "Why does bilirubin bind albumin?");
  assert.equal(contextualTutorQuestion("ask", "", "Why does bilirubin bind albumin?"), "");
});

test("diagram retrieval recognizes an Arabic bilirubin and albumin question", () => {
  const response = offlineAnswer(study, "diagram", "ليش البيليروبين يرتبط بالألبومين؟");
  assert.equal(response.diagramId, "bilirubin-flow");
  assert.deepEqual(response.pages, [4]);
});
