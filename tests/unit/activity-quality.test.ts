import assert from "node:assert/strict";
import test from "node:test";
import { activityProblems } from "../../src/lib/content/validate";
import { Activity } from "../../src/lib/schema/lecture";

const base = {
  id: "act-test",
  title: "Test game",
  instructions: "Use the lecture.",
  concept: "Test concept",
  pages: [1],
};

const safeWords = [
  { word: "TRANSMURAL", definition: "Extending through every layer of the intestinal wall" },
  { word: "FISTULA", definition: "Abnormal passage that connects two epithelial surfaces" },
  { word: "GRANULOMA", definition: "Noncaseating collection of histiocytes found in Crohn disease" },
  { word: "STRICTURE", definition: "Fibrotic narrowing of the bowel lumen causing obstruction" },
  { word: "BIOPSY", definition: "Tissue sample used to confirm the microscopic diagnosis" },
];

test("word reconstruction rejects a definition that repeats the answer", () => {
  const a = Activity.parse({
    ...base,
    type: "wordReconstruct",
    words: [...safeWords, { word: "MEGACOLON", definition: "Megacolon" }],
  });
  assert.match(activityProblems(a, new Set()).join("\n"), /repeats the answer|too short/);
});

test("safe word reconstruction definitions pass", () => {
  const a = Activity.parse({ ...base, type: "wordReconstruct", words: safeWords });
  assert.deepEqual(activityProblems(a, new Set()), []);
});

test("a misspelled term that is absent from the lecture is rejected", () => {
  const words = safeWords.map((w) => ({ ...w }));
  words[3] = { ...words[3], word: "STRICTURES" };
  const a = Activity.parse({ ...base, type: "wordReconstruct", words });
  const sourceText = words.map((w) => w.word).join(", ") + ". Fibrotic strictures narrow the bowel lumen and can obstruct flow.";
  // Every card is grounded in the lecture, so these pass even with source grounding enabled.
  assert.deepEqual(activityProblems(a, new Set(), { sourceText }), []);
  const bad = Activity.parse({
    ...base,
    type: "wordReconstruct",
    words: [...safeWords.slice(0, 4), { word: "MEGADOLON", definition: "Dilated inflamed colon in severe ulcerative colitis" }],
  });
  const problems = activityProblems(bad, new Set(), { sourceText: "MEGACOLON is toxic dilation of the colon." });
  assert.match(problems.join("\n"), /MEGADOLON.*not in the lecture/);
});

test("crossword clues cannot contain the answer", () => {
  const entries = safeWords.slice(0, 5).map((w) => ({ answer: w.word, clue: w.definition }));
  entries.push({ answer: "HAUSTRA", clue: "Loss of haustra gives the lead-pipe sign" });
  const a = Activity.parse({ ...base, type: "crossword", entries });
  assert.match(activityProblems(a, new Set()).join("\n"), /repeats the answer/);
});

test("duplicate options are rejected", () => {
  const a = Activity.parse({
    ...base,
    type: "identification",
    items: [
      { prompt: "Which change is seen?", options: ["Yes", "Yes", "No"], answer: 0, explanation: "Because." },
      { prompt: "Which change is second?", options: ["A", "B", "C"], answer: 1, explanation: "Because." },
      { prompt: "Which change is third?", options: ["D", "E", "F"], answer: 2, explanation: "Because." },
    ],
  });
  assert.match(activityProblems(a, new Set()).join("\n"), /duplicate options/);
});
