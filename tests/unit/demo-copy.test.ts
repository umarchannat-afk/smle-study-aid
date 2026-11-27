import assert from "node:assert/strict";
import test from "node:test";
import { demoArabic, explanationArabic, optionArabic, questionArabic, slideArabic } from "../../src/app/demo/copy";
import { questions, slides } from "../../src/app/demo/jaundice";

test("the public jaundice demo has Arabic for every slide and question", () => {
  assert.equal(slideArabic.length, slides.length);
  assert.equal(questionArabic.length, questions.length);
  assert.equal(explanationArabic.length, questions.length);
  for (const [title, body] of slideArabic) {
    assert.match(title, /[\u0600-\u06FF]/);
    assert.match(body, /[\u0600-\u06FF]/);
  }
  for (const text of [...questionArabic, ...explanationArabic, ...demoArabic.sampleQuestions, ...demoArabic.answers]) {
    assert.match(text, /[\u0600-\u06FF]/);
  }
});

test("every public sample question option has a bundled Arabic label", () => {
  const options = new Set(questions.flatMap((question) => question.options));
  for (const option of options) {
    assert.ok(optionArabic[option], `Missing Arabic option: ${option}`);
    assert.ok(/[\u0600-\u06FF]/.test(optionArabic[option]) || ["UGT1A1", "ALT", "GGT", "ALP"].includes(optionArabic[option]), `Expected Arabic or a preserved medical abbreviation for: ${option}`);
  }
});
