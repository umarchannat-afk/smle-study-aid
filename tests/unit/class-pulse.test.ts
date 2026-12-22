import assert from "node:assert/strict";
import test from "node:test";
import { DEMO_QUESTIONS, DEMO_TRAPS, madeUpClass } from "../../src/components/pulse/demo";
import { classPulse, giveOrTake, guideTag, latestAnswers, MIN_CLASS, NOISE, pulseCode, readPulse, type PulseAnswer, type PulseQuestion } from "../../src/lib/class-pulse";

const quiz = (n: number, k = 4): PulseQuestion[] => Array.from({ length: n }, (_, i) => ({ id: `q${i}`, stem: `Question number ${i}?`, options: Array.from({ length: k }, (_, o) => `Option ${o}`), answer: i % k, pages: [i + 1] }));
const all = (qs: PulseQuestion[], a: (q: PulseQuestion) => PulseAnswer) => Object.fromEntries(qs.map((q) => [q.id, a(q)]));
const Q35 = quiz(35);

test("a code is short, holds only letters a chat app leaves alone, and is the same every time", () => {
  const answers = all(Q35, (q) => ({ choice: q.answer, sure: 3 }));
  const code = pulseCode(Q35, answers, "my phone")!;
  assert.match(code, /^MNP1-[0-9A-HJKMNP-TV-Z]{5}-[0-9A-HJKMNP-TV-Z]{5}-[0-9A-HJKMNP-TV-Z]{35}-[0-9A-HJKMNP-TV-Z]{2}$/);
  assert.ok(code.length <= 56);
  assert.equal(pulseCode(Q35, answers, "my phone"), code);
  assert.notEqual(pulseCode(Q35, answers, "another phone"), code);
  assert.equal(pulseCode(Q35, {}, "my phone"), null);
});

test("a whole WhatsApp chat can be pasted: names and small talk are ignored, a newer code replaces the older one", () => {
  const code = (who: string, choice: number) => pulseCode(Q35, { q0: { choice, sure: 3 }, q1: { choice: 1, sure: 2 } }, who)!;
  const chat = [
    `[22/12/2026, 9:14 PM] Student A: Class Pulse · Heme synthesis\n${code("a", 0)}`,
    "[22/12/2026, 9:15 PM] Student B: what is this code guys 😂",
    `[22/12/2026, 9:16 PM] Student B: ${code("b", 2).toLowerCase()} ok sent`,
    `[22/12/2026, 9:20 PM] Student A: again ${code("a", 3)}`,
    `[22/12/2026, 9:21 PM] Student C: ${code("c", 1).slice(0, -1)}`, // cut off while copying
    `[22/12/2026, 9:22 PM] Student D: ${pulseCode(quiz(12), all(quiz(12), () => ({ choice: 0, sure: 1 })), "d")}`, // another lecture
  ].join("\n");
  const r = readPulse(chat, Q35);
  assert.deepEqual([r.codes.length, r.other, r.broken], [2, 1, 1]);
  assert.ok(r.codes.includes(code("a", 3).split("-")[3]) && !r.codes.includes(code("a", 0).split("-")[3]));
  assert.deepEqual(readPulse("no codes here", Q35), { codes: [], other: 0, broken: 0 });
});

test("one changed letter is noticed", () => {
  const code = pulseCode(Q35, all(Q35, () => ({ choice: 2, sure: 1 })), "x")!;
  let missed = 0;
  for (let i = 5; i < code.length; i++) {
    if (code[i] === "-") continue;
    const r = readPulse(code.slice(0, i) + (code[i] === "7" ? "8" : "7") + code.slice(i + 1), Q35);
    if (r.codes.length || r.other) missed++;
  }
  assert.ok(missed <= 1, `${missed} changes were not noticed`); // two check letters: about 1 in 1,000 slips through
});

test("another version of the guide has another tag", () => {
  assert.equal(guideTag(Q35), guideTag(quiz(35)));
  assert.notEqual(guideTag(Q35), guideTag(quiz(34)));
  assert.notEqual(guideTag(Q35), guideTag(Q35.map((q, i) => (i === 4 ? { ...q, stem: "New question" } : q))));
});

