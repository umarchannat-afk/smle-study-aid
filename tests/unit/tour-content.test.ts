import { test } from "node:test";
import assert from "node:assert/strict";
import { FEATURES, DEMO, UI, pathwayDiagram } from "../../src/components/tour/content";
import { informativeWhenCorrect } from "../../src/lib/content/medical-checks";

const SAME = new Set(["UGT1A1", "English", "العربية"]);
function walk(o: unknown, path: string, out: string[]) {
  if (Array.isArray(o)) return o.forEach((x, i) => walk(x, `${path}[${i}]`, out));
  if (!o || typeof o !== "object") return;
  const r = o as Record<string, unknown>;
  if (typeof r.en === "string" && typeof r.ar === "string") {
    if (r.en && !r.ar) out.push(`${path}: missing Arabic`);
    if (/[A-Za-z]{3,}/.test(r.en) && !/[؀-ۿ]/.test(r.ar) && !SAME.has(r.en)) out.push(`${path}: Arabic is not translated (${r.ar})`);
    return;
  }
  if (Array.isArray(r.en) && Array.isArray(r.ar) && r.en.length !== r.ar.length) out.push(`${path}: English/Arabic lengths differ`);
  for (const [k, v] of Object.entries(r)) walk(v, `${path}.${k}`, out);
}

test("landing and onboarding tour content is complete in English and Arabic", () => {
  const problems: string[] = [];
  walk({ FEATURES, DEMO, UI }, "tour", problems);
  assert.deepEqual(problems, []);
  assert.equal(new Set(FEATURES.map((f) => f.id)).size, FEATURES.length, "feature ids are unique");
  assert.ok(FEATURES.every((f) => f.states.length >= 2 && f.href.startsWith("/")), "every feature shows at least two states and links into the app");
  assert.equal(pathwayDiagram(true).nodes.length, pathwayDiagram(false).nodes.length);
});

test("the sample MCQ demonstrates a genuine 'when this answer would be correct'", () => {
  const q = DEMO.mcq;
  q.options.forEach((_, k) => {
    if (k === q.answer) return;
    assert.ok(informativeWhenCorrect(q.whenCorrect[k].en, q.whyWrong[k].en), `option ${k} (en)`);
  });
});
