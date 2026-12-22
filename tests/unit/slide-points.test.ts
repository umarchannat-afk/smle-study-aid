import { test } from "node:test";
import assert from "node:assert/strict";
import { guideNotes, missingPoints, pointCount, slidePoints } from "@/lib/content/slide-points";
import { isWeakRecall, smartRecall } from "@/lib/content/smart-recall";
import { joinPoints, withPoints } from "@/lib/content/more-points";
import { askPoints, batchOf } from "@/lib/ai/points";
import type { AIProvider } from "@/lib/ai/provider";

const text = `Lymph node
6
Lymphadenitis:
• Inflammation of the lymph node(s) due to an underlying infection, leading
to pain, tenderness and lymphadenopathy
• Some infections produce distinctive patterns:
• Ex: Infectious mononucleosis; Cat scratch disease
• In clinical practice, the distinction between lymphadenopathy and
lymphadenitis is rarely made.`;
const ways = ["The node is inflamed.", "Like a busy guard station.", "Infection leads to swelling.", "The patient feels a sore lump.", "If an exam mentions a painful swollen node, think lymphadenitis."];
const page = {
  n: 6, title: "Lymphadenitis", essentials: ["Specific infections such as cat scratch disease create unique patterns."],
  sentences: [{ id: "p6-s1", source: "Inflammation of the lymph node(s) due to an underlying infection, leading to pain, tenderness and lymphadenopathy", provenance: "lecture" as const, paraphrases: ways, why: "Immune cells rush to the node. The node swells and stretches its cover, and this hurts." }],
  terms: [], examTrap: "Do not call every swollen node a cancer.",
  recall: [
    { q: "What does the slide list immediately before “Some infections produce distinctive patterns:”?", a: "to pain, tenderness and lymphadenopathy" },
    { q: "Inflammation of the _____(s) due to an underlying infection, leading", a: "Lymph node" },
    { q: "Which cells rush to an infected node?", a: "Immune cells" },
  ],
};
const study = {
  concepts: [], interlinks: [], keywords: [],
  summaries: { triggers: [], traps: [], master: [], flowcharts: [], comparisonTables: [{ title: "Acute or chronic", columns: ["Feature", "Acute", "Chronic"], rows: [["Pain", "Painful nodes", "Not painful"]], pages: [6] }] },
} as never;

test("wrapped PDF lines are joined into whole points; titles, numbers and headings are not points", () => {
  assert.deepEqual(slidePoints(text, "Lymphadenitis"), [
    "Inflammation of the lymph node(s) due to an underlying infection, leading to pain, tenderness and lymphadenopathy",
    "Ex: Infectious mononucleosis; Cat scratch disease",
    "In clinical practice, the distinction between lymphadenopathy and lymphadenitis is rarely made.",
  ]);
});

test("a slide with one explained point is not complete", () => {
  assert.equal(missingPoints(page, text).length, 2);
  const c = pointCount([page], [{ n: 6, text }]);
  assert.deepEqual([c.explained, c.total], [1, 3]);
  assert.match(guideNotes(c.missing.get(6)![0], page, study)[0], /cat scratch disease create unique patterns/);
});

test("recall asks about the medicine, never about the order of the slide", () => {
  assert.ok(isWeakRecall(page.recall[0].q, page.recall[0].a) && isWeakRecall(page.recall[1].q, page.recall[1].a));
  const cards = smartRecall(page, study);
  assert.ok(cards.length >= 5);
  assert.ok(cards.every((c) => !/immediately|_{2,}/.test(c.q)));
  assert.deepEqual(new Set(cards.map((c) => c.kind)), new Set(["clue", "why", "compare", "trap", "fact"]));
  assert.match(cards[0].q, /a painful swollen node/);
  assert.match(cards[0].a, /^Lymphadenitis\./);
  assert.match(cards.find((c) => c.kind === "compare")!.a, /Acute: Painful nodes\. Chronic: Not painful\./);
});

test("one request explains the skipped points of several slides, and a heading is set aside", async () => {
  const other = { ...page, n: 7, sentences: [] };
  const sources = [{ n: 6, text }, { n: 7, text: "• Virus stays silent in the monocytes\n• Table one of two" }];
  const points = batchOf(pointCount([page, other], sources).missing);
  assert.deepEqual(points.map((p) => p.id), ["6.1", "6.2", "7.1", "7.2"]);
  let calls = 0;
  const provider = { complete: async (o: { content: string }) => {
    calls++;
    assert.match(o.content, /\[7\.1\] \(slide 7\) Virus stays silent in the monocytes/);
    return { text: JSON.stringify({ points: [
      { id: "6.1", ways, why: "Each germ leaves its own mark.", q: "Why do two germs look different in the node?", a: "Each germ causes its own reaction" },
      { id: "6.2", ways: ["too few"] }, { id: "7.1", ways, why: "" }, { id: "7.2", skip: true }, { id: "99.9", ways },
    ] }), usage: {} };
  } } as unknown as AIProvider;
  const { made } = await askPoints(provider, points, sources);
  assert.equal(calls, 1);
  const pages = withPoints([page, other], made, (n) => sources.find((s) => s.n === n)!.text);
  assert.deepEqual(pages[0].sentences.map((s) => s.id), ["p6-s1", "p6-x1"]);
  assert.deepEqual(pages[0].recall[0].a, "Each germ causes its own reaction");
  const left = pointCount(pages, sources);
  assert.deepEqual([...left.missing.keys()], [6], "only the unusable answer is still open");
  assert.equal(left.missing.get(6)!.length, 1);
  const twice = joinPoints(made, made);
  assert.equal(twice["6"].sentences.length, 1);
});
