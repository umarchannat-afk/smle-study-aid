import { test } from "node:test";
import assert from "node:assert/strict";
import { recallCoverageProblem } from "../../src/lib/schema/lecture";
import { imageTopic } from "../../src/lib/media/image-topic";

test("a slide with no emphasized facts needs only one recall card", () => {
  assert.equal(recallCoverageProblem({ recall: [{ q: "What spreads norovirus?", a: "Fecal-oral route" }] }, []), null);
});
test("recall tolerates a few missed emphasis fragments but not most", () => {
  const recall = [{ q: "What causes outbreaks?", a: "Norovirus" }, { q: "What resists chlorine?", a: "Norovirus survives chlorination" }];
  assert.equal(recallCoverageProblem({ recall }, ["norovirus", "chlorine", "outbreaks", "fecal oral"]), null);
  assert.ok(recallCoverageProblem({ recall }, ["fecal oral", "vomiting", "diarrhea", "incubation"]));
});
test("image topics come from medical terms, not only the curated sign list", () => {
  assert.equal(imageTopic("Patient developed pneumonia after surgery", []), "pneumonia");
  assert.equal(imageTopic("Norovirus stays infectious for several days in water", ["Norovirus"]), "norovirus");
  assert.equal(imageTopic("Treatment is oral rehydration", ["oral rehydration"]), "oral rehydration");
});
test("keywords that are not in the sentence never drive the image search", () => {
  assert.notEqual(imageTopic("Goblet cells make mucus and Paneth cells secrete defensins", ["inflammatory bowel disease"]), "inflammatory bowel disease");
});
