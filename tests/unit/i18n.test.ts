import assert from "node:assert/strict";
import test from "node:test";
import { AR, translate } from "../../src/lib/i18n";

const routeMessages = [
  "Dashboard", "My Lectures", "Upload Lecture", "Quick Revision", "Animated Atlas", "Game Laboratory", "Keyword Match",
  "Flashcards", "QBank · MCQs", "Clinical Scenarios", "AI Tutor", "Settings", "Pricing", "Sign in", "Get started",
  "Translate this section into Arabic", "Translate this slide to Arabic", "Ask about this lecture…", "Start recording", "Read aloud",
  "Emphasized phrases from the PDF", "Each detected bold, underlined, coloured, or highlighted phrase is listed separately.",
  "Meaning", "Explanation missing", "Explain this phrase separately", "Schematic", "sentences explained", "terms",
  "Analogy", "Why / how:", "Section 2", "Arabic translation failed. Please try again.",
  "1 · Overview", "2 · Slide-by-slide", "3–4 · Summaries", "5 · Atlas & Loops", "6 · Game Lab",
  "7 · Keyword Match", "8 · Flashcards", "9 · 35 MCQs", "10 · 8 Clinical", "11 · Weaknesses",
  "12 · Final Revision", "13 · Coverage", "slides", "source:", "Educator reviewed",
  "AI-generated · not yet educator-reviewed", "Fully generated", "Slide",
];

test("Arabic catalog covers core public, private, study, and voice controls", () => {
  for (const message of routeMessages) assert.ok(AR[message], `Missing Arabic UI message: ${message}`);
});

test("Arabic catalog entries are non-empty Arabic and English remains unchanged", () => {
  for (const [key, value] of Object.entries(AR)) {
    assert.ok(value.trim(), `Empty translation for: ${key}`);
    if (key !== "EN") assert.match(value, /[\u0600-\u06FF]/, `Translation is missing Arabic script: ${key}`);
  }
  assert.equal(translate("Dashboard", "en"), "Dashboard");
  assert.equal(translate("Uncatalogued UI copy", "ar"), "Uncatalogued UI copy");
});
