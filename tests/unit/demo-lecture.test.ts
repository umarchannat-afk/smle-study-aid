import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { GET } from "../../src/app/demo-data/[file]/route";
import { DEMO_LECTURE_ID, DEMO_STATS, demoSlideUrl, demoStart } from "../../src/app/demo/demo-lecture";
import { ankiCsv, demoResponse, type DemoPractice } from "../../src/app/demo/demo-api";
import type { StudyContent } from "../../src/lib/schema/lecture";

const params = (file: string) => ({ params: Promise.resolve({ file }) });
const lecture = (async () => (await GET(new Request("http://x/"), params("lecture.json"))).json())();
const practice = (async () => (await GET(new Request("http://x/"), params("practice.json"))).json() as Promise<DemoPractice>)();

// the demo's own static files are served from the build output; nothing else may be fetched
const fetched: string[] = [];
globalThis.fetch = (async (input: RequestInfo | URL) => {
  const url = String(input);
  fetched.push(url);
  if (url.endsWith("/demo-data/practice.json")) return new Response(JSON.stringify(await practice));
  throw new Error(`unexpected network request: ${url}`);
}) as typeof fetch;
const call = async (path: string, method = "GET", body?: unknown) => {
  const { study } = await lecture as { study: StudyContent };
  return demoResponse(new URL(path, "http://demo.test"), method, body ? { method, body: JSON.stringify(body) } : undefined, study);
};

test("demo data is the complete, validated lecture", async () => {
  const l = await lecture;
  assert.equal(l.meta.id, DEMO_LECTURE_ID);
  assert.equal(l.report.complete, true);
  assert.equal(l.study.pages.length, DEMO_STATS.slides);
  assert.equal(l.study.pages.reduce((n: number, p: { sentences: unknown[] }) => n + p.sentences.length, 0), DEMO_STATS.sentences);
  assert.equal(l.activities.length, DEMO_STATS.games);
  assert.equal(l.study.loops.length, DEMO_STATS.animations);
  assert.equal(l.study.diagrams.length, DEMO_STATS.diagrams);
  assert.equal(l.pageText.length, DEMO_STATS.slides);
  assert.equal(l.coverage.length, DEMO_STATS.slides);
  assert.ok(l.audit.matched / l.audit.total >= 0.7);
  assert.ok(Array.isArray(l.audit.rows[0].kinds), "keyword kinds survive JSON");
  const p = await practice;
  assert.equal(p.flashcards.length, DEMO_STATS.flashcards);
  assert.equal(p.mcqs.length, DEMO_STATS.mcqs);
  assert.equal(p.clinical.length, DEMO_STATS.clinical);
  for (const q of [...p.mcqs, ...p.clinical]) {
    assert.ok(q.explanation.trim(), `${q.id} explains the answer`);
    q.options.forEach((_, i) => i === q.answer || assert.ok(q.whyWrong[i]?.trim(), `${q.id} explains wrong option ${i}`));
  }
});

test("every slide image exists", () => {
  for (let n = 1; n <= DEMO_STATS.slides; n++) assert.ok(fs.existsSync(`public${demoSlideUrl(n)}`), `slide ${n}`);
});

test("refresh and tour deep links open the right section", () => {
  assert.deepEqual(demoStart("?tab=mcq"), { tab: "mcq", tutor: false });
  assert.deepEqual(demoStart("?tab=nope"), { tab: "overview", tutor: false });
  assert.deepEqual(demoStart("?section=Animated%20atlas"), { tab: "atlas", tutor: false });
  assert.deepEqual(demoStart("?section=Tutor%20preview"), { tab: "overview", tutor: true });
  assert.deepEqual(demoStart(""), { tab: "overview", tutor: false });
});

test("premium flashcards and questions are answered from static files", async () => {
  const f = await (await call(`/api/lectures/${DEMO_LECTURE_ID}/flashcards`)).json();
  assert.equal(f.flashcards.length, DEMO_STATS.flashcards);
  const q = await (await call(`/api/lectures/${DEMO_LECTURE_ID}/questions`)).json();
  assert.equal(q.mcqs.length + q.clinical.length, DEMO_STATS.mcqs + DEMO_STATS.clinical);
});

test("the tutor answers offline from the lecture, with source pages", async () => {
  for (const [action, q] of [["ask", "How does norovirus spread?"], ["why", "H. pylori ulcer"], ["beginner", "rotavirus"], ["clinical", "H. pylori"]]) {
    const r = await (await call("/api/tutor", "POST", { lectureId: DEMO_LECTURE_ID, action, q })).json();
    assert.equal(r.mode, "offline", action);
    assert.equal(r.supported, true, `${action}: ${r.answer}`);
    assert.ok(r.pages.length > 0 && r.pages.every((p: number) => p >= 1 && p <= DEMO_STATS.slides), action);
  }
  const off = await (await call("/api/tutor", "POST", { action: "ask", q: "quantum chromodynamics lattice" })).json();
  assert.equal(off.supported, false, "says so when the lecture does not cover it");
  assert.deepEqual(await (await call("/api/tutor")).json(), { history: [] });
});

test("anything else is refused without touching the network or any data", async () => {
  for (const [path, method] of [["/api/guest/start", "POST"], ["/api/progress", "PUT"], [`/api/lectures/${DEMO_LECTURE_ID}/translation`, "POST"], ["/api/lectures/other/questions", "GET"]]) {
    const r = await call(path, method, {});
    assert.equal(r.status, 503, path);
  }
  assert.equal((await call("/api/tts", "POST", {})).status, 404);
  assert.ok(fetched.every((u) => u.endsWith("/demo-data/practice.json")), fetched.join(", "));
});

test("Anki export is built locally with one escaped row per card", async () => {
  const csv = ankiCsv((await practice).flashcards);
  assert.equal(csv.split("\n").length, DEMO_STATS.flashcards);
  const cell = '"(?:[^"\\n]|"")*"';
  for (const line of csv.split("\n")) assert.match(line, new RegExp(`^${cell},${cell},${cell}$`), "three quoted, escaped cells");
});