test("about one answer in five is replaced, and never the others", () => {
  let changed = 0, total = 0;
  for (let s = 0; s < 300; s++) {
    const body = pulseCode(Q35, all(Q35, (q) => ({ choice: q.answer, sure: 3 })), `student ${s}`)!.split("-")[3];
    const want = Q35.map((q) => "0123456789ABCDEFGHJKMNPQRSTVWXYZ"[1 + q.answer + 12]);
    [...body].forEach((c, i) => { total++; if (c !== want[i]) changed++; });
  }
  assert.ok(Math.abs(changed / total - NOISE * (15 / 16)) < 0.015, `${changed / total}`);
});

test("the random answers are taken out again: the class numbers are right on average and close for one class of 40", () => {
  let sum = 0, off = 0, wrong = 0;
  const rounds = 200, truth = 24;
  for (let r = 0; r < rounds; r++) {
    const codes = Array.from({ length: 40 }, (_, s) => pulseCode(Q35, { q3: s < truth ? { choice: 1, sure: 3 } : { choice: 3, sure: 3 } }, `${r}-${s}`)!).join("\n");
    const row = classPulse(Q35, readPulse(codes, Q35).codes).rows[3];
    assert.equal(row.n, 40);
    assert.equal(row.top?.choice, 1);
    sum += row.sureWrong;
    wrong += row.wrong;
    off += Math.abs(row.sureWrong - truth);
    assert.ok(giveOrTake(row) >= 1 && giveOrTake(row) <= 4);
  }
  assert.ok(Math.abs(wrong / rounds - truth) < 0.6, `average ${wrong / rounds}`);
  assert.ok(truth - sum / rounds < 1.5 && sum / rounds - truth < 0.6, `average ${sum / rounds}`); // never above "wrong", so slightly careful
  assert.ok(off / rounds < 3, `off by ${off / rounds} students`);
});

test("a class that knows the lecture gets no false alarm", () => {
  let alarms = 0;
  for (let r = 0; r < 60; r++) {
    const codes = Array.from({ length: 30 }, (_, s) => pulseCode(Q35, all(Q35, (q) => ({ choice: q.answer, sure: 3 })), `${r}/${s}`)!).join(" ");
    const p = classPulse(Q35, readPulse(codes, Q35).codes);
    assert.ok(p.wrong < 0.05);
    alarms += p.first.length;
  }
  assert.ok(alarms / 60 < 1, `${alarms / 60} false alarms for 35 questions`);
});

test("the made-up class: the built-in mistake is found, with its slide and the wrong option", () => {
  const people = madeUpClass(DEMO_QUESTIONS, 39, DEMO_TRAPS);
  const p = classPulse(DEMO_QUESTIONS, readPulse(people.map((x) => x.code).join("\n"), DEMO_QUESTIONS).codes);
  assert.equal(p.students, 39);
  assert.equal(p.first[0].q.id, "jaundice-2");
  assert.equal(p.first[0].q.options[p.first[0].top!.choice], "Unconjugated");
  assert.equal(p.first[1].q.id, "jaundice-8");
  const truth = people.filter((x) => x.answers["jaundice-2"]?.sure === 3 && x.answers["jaundice-2"].choice !== DEMO_QUESTIONS[1].answer).length;
  assert.ok(Math.abs(p.first[0].sureWrong - truth) <= 5, `${p.first[0].sureWrong} instead of ${truth}`);
  const worst = [...p.slides].sort((a, b) => b.sureWrong - a.sureWrong)[0];
  assert.equal(worst.page, 4);
});

test("too few answers never point at a question, and only the latest answer counts", () => {
  const few = Array.from({ length: MIN_CLASS - 1 }, (_, s) => pulseCode(Q35, { q0: { choice: 1, sure: 3 } }, `${s}`)!).join("\n");
  assert.deepEqual(classPulse(Q35, readPulse(few, Q35).codes).first, []);
  const mine = latestAnswers(Q35, "L", { "L:q0": { attempts: [{ choice: 2, confidence: "high" }, { choice: 0, confidence: "med" }] }, "L:q1": { attempts: [{ choice: 1 }] }, "other:q2": { attempts: [{ choice: 1 }] } });
  assert.deepEqual(mine, { q0: { choice: 0, sure: 2 }, q1: { choice: 1, sure: 0 } });
});
