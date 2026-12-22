import { test } from "node:test";
import assert from "node:assert/strict";
import { buildRadar, planFor, questionsFor } from "../../src/lib/content/radar";

const kw = (id: string, term: string, pages: number[], emphasis = ["bold"], sentence = "") => ({ id, term, definition: "d", sentence, emphasis, pages });
const base = {
  pages: [{ n: 1, title: "Title: X" }, { n: 2, title: "Causes" }, { n: 3, title: "Diagnosis" }, { n: 4, title: "Summary" }, { n: 5, title: "Treatment" }, { n: 6, title: "References" }],
  pageText: [{ n: 1, text: "Urease" }, { n: 2, text: "Urease enzyme splits urea" }, { n: 3, text: "Urease test. Histology is the gold standard" }, { n: 4, text: "Urease and histology" }, { n: 5, text: "Antacids" }, { n: 6, text: "Book" }],
};

test("repeated, recapped and 'gold standard' points beat a plain bold word", () => {
  const r = buildRadar({ ...base, keywords: [kw("plain", "Antacids", [5]), kw("gold", "Histology", [3], ["bold", "color"], "Histology is the gold standard."), kw("rep", "Urease", [2, 3])] });
  assert.equal(r.points[0].id, "gold");
  assert.equal(r.points.at(-1)!.id, "plain");
  assert.ok(r.points[0].signals.some((s) => s.kind === "word" && s.text === "gold standard"));
  assert.ok(r.points.find((p) => p.id === "rep")!.signals.some((s) => s.kind === "repeat" && s.n === 3));
});
test("if everything is coloured, colour stops counting", () => {
  const one = buildRadar({ ...base, keywords: [kw("a", "Antacids", [5], ["color"]), ...["Alpha", "Beta", "Gamma"].map((t) => kw(t, t, [2]))] }).points.find((p) => p.id === "a")!.score;
  const many = buildRadar({ ...base, keywords: [kw("a", "Antacids", [5], ["color"]), ...["Alpha", "Beta", "Gamma"].map((t) => kw(t, t, [2], ["color"]))] }).points.find((p) => p.id === "a")!.score;
  assert.ok(one > many);
});
test("title and reference slides never get heat; the plan is the hottest slides in lecture order", () => {
  const r = buildRadar({ ...base, keywords: [kw("t", "Cover word", [1, 6]), kw("gold", "Histology", [3], ["color"], "gold standard"), kw("u", "Urease", [2])] });
  assert.deepEqual(r.slides.filter((s) => s.heat === 0).map((s) => s.n), [1, 4, 5, 6]);
  assert.deepEqual(planFor(r.slides, 10).slides, [2, 3]);
  assert.equal(planFor(r.slides, 60).share, 100);
  assert.deepEqual(planFor(r.slides, 5).slides, [3]);
});
test("a question counts for a point only when it is about that term on that slide", () => {
  const q = (id: string, stem: string, pages: number[]) => ({ id, stem, options: ["a", "b", "c", "d"], answer: 0, explanation: "", takeaway: "", pages });
  assert.deepEqual(questionsFor({ term: "Histology (biopsy)", pages: [3] }, [q("1", "Is histology best?", [3]), q("2", "Is histology best?", [9]), q("3", "Other", [3])]).map((x) => x.id), ["1"]);
});
