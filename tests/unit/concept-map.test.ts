import { test } from "node:test";
import assert from "node:assert/strict";
import { conceptMap, nameLinks } from "@/lib/content/concept-map";

const c = (i: number, concept: string, pages: number[]) => ({ id: `c${i}`, concept, simple: `${concept} in simple words.`, pages });
const concepts = [c(1, "VZV latency in ganglia", [1]), c(2, "Tzanck smear diagnosis", [2]), c(3, "Shingles reactivation", [1])];
const l = (from: string, to: string, relation = "leads_to") => ({ id: from + to, from, to, relation, explanation: "e", pages: [1] });

test("codes become concept names; a code that fits nothing is left out", () => {
  assert.deepEqual(nameLinks(concepts, [l("c1", "c3"), l("vzv_latency", "tzanck_smear"), l("c1", "c99")]).map((x) => [x.from, x.relation, x.to]), [
    ["VZV latency in ganglia", "leads to", "Shingles reactivation"], ["VZV latency in ganglia", "leads to", "Tzanck smear diagnosis"]]);
});
test("no boxes overlap, circles are handled, and every concept has a place", () => {
  const many = Array.from({ length: 14 }, (_, i) => c(i + 1, `Topic number ${i} with a rather long descriptive name`, [i % 4]));
  const m = conceptMap(many, [l("c1", "c2"), l("c2", "c3"), l("c3", "c1"), l("c4", "c5"), l("c1", "c6")]);
  assert.equal(m.nodes.length, 14);
  m.nodes.forEach((a, i) => m.nodes.slice(i + 1).forEach((b) => assert.ok(Math.abs(a.x - b.x) >= 208 || Math.abs(a.y - b.y) >= 58, `${a.label} / ${b.label}`)));
  assert.ok(m.nodes.every((n) => n.y >= 0 && n.y + 58 <= m.height && n.x + 208 <= m.width));
});
