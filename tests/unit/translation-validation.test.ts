import assert from "node:assert/strict";
import test from "node:test";
import { preserveMedicalTerms, translationIssue } from "../../src/lib/translation-validation";

test("accepts an Arabic translation that retains English medical terms and facts", () => {
  const source = { id: "p4", title: "Uptake of bilirubin", pages: [4], essentials: ["Bilirubin binds noncovalently to albumin for transport."] };
  const translated = { id: "p4", title: "امتصاص bilirubin", pages: [4], essentials: ["يرتبط bilirubin بـ albumin ارتباطًا غير تساهمي لنقله."] };
  assert.equal(translationIssue(source, translated), null);
});

test("accepts equivalent Arabic-Indic numbers without permitting changed values", () => {
  assert.equal(translationIssue("Visible at 2-3 mg/dL", "يظهر عند ٢-٣ mg/dL"), null);
  assert.deepEqual(translationIssue("Visible at 2-3 mg/dL", "يظهر عند ٢-٤ mg/dL"), { path: "$", code: "number" });
});

test("recognizes standard Arabic negation such as دون ATP", () => {
  assert.equal(translationIssue("Passive transport without ATP.", "نقل سلبي دون ATP."), null);
});

test("rejects a slide field left in English and identifies only its JSON path", () => {
  const source = { essentials: ["Bilirubin enters the liver cells by facilitated diffusion."] };
  const translated = { essentials: ["Bilirubin enters the liver cells by facilitated diffusion."] };
  assert.deepEqual(translationIssue(source, translated), { path: "$.essentials[0]", code: "not-arabic" });
});

test("rejects altered structure, citations, medical terms, and negation", () => {
  assert.equal(translationIssue({ items: ["A", "B"] }, { items: ["أ"] })?.code, "shape");
  assert.equal(translationIssue({ source: "p.4" }, { source: "p.5" })?.code, "immutable");
  assert.equal(translationIssue("Albumin binds bilirubin.", "يرتبط البروتين بالمادة." )?.code, "medical-term");
  assert.equal(translationIssue("Unconjugated bilirubin is not secreted.", "لا يُفرز bilirubin غير المقترن.")?.code, "medical-term");
  assert.equal(translationIssue("Unconjugated bilirubin is not secreted.", "يُفرز unconjugated bilirubin.")?.code, "negation");
});

test("restores only omitted medical terms across the same JSON structure", () => {
  const source = { id: "p4", essentials: ["Bilirubin binds albumin.", "Bilirubin enters hepatocytes by facilitated diffusion."], source: "original citation" };
  const draft = { id: "p4", essentials: ["يرتبط الصباغ بالبروتين.", "يدخل الصباغ إلى خلايا الكبد عبر الانتشار."], source: "original citation" };
  assert.deepEqual(preserveMedicalTerms(source, draft), {
    id: "p4", essentials: ["يرتبط الصباغ بالبروتين. (Bilirubin, albumin)", "يدخل الصباغ إلى خلايا الكبد عبر الانتشار. (Bilirubin, hepatocytes, facilitated diffusion)"], source: "original citation",
  });
});
