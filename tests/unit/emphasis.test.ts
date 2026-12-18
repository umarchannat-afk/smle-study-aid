import assert from "node:assert/strict";
import test from "node:test";
import { findEmphasisKeyword } from "../../src/lib/emphasis";
import type { Keyword } from "../../src/lib/schema/lecture";

const keywords: Keyword[] = [
  { id: "ligandin", term: "Ligandin", emphasis: ["bold"], category: "protein", definition: "Intracellular liver protein that binds bilirubin after facilitated diffusion.", sentence: "Bilirubin enters by facilitated diffusion and binds ligandin.", clue: "", answer: "", pages: [4], difficulty: 1, confusedWith: [] },
  { id: "facilitated", term: "Facilitated diffusion", emphasis: ["bold"], category: "transport", definition: "Passive transport through a membrane carrier.", sentence: "Bilirubin enters by facilitated diffusion.", clue: "", answer: "", pages: [4], difficulty: 1, confusedWith: [] },
];

test("emphasized phrases match keyword names, not incidental words in definitions", () => {
  assert.equal(findEmphasisKeyword("facilitated", keywords)?.id, "facilitated");
  assert.equal(findEmphasisKeyword("diffusion", keywords)?.id, "facilitated");
  assert.equal(findEmphasisKeyword("ligandin", keywords)?.id, "ligandin");
});

test("a generic heading is not given an unrelated keyword's meaning", () => {
  const kw = (id: string, term: string, pages: number[]) => ({ ...keywords[0], id, term, pages });
  const list = [kw("noro-dx", "Norovirus diagnosis: clinical + stool PCR", [20]), kw("rods", "Gram-negative rods (comma, S-shaped, spiral-shaped)", [4])];
  assert.equal(findEmphasisKeyword("Clinical Findings", list, 6), undefined);
  assert.equal(findEmphasisKeyword("comma", list, 4)?.id, "rods", "a partial match on the same slide still counts");
  assert.equal(findEmphasisKeyword("comma", list, 9), undefined);
});
