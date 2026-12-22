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

test("a phrase that only shares a common word gets no meaning", () => {
  const k = (id: string, term: string) => ({ ...keywords[0], id, term });
  const list = [k("pa", "Protein A"), k("cmi", "Cell-mediated immunity"), k("ebv", "Epstein-Barr virus (EBV)")];
  for (const phrase of ["This locks Gs protein in", "AMP–dependent protein kinase (enzyme phosphorylates ion", "transporters in cell membrane", "protein", "virus"]) assert.equal(findEmphasisKeyword(phrase, list), undefined, phrase);
  assert.equal(findEmphasisKeyword("DNA viruses: Herpesvirus (HSV) family", [k("lat", "HSV latent infection")]), undefined);
  assert.equal(findEmphasisKeyword("Protein A (virulence protein)", list)?.id, "pa");
  assert.equal(findEmphasisKeyword("EBV", list)?.id, "ebv");
  assert.equal(findEmphasisKeyword("suppression of cell-mediated immunity", list)?.id, "cmi");
});
