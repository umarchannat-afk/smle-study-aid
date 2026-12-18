import { test } from "node:test";
import assert from "node:assert/strict";
import { CasesContent, PatientCase, cleanCases } from "../../src/lib/schema/cases";
import { DEMO_CASES } from "../../src/app/demo/demo-cases";

test("demo patient cases are valid and cite real demo slides", () => {
  assert.ok(CasesContent.safeParse({ cases: DEMO_CASES }).success);
  for (const c of DEMO_CASES) for (const s of c.steps) assert.ok(s.pages.every((p) => p >= 1 && p <= 30), c.id);
});

test("cleanCases keeps valid AI cases, drops bad ones and impossible slide numbers", () => {
  const good = { ...DEMO_CASES[0], id: "x", steps: DEMO_CASES[0].steps.map((s) => ({ ...s, pages: [...s.pages, 99] })) };
  const bad = { title: "broken", steps: [] };
  const out = cleanCases({ cases: [good, bad] }, 30);
  assert.equal(out.length, 1);
  assert.equal(out[0].id, "case-1");
  assert.ok(out[0].steps.every((s) => !s.pages.includes(99)));
  assert.ok(PatientCase.safeParse(out[0]).success);
  assert.deepEqual(cleanCases(null, 30), []);
});
