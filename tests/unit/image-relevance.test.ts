import { test } from "node:test";
import assert from "node:assert/strict";
import { imageTopic, imageSearchPlan } from "../../src/lib/media/image-topic";

const STEP1 = "Step 1: Formation of δ-aminolevulinic acid (ALA)";
const STEP2 = "Step 2: Formation of porphobilinogen (PBG)";

test("a meta sentence about the first step searches for the step's product, not the word \"step\"", () => {
  assert.equal(imageTopic("This is the first step of heme synthesis", ["Rate-limiting step"], STEP1), "δ aminolevulinic acid");
  assert.equal(imageTopic("It begins with condensation of glycine & succinyl-CoA to form δ-aminolevulinic acid (ALA).", [], STEP1), "δ aminolevulinic acid");
});

test("a location-only sentence resolves through the slide heading", () => {
  assert.equal(imageTopic("It occurs in mitochondria", [], STEP1), "δ aminolevulinic acid");
  const plan = imageSearchPlan("It occurs in mitochondria", [], STEP1);
  assert.ok(plan.queries.includes("δ aminolevulinic acid mitochondria"), plan.queries.join(" | "));
  assert.ok(!plan.required.includes("step") && !plan.required.includes("formation"));
});

test("the named product outranks the substrate mentioned in the same sentence", () => {
  assert.equal(imageTopic("The second step is condensation of two molecules of δ-aminolevulinic acid (ALA) to form porphobilinogen (PBG)", [], STEP2), "porphobilinogen");
});

test("an enzyme sentence keeps the slide product as topic and the enzyme as a search query", () => {
  const sentence = "This step is catalyzed by ALA dehydratase (PBG synthase) and occurs in cytosol";
  assert.equal(imageTopic(sentence, [], STEP2), "porphobilinogen");
  const plan = imageSearchPlan(sentence, [], STEP2);
  assert.ok(plan.queries.includes("ala dehydratase"), plan.queries.join(" | "));
  assert.deepEqual(plan.required, ["porphobilinogen"]);
});

test("discourse-only phrases never become an image topic", () => {
  assert.equal(imageTopic("This is the first step", ["step"], ""), "");
  assert.equal(imageTopic("This step is rate-limiting", ["Rate-limiting step"], ""), "");
});
