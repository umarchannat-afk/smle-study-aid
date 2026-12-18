import assert from "node:assert/strict";
import test from "node:test";
import { entityTerms, imageSubject, isRelevant } from "../../src/lib/media/medical-image-query";

const entities = entityTerms([
  { term: "Helicobacter pylori", category: "organism" }, { term: "Gastritis", category: "disease" }, { term: "Peptic ulcer", category: "disease" },
  { term: "Norovirus (Norwalk virus)", category: "organism" }, { term: "Rotavirus (Reoviruses)", category: "organism" }, { term: "Urea breath test", category: "investigation" },
]);
const culture = imageSubject("5- Culture: H. pylori requires complex media for growth", ["5- Culture", "requires complex media for growth"], { title: "H. pylori Diagnosis: Invasive — Culture media", entities })!;

test("the culture slide is about H. pylori, not the word 'culture'", () => {
  assert.equal(culture.anchor, "Helicobacter pylori");
  assert.deepEqual(culture.must, ["pylori"]);
  assert.ok(culture.queries.every((q) => q.includes('"Helicobacter pylori"')), "every query names the organism");
  assert.ok(culture.aspects.includes("culture"));
});

test("slides take their subject from the sentence, else from their own title", () => {
  const colonies = imageSubject("Colonies are small (1 to 2 mm in diameter), translucent & nonhemolytic", [], { title: "H. pylori Diagnosis: Invasive — Culture conditions & use", entities });
  assert.equal(colonies?.anchor, "Helicobacter pylori");
  assert.equal(imageSubject("Transmission: Fecal–oral route.", [], { title: "Rotavirus: Transmission & Pathogenesis", entities })?.anchor, "Rotavirus");
  assert.equal(imageSubject("Infection is limited to mucosal cells of intestinal tract.", [], { title: "Norovirus: Pathogenesis & Clinical findings", entities })?.anchor, "Norovirus");
  // an emphasised phrase is never taken whole as the subject
  assert.equal(imageSubject("Noninvasive methods: Initial diagnosis in patients < 60 years with dyspepsia", ["Initial diagnosis in patients"], { title: "H. pylori Diagnosis: Noninvasive — Urea breath test", entities })?.anchor, "Helicobacter pylori");
});

test("no medical subject means no search, not a guess", () => {
  assert.equal(imageSubject("A 46-year-old woman from Ecuador is admitted to the hospital.", [], { title: "Case Problem 1", entities }), null);
  assert.equal(imageSubject("Culture is performed when patients are not responding to treatment", ["Culture"], {}), null);
});

test("off-topic subjects are refused even when they name the subject", () => {
  assert.equal(isRelevant(culture, "Helicobacter pylori festival poster map").ok, false);
  assert.equal(isRelevant(culture, "Histology of gastric mucosa with Helicobacter pylori").ok, true);
});

test("different slides never share a cache key unless their subject and queries match", () => {
  const rota = imageSubject("Transmission: Fecal–oral route.", [], { title: "Rotavirus: Transmission & Pathogenesis", entities })!;
  const noro = imageSubject("Transmission: Fecal–oral route.", [], { title: "Norovirus: Transmission", entities })!;
  assert.notDeepEqual(rota.queries, noro.queries);
});
