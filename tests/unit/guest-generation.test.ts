import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { generateNext, parseJson, plan, salvage } from "../../functions/api/[[path]]";

/* A real SQLite database behind the D1 interface the Pages Function uses, so the claim/save/retry SQL runs for real. */
function d1() {
  const db = new DatabaseSync(":memory:");
  // the production table as it is today, before the timing columns (generateNext adds them itself)
  db.exec(readFileSync("schema.sql", "utf8").replace(", started INTEGER, finished INTEGER, ms INTEGER", ""));
  const stmt = (q: string, args: unknown[] = []) => ({
    bind: (...a: unknown[]) => stmt(q, a),
    run: async () => ({ meta: { changes: Number(db.prepare(q).run(...(args as never[])).changes) } }),
    first: async () => (db.prepare(q).get(...(args as never[])) ?? null) as never,
    all: async () => ({ results: db.prepare(q).all(...(args as never[])) as never[] }),
  });
  return { db, DB: { prepare: (q: string) => stmt(q), batch: async (list: { run(): Promise<unknown> }[]) => { for (const x of list) await x.run(); return []; } } };
}

const demo = JSON.parse(readFileSync("out/demo-data/lecture.json", "utf8"));
const pages = (demo.pageText as { n: number; text: string }[]).slice(0, 8).map((p) => ({ n: p.n, text: p.text, emphasis: [] as string[] }));
const explained = (n: number) => structuredClone(demo.study.pages.find((p: { n: number }) => p.n === n));
const target = "pages:5-6"; // demo slides 5 and 6 are both study slides

function setup() {
  const { db, DB } = d1();
  const t = Date.now();
  db.prepare("INSERT INTO lectures (id, guest_id, title, page_count, pages, created, expires) VALUES ('L', 'g', 'T', ?, ?, ?, ?)").run(pages.length, JSON.stringify(pages), t, t + 3600_000);
  plan(pages).forEach((k, i) => db.prepare("INSERT INTO sections (lecture_id, ord, key, status) VALUES ('L', ?, ?, ?)").run(i, k, k === target ? "pending" : "done"));
  return { db, env: { DB, GEMINI_API_KEY: "test", AI_MODEL: "fast", AI_MODEL_FALLBACK: "strong" } as never, lec: { id: "L", pages: JSON.stringify(pages) } };
}
function gemini(reply: (model: string) => Response) {
  const real = globalThis.fetch; const calls: string[] = [];
  globalThis.fetch = (async (url: string) => { const model = String(url).split("/models/")[1].split(":")[0]; calls.push(model); return reply(model); }) as typeof fetch;
  return { calls, restore: () => { globalThis.fetch = real; } };
}
const answer = (value: unknown) => new Response(JSON.stringify({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify(value) }] } }] }), { status: 200 });
const row = (db: DatabaseSync, key: string) => db.prepare("SELECT * FROM sections WHERE lecture_id = 'L' AND key = ?").get(key) as Record<string, number | string | null>;

test("new lectures get the overview and 2-slide chunks first; old lectures keep their 4-slide keys", () => {
  const p = plan(pages);
  assert.deepEqual(p.slice(0, 5), ["overview", "pages:1-2", "pages:3-4", "pages:5-6", "pages:7-8"]);
  assert.ok(plan(pages, ["overview", "pages:1-4", "pages:5-8"]).includes("pages:5-8"), "an old lecture is not given new slide keys (no regeneration)");
});

test("an answer with a stray backslash is repaired instead of regenerated; correct escapes are kept", () => {
  assert.deepEqual(parseJson('{"a":"pH \\< 4 and \\alpha"}'), { a: "pH \\< 4 and \\alpha" });
  assert.deepEqual(parseJson('{"a":"keep \\\\n and \\"q\\""}'), { a: 'keep \\n and "q"' });
  assert.deepEqual(parseJson('{"a":[1,2,],}'), { a: [1, 2] });
});

test("one weak slide no longer throws away its neighbour: the good slide is saved, only the weak one is asked again", async () => {
  const { db, env, lec } = setup();
  const m = gemini(() => answer({ pages: [explained(5), { n: 6, title: "" }] }));
  try {
    const r = await generateNext(env, lec);
    assert.equal(r.done, target, JSON.stringify({ r, row: row(db, target) }));
    const saved = row(db, target);
    assert.equal(saved.status, "done");
    assert.deepEqual(JSON.parse(String(saved.data)).pages.map((p: { n: number }) => p.n), [5]);
    assert.equal(row(db, "pages:6-6").status, "pending", "slide 6 gets its own small section");
    assert.ok(Number(saved.ms) >= 0 && Number(saved.finished) >= Number(saved.started), "timing is recorded");
    assert.deepEqual(m.calls, ["fast"], "one AI call");
  } finally { m.restore(); }
});

