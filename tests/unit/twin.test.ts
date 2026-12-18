import { test } from "node:test";
import assert from "node:assert/strict";
import { afterRescue, buildTwin, chance, missReason, rescuePlan, scoreAt } from "../../src/lib/progress/twin";
import { GUESS, recall } from "../../src/lib/progress/twin-math";
import { parseSaved } from "../../src/lib/audio/focus";
import type { Attempt } from "../../src/lib/progress/client";

const NOW = Date.UTC(2026, 11, 18), DAY = 864e5;
const a = (correct: boolean, daysAgo: number, x: Partial<Attempt> = {}): Attempt => ({ correct, choice: 0, at: NOW - daysAgo * DAY, mode: "study", ...x });
const prog = (m: Record<string, Attempt[]>) => ({ mcq: Object.fromEntries(Object.entries(m).map(([k, attempts]) => [k, { attempts, topic: "T" }])) });

test("the forgetting curve starts at 100% and is 90% after one stability", () => {
  assert.equal(recall(0, 5), 1);
  assert.ok(Math.abs(recall(5, 5) - 0.9) < 1e-9);
});

test("the score falls with time, and a wrong answer stays a guess", () => {
  const t = buildTwin(prog({ "L:1": [a(true, 0, { confidence: "med" })], "L:2": [a(false, 0)] }), NOW);
  assert.equal(chance(t.items[1], NOW), GUESS);
  assert.equal(t.now, Math.round(100 * (1 + GUESS) / 2));
  const later = [7, 30, 90].map((d) => scoreAt(t.items, NOW + d * DAY));
  assert.ok(t.now > later[0] && later[0] > later[1] && later[1] > later[2]);
});

test("spaced correct answers are remembered longer than one answer", () => {
  const one = buildTwin(prog({ "L:1": [a(true, 1)] }), NOW).items[0];
  const many = buildTwin(prog({ "L:1": [a(true, 20), a(true, 12), a(true, 1)] }), NOW).items[0];
  assert.ok(many.stability > one.stability * 2);
});

test("Mistake DNA: the student's own label wins, then behaviour", () => {
  assert.equal(missReason(a(false, 0, { confidence: "high" }), false), "trap");
  assert.equal(missReason(a(false, 0, { confidence: "high", why: "misread" }), true), "misread");
  assert.equal(missReason(a(false, 0, { dropped: true, confidence: "high" }), false), "changed");
  assert.equal(missReason(a(false, 0), true), "forgot");
  assert.equal(missReason(a(false, 0, { fast: true }), false), "rushed");
  assert.equal(missReason(a(false, 0), false), "gap");
  const t = buildTwin(prog({ "L:1": [a(true, 9), a(false, 1)], "L:2": [a(false, 1, { confidence: "high" })], "L:3": [a(false, 2, { confidence: "high" })] }), NOW);
  assert.deepEqual(t.dna.map((r) => [r.reason, r.count]), [["trap", 2], ["forgot", 1]]);
  assert.equal(t.misses, 3);
});

test("the rescue puts sure-but-wrong first, fills with unseen questions, respects the limit and one lecture", () => {
  const p = prog({ "L:1": [a(true, 60, { confidence: "low" })], "L:2": [a(false, 1)], "L:3": [a(false, 1, { confidence: "high" })], "L:4": [a(true, 0, { confidence: "high" })], "M:1": [a(false, 1)] });
  const t = buildTwin(p, NOW, "L");
  assert.equal(t.items.length, 4);
  const plan = rescuePlan(t, NOW, 10, [{ lectureId: "L", qid: "4" }, { lectureId: "L", qid: "9" }]);
  assert.deepEqual(plan.map((x) => [x.qid, x.reason]), [["3", "sure"], ["2", "wrong"], ["1", "slipping"], ["9", "new"]]);
  assert.equal(rescuePlan(t, NOW, 2).length, 2);
  const better = afterRescue(t, plan, NOW);
  assert.ok(scoreAt(better, NOW) > t.now && scoreAt(better, NOW + 30 * DAY) > scoreAt(t.items, NOW + 30 * DAY));
});

test("focus audio only restores a real mode and a 0–1 volume", () => {
  assert.deepEqual(parseSaved('{"mode":"hyper","volume":0.3}'), { mode: "hyper", volume: 0.3 });
  assert.deepEqual(parseSaved('{"mode":"loud","volume":9}'), { mode: "chill", volume: 0.5 });
  assert.deepEqual(parseSaved("broken"), { mode: "chill", volume: 0.5 });
});
