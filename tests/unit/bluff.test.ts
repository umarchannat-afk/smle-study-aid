import { test } from "node:test";
import assert from "node:assert/strict";
import { bluffRound, judge } from "../../src/lib/content/bluff";

const pool = Array.from({ length: 12 }, (_, i) => ({ id: `q${i}`, stem: "Which?", options: ["a", "b", "c", "d"], answer: i % 4, pages: [1] }));
let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;

test("half of a round are bluffs, a bluff is always a wrong option and a true claim is always the answer", () => {
  for (let n = 0; n < 50; n++) {
    const r = bluffRound(pool, new Set(), 8, rnd);
    assert.equal(r.length, 8);
    assert.equal(new Set(r.map((c) => c.q.id)).size, 8);
    assert.equal(r.filter((c) => c.bluff).length, 4);
    for (const c of r) { assert.equal(c.bluff, c.said !== c.q.answer); assert.ok(c.said >= 0 && c.said < 4); }
  }
});
test("unseen questions come first, and 'all of the above' is never used", () => {
  const seen = new Set(pool.slice(0, 6).map((q) => q.id));
  const r = bluffRound([...pool, { ...pool[0], id: "bad", options: ["a", "b", "c", "All of the above"] }], seen, 6, rnd);
  assert.ok(r.every((c) => !seen.has(c.q.id) && c.q.id !== "bad"));
  assert.equal(bluffRound(pool.slice(0, 3), new Set(), 8, rnd).length, 3);
});
test("the four verdicts", () => {
  const c = (bluff: boolean) => ({ q: pool[0], said: bluff ? 1 : 0, bluff });
  assert.deepEqual([judge(c(true), false), judge(c(true), true), judge(c(false), true), judge(c(false), false)], ["caught", "fooled", "trusted", "doubted"]);
});
