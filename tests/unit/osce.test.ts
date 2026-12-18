import { test } from "node:test";
import assert from "node:assert/strict";
import { OsceContent, cleanOsce } from "../../src/lib/schema/osce";
import { DEMO_OSCE } from "../../src/lib/content/demo-osce";

test("the demo OSCE station is valid", () => {
  assert.ok(OsceContent.safeParse({ stations: DEMO_OSCE }).success);
});

test("cleanOsce keeps real pages, accepts plain-string lines and drops broken stations", () => {
  const raw = { stations: [
    { ...DEMO_OSCE[0], pages: [6, 99, 6], sections: DEMO_OSCE[0].sections.map((s, i) => i === 0 ? { ...s, pages: [0, 3], lines: ["Hello, I am the doctor.", "Can I ask some questions?"] } : s) },
    { title: "broken" },
  ] };
  const out = cleanOsce(raw, 30);
  assert.equal(out.length, 1);
  assert.deepEqual(out[0].pages, [6]);
  assert.deepEqual(out[0].sections[0].pages, [3]);
  assert.equal(out[0].sections[0].lines[0].say, "Hello, I am the doctor.");
  assert.equal(out[0].id, "osce-1");
});

test("an unknown section kind falls back to a question list", () => {
  const raw = { stations: [{ ...DEMO_OSCE[0], sections: DEMO_OSCE[0].sections.map((s, i) => i === 1 ? { ...s, kind: "chat" } : s) }] };
  assert.equal(cleanOsce(raw, 30)[0].sections[1].kind, "ask");
});

test("mergeOsce drops repeated stations and numbers the rest", async () => {
  const { mergeOsce } = await import("../../src/lib/schema/osce");
  const a = DEMO_OSCE[0];
  const out = mergeOsce([a, { ...a, title: "Other", diagnosis: "Rotavirus gastroenteritis" }], [{ ...a, id: "osce-1" }]);
  assert.deepEqual(out.map((s) => s.id), ["osce-1", "osce-2"]);
});

test("cleanPlan keeps up to 6 distinct outlines and fixes an unknown kind", async () => {
  const { cleanPlan } = await import("../../src/lib/schema/osce");
  const o = { title: "Tummy pain", patient: "A 30-year-old man with upper tummy pain.", diagnosis: "Peptic ulcer", kind: "history" };
  const out = cleanPlan({ plan: [o, { ...o }, { ...o, title: "Baby with diarrhoea", kind: "chat" }, { title: "x" }] });
  assert.deepEqual(out.map((x) => [x.title, x.kind]), [["Tummy pain", "history"], ["Baby with diarrhoea", "history"]]);
});
