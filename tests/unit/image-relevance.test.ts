import { test } from "node:test";
import assert from "node:assert/strict";
import { imageTopic, imageQueries } from "../../src/lib/media/image-topic";
import { referenceMatchScore } from "../../src/lib/media/trusted-image";

const STEP1 = "Step 1: Formation of δ-aminolevulinic acid (ALA) Heme Synthesis";
const STEP2 = "Step 2: Formation of porphobilinogen (PBG) Heme Synthesis";

test("a meta sentence about the first step searches for the step's product, not the word \"step\"", () => {
  assert.equal(imageTopic("This is the first step of heme synthesis", ["step", "Rate-limiting step"], STEP1), "δ aminolevulinic acid");
  assert.equal(imageTopic("It begins with condensation of glycine & succinyl-CoA to form δ-aminolevulinic acid (ALA).", [], STEP1), "δ aminolevulinic acid");
  assert.equal(imageTopic("It occurs in mitochondria", [], STEP1), "δ aminolevulinic acid");
});

test("the named product and enzyme outrank discourse words in the sentence", () => {
  assert.equal(imageTopic("The second step is condensation of two molecules of δ-aminolevulinic acid (ALA) to form porphobilinogen (PBG)", [], STEP2), "porphobilinogen");
  assert.equal(imageTopic("This step is catalyzed by ALA dehydratase (PBG synthase) and occurs in cytosol", [], STEP2), "ala dehydratase");
});

test("discourse-only phrases never become an image topic or query", () => {
  assert.equal(imageTopic("This is the first step", ["step"], ""), "");
  assert.deepEqual(imageQueries("This is the first step", ["step"], "", ""), []);
});

test("everyday homonym titles score zero against a medical topic", () => {
  assert.equal(referenceMatchScore("step", "Screenshot of step.png", "software screenshot"), 0);
  assert.equal(referenceMatchScore("porphobilinogen", "Cow giving birth (step by step).jpg", "step by step"), 0);
  assert.ok(referenceMatchScore("heme synthesis", "Heme synthesis pathway diagram", "") > 0);
  assert.ok(referenceMatchScore("aminolevulinic acid", "Aminolevulinic acid structure", "") > 0);
});
