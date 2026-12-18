import { test } from "node:test";
import assert from "node:assert/strict";
import { answerView } from "../../src/lib/text/chain-diagram";

test("a text flow the AI promised becomes a real diagram", () => {
  const v = answerView("Mononucleosis explained [p.26]. See the diagram below for a quick breakdown: [CMV Infection in Immunocompetent Adult] → [Heterophil-Negative Mononucleosis] → [Fever, Lethargy & Atypical Lymphocytes] [p.26]", false, [26]);
  assert.equal(v.diagram?.nodes.length, 3);
  assert.equal(v.diagram?.edges.length, 2);
  assert.ok(!v.text.includes("→ ["), "chain removed from the text");
  assert.ok(v.text.includes("[p.26]"), "page references kept");
});

test("'see the diagram below' is dropped when nothing can be drawn", () => {
  const v = answerView("CMV is a herpesvirus. See the diagram below for details.", false);
  assert.equal(v.diagram, null);
  assert.equal(v.text, "CMV is a herpesvirus.");
});

test("answers that already have a diagram are left alone", () => {
  assert.equal(answerView("See the diagram below.", true).text, "See the diagram below.");
});
