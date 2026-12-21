import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { flashcardHintProblems, flashcardHints, hintRevealsBack } from "../../src/lib/content/flashcard-hints";

const base = {
  front: "Which curved, flagellated bacterium causes antral gastritis?",
  back: "Helicobacter pylori",
  explanation: "The organism is microaerophilic and survives the acidic stomach by producing urease.",
  terms: ["microaerophile", "urease"],
  topic: "H. pylori",
  format: "qa" as const,
  clinical: false,
};

test("flashcard hints are always two distinct non-revealing nudges", () => {
  const [first, second] = flashcardHints(base);
  assert.ok(first.length >= 8 && second.length >= 8);
  assert.notEqual(first.toLowerCase(), second.toLowerCase());
  assert.equal(hintRevealsBack(first, base), false);
  assert.equal(hintRevealsBack(second, base), false);
  assert.doesNotMatch(first, /helicobacter|pylori/i);
  assert.doesNotMatch(second, /helicobacter|pylori/i);
});

test("a safe AI pair is preserved in order", () => {
  const hints = ["Which property helps it survive acid?", "Which enzyme makes that possible?"];
  assert.deepEqual(flashcardHints({ ...base, hints }), hints);
});

test("an older single hint becomes the narrowing second hint", () => {
  const legacy = "Think of a corkscrew that can swim.";
  const [first, second] = flashcardHints({ ...base, hint: legacy });
  assert.equal(second, legacy);
  assert.notEqual(first, legacy);
  assert.equal(hintRevealsBack(first, base), false);
});

test("a direct hint is dropped instead of leaking the answer", () => {
  const [first, second] = flashcardHints({ ...base, hints: ["Helicobacter pylori", "It is a bacterium."] });
  assert.doesNotMatch(first, /helicobacter pylori/i);
  assert.doesNotMatch(second, /helicobacter pylori/i);
  assert.equal(hintRevealsBack(first, base), false);
  assert.equal(hintRevealsBack(second, base), false);
});

test("Arabic cards get Arabic fallbacks when stored hints are missing", () => {
  const arabic = { ...base, front: "ما هو الناقل للبيليروبين غير المقترن؟", back: "الألبومين", explanation: "الألبومين هو البروتين الناقل الرئيسي في البلازما.", terms: [] };
  const [first, second] = flashcardHints(arabic);
  assert.match(first, /[\u0600-\u06FF]/);
  assert.match(second, /[\u0600-\u06FF]/);
  assert.doesNotMatch(`${first} ${second}`, /الألبومين/);
});

test("direct Arabic answer phrasing is never shown", () => {
  const arabic = { ...base, front: "ما هو الناقل للبيليروبين غير المقترن؟", back: "الألبومين", explanation: "" };
  const [first, second] = flashcardHints({ ...arabic, hints: ["الإجابة هي الألبومين.", "فكر في بروتين البلازما."] });
  assert.doesNotMatch(`${first} ${second}`, /الإجابة هي|الألبومين/);
});

test("generation validation requires two safe, distinct hints", () => {
  assert.deepEqual(flashcardHintProblems({ ...base, hints: ["Which shape? Think of a spiral.", "Which enzyme protects it?"] }), []);
  assert.match(flashcardHintProblems({ ...base, hint: "Think of a spiral." })[0], /exactly 2/i);
  assert.match(flashcardHintProblems({ ...base, hints: ["Helicobacter pylori", "Which enzyme is involved?"] })[0], /reveals|direct/i);
  assert.match(flashcardHintProblems({ ...base, hints: ["Which enzyme protects it?", "Which enzyme protects it?"] })[0], /repeats/i);
});

test("every bundled lecture card gets exactly two safe hints", () => {
  const files = [
    "content/lectures/micro-gastritis-viral-ge/flashcards.json",
    "content/lectures/biochem-heme-synthesis/flashcards.json",
  ];
  for (const file of files) {
    const data = JSON.parse(fs.readFileSync(path.join(process.cwd(), file), "utf8")) as { flashcards: (typeof base & { id?: string; hint?: string; hints?: string[] })[] };
    for (const card of data.flashcards) {
      const hints = flashcardHints(card);
      assert.equal(hints.length, 2, `${file} ${card.id ?? card.front}`);
      assert.notEqual(hints[0].toLowerCase(), hints[1].toLowerCase(), `${file} ${card.id ?? card.front}`);
      assert.equal(hintRevealsBack(hints[0], card), false, `${file} ${card.id ?? card.front} hint 1`);
      assert.equal(hintRevealsBack(hints[1], card), false, `${file} ${card.id ?? card.front} hint 2`);
    }
  }
});
