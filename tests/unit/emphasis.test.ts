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
