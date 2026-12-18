import { test } from "node:test";
import assert from "node:assert/strict";
import { SaudiLens, cleanSaudi } from "../../src/lib/schema/saudi";
import { DEMO_SAUDI } from "../../src/lib/content/demo-saudi";

test("the demo Saudi Lens is valid and every answer points at a real option", () => {
  assert.ok(SaudiLens.safeParse(DEMO_SAUDI).success);
  for (const q of DEMO_SAUDI.mcqs) assert.ok(q.answer < q.options.length);
});

test("cleanSaudi keeps real pages, fixes letter answers and option prefixes, maps unknown tags", () => {
  const raw = { lens: { ...DEMO_SAUDI,
    points: [{ ...DEMO_SAUDI.points[0], tag: "travel", pages: [6, 99, 6, 0], check: "true" }, ...DEMO_SAUDI.points.slice(1), { title: "broken" }],
    mcqs: [{ ...DEMO_SAUDI.mcqs[0], answer: "B", options: ["A) Rotavirus", "B) Norovirus", "C. Adenovirus", "D: Hepatitis A"] }, ...DEMO_SAUDI.mcqs.slice(1)] } };
  const out = cleanSaudi(raw, 30);
  assert.ok(out);
  assert.equal(out.points.length, DEMO_SAUDI.points.length);
  assert.equal(out.points[0].tag, "saudi");
  assert.equal(out.points[0].check, true);
  assert.deepEqual(out.points[0].pages, [6]);
  assert.equal(out.mcqs[0].answer, 1);
  assert.deepEqual(out.mcqs[0].options, ["Rotavirus", "Norovirus", "Adenovirus", "Hepatitis A"]);
});

test("cleanSaudi drops questions whose answer is not an option, and rejects thin answers", () => {
  const bad = { ...DEMO_SAUDI, mcqs: [{ ...DEMO_SAUDI.mcqs[0], options: DEMO_SAUDI.mcqs[0].options, answer: 4 }, ...DEMO_SAUDI.mcqs.slice(1)] };
  assert.equal(cleanSaudi(bad, 30)?.mcqs.length, 2);
  assert.equal(cleanSaudi({ why: "Too short", points: [], traps: [], mcqs: [] }, 30), null);
  assert.equal(cleanSaudi("not json", 30), null);
});
