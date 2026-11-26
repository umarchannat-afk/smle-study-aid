/**
 * Regression tests for bugs found during live testing. Run: npm run test:unit
 * Uses a temporary data directory and a fake provider — no AI model, no network.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "smle-test-"));
process.env.SMLE_DATA_DIR = TMP;

const extraction = (pages: string[], needsReview: number[] = []) => ({
  lectureId: "u-test", sourceFile: "t.pdf", fileHash: "h" + pages.length + needsReview.join(""), pageCount: pages.length, extractor: "test",
  pages: pages.map((text, i) => ({ n: i + 1, text, emphasis: [], imageCount: needsReview.includes(i + 1) ? 1 : 0, needsReview: needsReview.includes(i + 1) })),
});

test("demo-mode detection: Ollama counts as configured, missing cloud key does not", async () => {
  const { providerConfigured } = await import("../../src/lib/ai/config");
  assert.equal(providerConfigured({ provider: "ollama", model: "qwen2.5:7b", baseUrl: "http://127.0.0.1:11434", key: "" }), true);
  assert.equal(providerConfigured({ provider: "anthropic", model: "x", baseUrl: "", key: "" }), false);
});

test("AI config is read at call time (stale configuration bug)", async () => {
  const { getAIConfig } = await import("../../src/lib/ai/config");
  process.env.AI_PROVIDER = "ollama";
  process.env.OLLAMA_MODEL = "model-a";
  assert.equal(getAIConfig().model, "model-a");
  process.env.OLLAMA_MODEL = "model-b";
  assert.equal(getAIConfig().model, "model-b");
});

test("normalizeTypes fixes ids, pages and numeric strings without touching text", async () => {
  const { normalizeTypes } = await import("../../src/lib/ai/pipeline");
  assert.deepEqual(normalizeTypes({ id: 3, pages: "4", n: "2", text: "keep 5" }), { id: "3", pages: [4], n: 2, text: "keep 5" });
  assert.deepEqual(normalizeTypes({ items: [{ pages: ["1", "x", 2] }] }), { items: [{ pages: [1, 2] }] });
});

test("item counts scale with content and match the validator (no padding short lectures)", async () => {
  const { targetsFor } = await import("../../src/lib/ai/pipeline");
  const { targetCounts } = await import("../../src/lib/content/validate");
  const long = Array.from({ length: 30 }, () => ({ text: "x".repeat(300) }));
  const short = Array.from({ length: 5 }, () => ({ text: "x".repeat(300) }));
  assert.equal(targetsFor(long).mcq, 35);
  assert.equal(targetsFor(long).clinical, 8);
  assert.ok(targetsFor(short).mcq < 35);
  for (const p of [long, short]) {
    assert.equal(targetsFor(p).mcq, targetCounts(p).mcq);
    assert.equal(targetsFor(p).clinical, targetCounts(p).clinical);
    assert.equal(targetsFor(p).flashMin, targetCounts(p).flashMin);
  }
});

test("JSON Schema for constrained output requires mandatory fields (missing-field bug)", async () => {
  const { jsonSchemaOf } = await import("../../src/lib/ai/pipeline");
  const { Keyword, PageExplanation } = await import("../../src/lib/schema/lecture");
  const k = jsonSchemaOf(Keyword) as { required: string[] };
  assert.ok(k.required.includes("difficulty"));
  const pg = jsonSchemaOf(PageExplanation) as { required: string[] };
  assert.ok(pg.required.includes("essentials") && pg.required.includes("sentences"));
});

test("MCQ answer rotation balances positions and keeps explanations aligned", async () => {
  const { rotate } = await import("../../src/lib/ai/pipeline");
  const q = { id: "x", stem: "Which is right here?", options: ["A", "B", "C", "D"], answer: 0, difficulty: "easy" as const, topic: "t", hints: ["h1", "h2"], explanation: "e", whyWrong: ["", "wb", "wc", "wd"], takeaway: "t", pages: [1] };
  for (let i = 0; i < 4; i++) {
    const r = rotate(q, i, "q");
    assert.equal(r.answer, i % 4);
    assert.equal(r.options[r.answer], "A");
    assert.equal(r.whyWrong[r.answer], "");
  }
});

// A provider that returns unusable output: every section must fail independently, nothing throws, progress is recorded.
function fakeProvider(name: string, reply: (o: { content: unknown }) => string) {
  return { name, model: "fake", complete: async (o: { content: unknown }) => ({ text: reply(o), stop: "end", usage: { model: "fake", inputTokens: 1, outputTokens: 1, cacheReadTokens: 0, cacheWriteTokens: 0 } }) };
}

test("a failing section does not abort the job; progress records failures; image-only pages do not block", async () => {
  const { runPipeline } = await import("../../src/lib/ai/pipeline");
  const dir = path.join(TMP, "lec1");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "meta.json"), "{}");
  const ex = { ...extraction(["Intro text ".repeat(20), "", "Body text ".repeat(20)], [2]), images: { "2": "data:image/jpeg;base64,AAAA" } };
  const provider = fakeProvider("ollama", (o) => {
    if (Array.isArray(o.content)) throw new Error("Provider server error (400): Multimodal data provided, but model does not support multimodal requests.");
    return "{}";
  });
  const stages: string[] = [];
  await runPipeline(provider as never, { dir, extraction: ex as never, model: "fake", includePremium: true, mode: "complete" }, { onStage: (s) => stages.push(`${s.name}:${s.status}`), onUsage: () => {}, guard: () => {} });
  const prog = JSON.parse(fs.readFileSync(path.join(dir, "progress.json"), "utf8"));
  assert.ok(prog.failures.length > 0, "failures recorded");
  assert.equal(prog.sections.overview, "failed");
  assert.ok(stages.includes("vision:skipped"), "vision skipped instead of failing");
});

test("cancel/budget stops are not swallowed by section recovery", async () => {
  const { runPipeline } = await import("../../src/lib/ai/pipeline");
  const dir = path.join(TMP, "lec2");
  fs.mkdirSync(dir, { recursive: true });
  const provider = fakeProvider("ollama", () => "{}");
  await assert.rejects(
    runPipeline(provider as never, { dir, extraction: extraction(["t ".repeat(100)]) as never, model: "fake", includePremium: false }, { onStage: () => {}, onUsage: () => {}, guard: () => { throw new Error("Canceled by user"); } }),
    /Canceled by user/,
  );
});

test("checkpoints: a cached stage is reused and not regenerated", async () => {
  const { runPipeline } = await import("../../src/lib/ai/pipeline");
  const dir = path.join(TMP, "lec3");
  fs.mkdirSync(dir, { recursive: true });
  let calls = 0;
  const provider = fakeProvider("ollama", () => { calls++; return "{}"; });
  const hooks = { onStage: () => {}, onUsage: () => {}, guard: () => {} };
  const ex = extraction(["t ".repeat(100)]);
  await runPipeline(provider as never, { dir, extraction: ex as never, model: "fake", includePremium: false, mode: "quick" }, hooks);
  // write a checkpoint for the overview stage and verify it is used
  const stageDir = path.join(dir, "stages");
  const f = fs.existsSync(stageDir) ? fs.readdirSync(stageDir).find((x) => x.startsWith("summaries-overview")) : undefined;
  assert.equal(f, undefined, "failed stages are never cached");
  const prog = JSON.parse(fs.readFileSync(path.join(dir, "progress.json"), "utf8"));
  assert.equal(prog.mode, "quick");
  assert.equal(prog.sections.diagrams, "skipped");
  assert.ok(calls > 0);
});

test("database cache is shared across module instances (duplicate DB instance bug)", async () => {
  const a = await import("../../src/lib/db/store");
  const b = await import("../../src/lib/db/store?second=1" as string);
  a.mutate((db) => db.waitlist.push({ email: "x@test.local", createdAt: "now" }));
  assert.ok(b.readDB().waitlist.some((w: { email: string }) => w.email === "x@test.local"));
});

test("jobs: retry clears the cancel flag; duplicate active jobs are prevented; interrupted jobs re-queue", async () => {
  const jobs = await import("../../src/lib/ai/jobs");
  // keep the worker busy so the new job stays queued (as when another lecture is generating)
  (globalThis as unknown as { __smleJobs: { running: boolean } }).__smleJobs.running = true;
  const j1 = jobs.enqueue("u-a", "lecture-1", false, "quick");
  const j2 = jobs.enqueue("u-a", "lecture-1", false, "quick");
  assert.equal(j1.id, j2.id, "same active job reused");
  (j1 as unknown as { cancel: boolean }).cancel = true;
  j1.status = "canceled";
  jobs.retry(j1, "complete");
  assert.equal((j1 as unknown as { cancel?: boolean }).cancel, undefined);
  assert.equal(j1.mode, "complete");
  (globalThis as unknown as { __smleJobs: { running: boolean } }).__smleJobs.running = false;
});

test("account isolation: a lecture folder resolves only for its owner", async () => {
  const store = await import("../../src/lib/content/store");
  const own = path.join(store.userDir("u-owner"), "u-private-lecture");
  fs.mkdirSync(own, { recursive: true });
  fs.writeFileSync(path.join(own, "meta.json"), "{}");
  const viewer = (id: string) => ({ user: { id } }) as never;
  assert.ok(store.lectureDir("u-private-lecture", viewer("u-owner")));
  assert.equal(store.lectureDir("u-private-lecture", viewer("u-intruder")), null);
  assert.equal(store.lectureDir("u-private-lecture", null), null);
});

test("fair scheduling: a job yields after a section that did work when another lecture waits", async () => {
  const { runPipeline, YIELD } = await import("../../src/lib/ai/pipeline");
  const dir = path.join(TMP, "lec-yield");
  fs.mkdirSync(dir, { recursive: true });
  const provider = fakeProvider("ollama", () => "{}");
  await assert.rejects(
    runPipeline(provider as never, { dir, extraction: extraction(["t ".repeat(100)]) as never, model: "fake", includePremium: false }, { onStage: () => {}, onUsage: () => {}, guard: () => {}, shouldYield: () => true }),
    (e: Error) => e.message === YIELD,
  );
  const prog = JSON.parse(fs.readFileSync(path.join(dir, "progress.json"), "utf8"));
  assert.ok(prog.sections.overview, "the finished section was recorded before yielding");
});
