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
test("Tzanck smears, zoster, and viral structure points search for the right visual", () => {
  assert.equal(imageTopic("Laboratory tests: 1- Presumptive diagnosis: Tzanck smear (Multinucleated giant cells)", [], "Laboratory Diagnosis of Varicella-Zoster Virus"), "tzanck smear");
  assert.equal(imageTopic("Diagnoses : clinically", [], "Laboratory Diagnosis of Varicella-Zoster Virus"), "varicella zoster virus");
  assert.equal(imageTopic("A 70-year-old woman comes to the physician for evaluation of back pain", [], "Case Problem 2: Shingles (Zoster) Mechanism"), "herpes zoster");
  assert.equal(imageTopic("Important Properties: Lipoprotein envelope studded with spikes of two transmembrane glycoproteins", [], "Paramyxovirus and Measles Properties"), "measles virus structure");
  assert.equal(imageTopic("Helical nucleocapsid", [], "Paramyxovirus and Measles Properties"), "measles virus structure");
  assert.equal(imageTopic("Single-stranded positive polarity RNA genome functions as mRNA during replication", [], "Coxsackie Viruses Important Properties and Transmission"), "coxsackie virus genome");
});
