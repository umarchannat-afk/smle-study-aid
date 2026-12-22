import assert from "node:assert/strict";
import test from "node:test";
import { QUESTION_LIMIT, ROOM_CASES } from "../../src/lib/patient-room/cases";
import { checkFact, review } from "../../src/lib/patient-room/check";

const fact = (c: string, id: string) => ROOM_CASES.find((x) => x.id === c)!.facts.find((f) => f.id === id)!;

test("every case has Arabic and English, more questions than time allows, and red flags that fit in the time", () => {
  for (const c of ROOM_CASES) {
    assert.ok(c.facts.length > QUESTION_LIMIT, c.id);
    const red = c.facts.filter((f) => f.red).length;
    assert.ok(red >= 3 && red <= QUESTION_LIMIT, c.id);
    assert.equal(new Set(c.facts.map((f) => f.id)).size, c.facts.length);
    for (const l of [c.title, c.who, c.opening, ...c.facts.flatMap((f) => [f.ask, f.reply])]) {
      assert.match(l.ar, /[\u0600-\u06FF]/);
      assert.match(l.en, /[A-Za-z]/);
    }
  }
});

test("the model note passes its own check, for each fact alone and all together", () => {
  for (const c of ROOM_CASES) {
    for (const f of c.facts) assert.equal(checkFact(f, f.note).result, "noted", `${c.id}/${f.id}`);
    const whole = c.facts.map((f) => f.note).join(". ");
    for (const f of c.facts) assert.equal(checkFact(f, whole).result, "noted", `${c.id}/${f.id} in the full note`);
    const r = review(c, c.facts.map((f) => f.id), whole);
    assert.equal(r.redNoted, r.redTotal);
  }
});

test("an empty note loses everything that was asked, and unasked red flags are listed", () => {
  const c = ROOM_CASES[0];
  const r = review(c, ["sweat", "cough"], "");
  assert.equal(r.rows.find((x) => x.fact.id === "sweat")!.result, "lost");
  assert.equal(r.rows.find((x) => x.fact.id === "spread")!.result, "not-asked");
  assert.ok(!r.rows.some((x) => x.fact.id === "food"), "an unasked low-value question is not held against the student");
  assert.equal(r.redNoted, 0);
});

test("common wrong translations are caught", () => {
  for (const [c, id, note] of [
    ["chest", "sweat", "He sweated once"],
    ["chest", "family", "Brother had a stroke at 50"],
    ["chest", "history", "Diabetes and low blood pressure"],
    ["fever", "vomit", "Persistent vomiting"],
    ["fever", "ache", "Broken bones"],
    ["back", "legs", "Pain goes down the left leg"],
    ["back", "bladder", "Dysuria since this morning"],
  ] as const) {
    const r = checkFact(fact(c, id), note);
    assert.equal(r.result, "wrong", note);
    assert.ok(r.why);
  }
});

test("yes and no are not mixed up, and a comma ends a negative", () => {
  assert.equal(checkFact(fact("chest", "sweat"), "No sweating").result, "wrong");
  assert.equal(checkFact(fact("chest", "sweat"), "No cough, sweating with the pain").result, "noted");
  assert.equal(checkFact(fact("chest", "cough"), "Cough for a week").result, "wrong");
  assert.equal(checkFact(fact("back", "bladder"), "Cannot pass urine since this morning").result, "noted");
  assert.equal(checkFact(fact("back", "bladder"), "Not able to pass urine").result, "noted");
  assert.equal(checkFact(fact("back", "numb"), "Saddle anaesthesia").result, "noted");
  assert.equal(checkFact(fact("chest", "history"), "PMH: DM, HTN").result, "noted");
  assert.equal(checkFact(fact("chest", "allergy"), "NKDA").result, "noted");
});

test("the student can correct the checker", () => {
  const c = ROOM_CASES[0];
  assert.equal(review(c, ["worry"], "", ["worry"]).rows.find((r) => r.fact.id === "worry")!.result, "noted");
});
