import assert from "node:assert/strict";
import test from "node:test";
import { AR, translate } from "../../src/lib/i18n";

const routeMessages = [
  "Dashboard", "My Lectures", "Upload Lecture", "Quick Revision", "Animated Atlas", "Game Laboratory", "Keyword Match",
  "Flashcards", "QBank · MCQs", "Clinical Scenarios", "AI Tutor", "Settings", "Pricing", "Sign in", "Get started",
  "Translate this section into Arabic", "Translate this slide to Arabic", "Ask about this lecture…", "Start recording", "Read aloud",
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
