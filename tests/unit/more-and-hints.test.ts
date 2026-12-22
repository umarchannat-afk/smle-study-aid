import { test } from "node:test";
import assert from "node:assert/strict";
import { studyHints } from "@/lib/content/study-hints";
import { askMore, leastUsedPages } from "@/lib/ai/more";
import type { AIProvider } from "@/lib/ai/provider";

const whitlow = {
  stem: "What would a Tzanck smear of the lesion show?",
  vignette: "A 24-year-old dental assistant has painful grouped vesicles on the index finger for 3 days. She treats patients without gloves. There is no pus on incision.",
  options: ["Multinucleated giant cells", "Gram-positive cocci in clusters", "Branching septate hyphae", "Acid-fast bacilli"],
  answer: 0, topic: "Herpes simplex",
  clues: ["painful grouped vesicles on the index finger", "treats patients without gloves", "no pus on incision"],
  reasoning: ["Grouped vesicles after contact with saliva suggest a herpes infection of the finger.", "Herpes makes infected cells fuse into multinucleated giant cells."],
};

test("a safe AI hint is shown as written", () => {
  const hints = ["Which germ spreads through saliva and causes grouped blisters?", "How does that germ change the skin cells it infects?"];
  assert.deepEqual(studyHints({ ...whitlow, hints }), hints);
});

test("hints that give the answer away are replaced by hints about this case", () => {
  const [a, b] = studyHints({ ...whitlow, hints: ["Look for multinucleated cells on the slide here", "The answer is the giant cells option"] });
  assert.match(a, /painful grouped vesicles on the index finger/);
  assert.match(b, /contact with saliva/);
  for (const h of [a, b]) assert.doesNotMatch(h, /multinucleated|giant/i);
});

test("different cases get different hints, also without clues or reasoning", () => {
  const one = studyHints({ ...whitlow, hints: [] , clues: [], reasoning: [] });
  const two = studyHints({ ...whitlow, hints: [], clues: ["fever"], reasoning: [], vignette: "A 60-year-old man has a chronic cough with night sweats. He lost 8 kg in two months." });
  assert.notDeepEqual(one, two);
  assert.notEqual(one[0], one[1]);
  assert.match(two[0], /lost 8 kg/);
});

const page = (n: number, text: string) => ({ n, text, emphasis: [], imageCount: 0, needsReview: false });
const facts = "Herpes simplex virus stays silent in sensory nerve ganglia and wakes up again when the patient is stressed or sick, page number ";
const ex = { pageCount: 6, pages: [1, 2, 3, 4, 5, 6].map((n) => page(n, facts + n)) } as never;

test("the slides used least are sent first", () => {
  const p = leastUsedPages(ex, [{ pages: [1, 2, 3] }, { pages: [3] }], 480);
  assert.ok(p.length >= 1 && p.every((x) => x.n >= 4), JSON.stringify(p.map((x) => x.n)));
});

test("adding cards makes one request for the missing number and drops repeats", async () => {
  const card = (front: string, back: string) => ({ id: "x", format: "qa", front, back, hints: ["Which part of the nerve is this about?", "What happens there while the patient is well?"], explanation: "It is stated on the slide.", terms: [], topic: "Herpes", pages: [4], clinical: false, highlighted: false });
  const have = [card("Where does herpes simplex stay silent?", "Sensory nerve ganglia")];
  const asked: string[] = [];
  const provider = { name: "mock", model: "m", complete: async (o: { content: string }) => {
    asked.push(o.content);
    return { text: JSON.stringify({ flashcards: [have[0], card("What wakes herpes simplex up again?", "Stress or illness")] }), ms: 1, usage: { inputTokens: 1, outputTokens: 1, model: "m", provider: "mock" } };
  } } as unknown as AIProvider;
  const r = await askMore(provider, "flashcards", ex, have as never, 50);
  assert.equal(asked.length, 1);
  assert.match(asked[0], /return 20 cards/);
  assert.deepEqual(r.items.map((c) => c.back), ["Stress or illness"]);
});
