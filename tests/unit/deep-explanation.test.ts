import assert from "node:assert/strict";
import test from "node:test";
import { buildDetailedExplanation } from "../../src/lib/text/deep-explanation";

const barrett = {
  sentence: {
    source: "Metaplastic mucosa alternates with residual smooth, pale squamous (esophageal) mucosa and interfaces with light-brown columnar (gastric) mucosa distally.",
    why: "The gastroesophageal junction is where the food pipe meets the stomach. When stomach acid causes injury, the pinkish-red salmon-colored lining creeps upward into the lower esophagus. A doctor using a camera scope can see this color difference with their own eyes.",
  },
  page: {
    title: "Barrett Esophagus",
    essentials: ["Long-standing acid reflux damages the lower esophageal squamous lining.", "The body replaces it with columnar mucosa, which looks salmon-pink on endoscopy."],
    terms: [
      { term: "Metaplasia", meaning: "A change from one mature cell type to another." },
      { term: "Squamous mucosa", meaning: "Flat, pale lining that normally covers the esophagus." },
      { term: "Columnar mucosa", meaning: "Taller, mucus-making lining like the stomach." },
    ],
    mechanism: "Acid reflux injures squamous mucosa → stem cells change to columnar cells → salmon-pink patches appear above the GE junction.",
    examTrap: "Do not call every salmon patch Barrett esophagus; it must sit above the gastroesophageal junction.",
    memoryTip: "Salmon above the stomach = Barrett.",
  },
  siblings: ["Goblet cells are the microscopic marker of intestinal metaplasia."],
  emphasized: ["metaplastic", "squamous", "columnar"],
};

test("deep explanation adds mechanism, definitions and exam logic without copying the short angle cards", () => {
  const text = buildDetailedExplanation(barrett);
  assert.match(text, /\*\*The big picture\*\*/);
  assert.match(text, /\*\*Unpack the words\*\*/);
  assert.match(text, /\*\*Follow the chain, step by step\*\*/);
  assert.match(text, /Metaplasia/);
  assert.match(text, /Acid reflux injures squamous mucosa/);
  assert.match(text, /salmon/i);
  assert.match(text, /\*\*Exam trap\*\*/);
  assert.match(text, /must sit above the gastroesophageal junction/);
  assert.ok(text.length > 900, "explanation should be substantive");
  assert.ok(!text.includes("**Memory hook**"), "the page already shows the memory tip separately");
  assert.ok(!text.includes("Like looking down a tube"), "does not reuse the analogy card");
  assert.ok(!text.includes("**Exam lens**"), "does not reuse the five angle headings");
});

test("deep explanation strips page references and handles sparse slides", () => {
  const text = buildDetailedExplanation({
    sentence: { source: "Bilirubin binds albumin in plasma [p. 4]." },
    page: { title: "Bilirubin transport", essentials: [], terms: [] },
  });
  assert.ok(!text.includes("[p. 4]"));
  assert.match(text, /Bilirubin transport/);
});

test("deep explanation walks through a multi-clause sentence in order", () => {
  const text = buildDetailedExplanation({
    sentence: { source: "The virus damages the lung lining because it infects epithelial cells, leading to secondary bacterial pneumonia." },
    page: { title: "Measles complications", terms: [{ term: "pneumonia", meaning: "Infection of the lung tissue." }] },
  });
  assert.match(text, /\*\*The sentence, piece by piece\*\*/);
  assert.match(text, /secondary bacterial pneumonia/);
  assert.match(text, /produces the second/);
});