test("a busy provider (429/503) backs off without using up the section's content attempts", async () => {
  const { db, env, lec } = setup();
  const m = gemini((model) => new Response("{}", { status: model === "fast" ? 503 : 429 }));
  try {
    const before = Date.now();
    const r = await generateNext(env, lec);
    assert.ok(r.error && r.retry);
    const s = row(db, target);
    assert.equal(s.status, "pending");
    assert.equal(s.attempts, 1, "a busy provider costs only the claim");
    assert.ok(Number(s.retry_at) >= before + 29_000, "waits at least 30 s");
  } finally { m.restore(); }
});

test("bad content fails a section after 3 tries; nothing retries forever", async () => {
  const { db, env, lec } = setup();
  const m = gemini(() => answer({ nothing: true }));
  try {
    for (let i = 0; i < 3; i++) { db.prepare("UPDATE sections SET retry_at = 0 WHERE key = ?").run(target); await generateNext(env, lec); }
    assert.equal(row(db, target).status, "failed");
    assert.deepEqual(m.calls, ["fast", "strong", "strong"], "the stronger model only after bad content");
  } finally { m.restore(); }
});

test("site-wide cap: no new AI call while 4 are in flight; a claim left by a killed request is picked up again", async () => {
  const { db, env, lec } = setup();
  const future = Date.now() + 60_000;
  for (const k of ["quick", "keywords", "concepts", "mcqs"]) db.prepare("UPDATE sections SET status = 'running', retry_at = ? WHERE key = ?").run(future, k);
  const m = gemini(() => answer({ pages: [explained(5), explained(6)] }));
  try {
    assert.deepEqual(await generateNext(env, lec), { busy: true });
    assert.deepEqual(m.calls, []);
    db.prepare("UPDATE sections SET retry_at = 0 WHERE status = 'running'").run(); // the 4 claims expired (requests killed)
    db.prepare("UPDATE sections SET status = 'running', retry_at = 1 WHERE key = ?").run(target);
    const r = await generateNext(env, lec);
    assert.ok(r.done || r.error, "an expired claim is claimable again");
  } finally { m.restore(); }
});

test("salvage keeps valid MCQs and drops only invalid ones", () => {
  const good = (demo.study as { pages: unknown[] }) && JSON.parse(readFileSync("content/lectures/micro-gastritis-viral-ge/questions.json", "utf8"));
  const mcqs = (good.mcqs ?? good).slice(0, 3);
  const { value } = salvage("mcqs", { mcqs: [...mcqs, { stem: "broken" }] }, pages);
  assert.equal((value.mcqs as unknown[]).length, mcqs.length);
});

const rawAnswer = (text: string) => new Response(JSON.stringify({ candidates: [{ finishReason: "STOP", content: { parts: [{ text }] } }] }), { status: 200 });

test("answers Gemini returned 'unparsable' in production are repaired: raw line breaks and a cut-off end", () => {
  assert.deepEqual(parseJson('{"a":"line one\nline two","b":[1,2]}'), { a: "line one\nline two", b: [1, 2] });
  assert.deepEqual(parseJson('{"a":[{"x":1},{"x":2},{"x":'), { a: [{ x: 1 }, { x: 2 }] });
});

test("a cut-off slide answer keeps the complete slide and asks again only for the cut-off one (one AI call)", async () => {
  const { db, env, lec } = setup();
  const text = JSON.stringify({ pages: [explained(5), explained(6)] });
  const m = gemini(() => rawAnswer(text.slice(0, text.length - 400))); // the second slide is cut off mid-way
  try {
    const r = await generateNext(env, lec);
    assert.equal(r.done, target, JSON.stringify(r));
    assert.deepEqual(JSON.parse(String(row(db, target).data)).pages.map((p: { n: number }) => p.n), [5]);
    assert.equal(row(db, "pages:6-6").status, "pending");
    assert.equal(m.calls.length, 1);
  } finally { m.restore(); }
});
