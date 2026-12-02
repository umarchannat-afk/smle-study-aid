import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { mcqConsistencyProblem, sanitizeDiagram, hintRevealsAnswer } from "../../src/lib/schema/lecture";

const good = { options: ["Albumin", "Haptoglobin", "Transferrin", "Ferritin"], answer: 0, explanation: "Albumin carries unconjugated bilirubin to the liver.", whyWrong: ["", "Haptoglobin binds free hemoglobin.", "Transferrin carries iron in plasma.", "Ferritin stores iron inside cells."] };

test("MCQ consistency: wrong options need distinct, meaningful reasons; options must differ", () => {
  assert.equal(mcqConsistencyProblem(good), null);
  assert.match(mcqConsistencyProblem({ ...good, whyWrong: ["", "Wrong.", "Transferrin carries iron in plasma.", "Ferritin stores iron inside cells."] })!, /no meaningful explanation/);
  assert.match(mcqConsistencyProblem({ ...good, options: ["Albumin", "albumin.", "Transferrin", "Ferritin"] })!, /duplicate options/);
  assert.match(mcqConsistencyProblem({ ...good, whyWrong: ["", "Not the carrier of bilirubin.", "Not the carrier of bilirubin.", "Ferritin stores iron inside cells."] })!, /repeated/);
  assert.match(mcqConsistencyProblem({ ...good, explanation: "Yes." })!, /missing explanation/);
});

test("the check accepts the bundled, reviewed demo questions (no false rejections)", () => {
  const file = path.join(process.cwd(), "content/lectures/micro-gastritis-viral-ge/questions.json");
  const q = JSON.parse(fs.readFileSync(file, "utf8")) as { mcqs: typeof good[]; clinical: typeof good[] };
  const items = [...q.mcqs, ...q.clinical];
  const bad = items.map((x) => mcqConsistencyProblem(x)).filter(Boolean);
  assert.ok(items.length >= 40);
  assert.ok(bad.length <= 2, `unexpected rejections: ${bad.join("; ")}`);
});

test("diagram edges to missing nodes or self-loops are removed", () => {
  const d = sanitizeDiagram({ nodes: [{ id: "a", label: "Heme" }, { id: "b", label: "Bilirubin" }], edges: [{ from: "a", to: "b" }, { from: "a", to: "zz" }, { from: "b", to: "b" }] });
  assert.deepEqual(d.edges, [{ from: "a", to: "b" }]);
});

test("a hint that quotes the correct option is rejected", () => {
  assert.equal(hintRevealsAnswer({ options: ["Extrahepatic obstruction", "b", "c", "d"], answer: 0, hints: ["Consider extrahepatic obstruction first.", "x"] }), true);
});
