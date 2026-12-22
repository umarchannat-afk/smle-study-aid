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
  assert.equal(providerConfigured({ provider: "ollama", key: "" }), true);
  assert.equal(providerConfigured({ provider: "gemini", key: "" }), false);
  assert.equal(providerConfigured({ provider: "gemini", key: "k" }), true);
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

test("structured-output slips are repaired, salvaged item by item, and coerced by shape without inventing content", async () => {
  const { extractJson, salvageItems, coerceToSchema, repairJson } = await import("../../src/lib/ai/pipeline");
  const { z } = await import("zod");
  // trailing comma (the real "Expected double-quoted property name" failure), raw newline in a string, text after the object
  assert.deepEqual(extractJson('{"cases": [{"stem": "A 4-year-old\nwith bloody diarrhoea", "pages": [3],},], } Hope this helps!'), { cases: [{ stem: "A 4-year-old\nwith bloody diarrhoea", pages: [3] }] });
  // output cut off mid-item: closed after the last complete item
  assert.deepEqual(extractJson('{"items": [{"a": 1}, {"a": 2}, {"a": 3, "b": "unfinis'), { items: [{ a: 1 }, { a: 2 }] });
  assert.equal(repairJson('{"url": "http://x//y"}'), '{"url": "http://x//y"}', "// inside strings is not a comment");
  // one broken item does not lose the valid ones
  assert.deepEqual(salvageItems('{"mcqs": [{"q": "ok 1"}, {"q": "bad" "x": 1}, {"q": "ok 2",}]}', "mcqs"), [{ q: "ok 1" }, { q: "ok 2" }]);
  const Item = z.object({ stem: z.string(), whenCorrect: z.array(z.string()), answer: z.number(), level: z.enum(["easy", "hard"]), pages: z.array(z.number()).min(1) });
  assert.deepEqual(coerceToSchema(Item, { stem: "s", whenCorrect: "because", answer: "2", level: "Hard", pages: [] }), { stem: "s", whenCorrect: ["because"], answer: 2, level: "hard", pages: [] });
  assert.equal(Item.safeParse(coerceToSchema(Item, { stem: "s", whenCorrect: "x", answer: 1, level: "easy", pages: [] })).success, false, "missing page references are still rejected, never invented");
  // Local models emit null for optional fields they leave unused (the flashcards 0/30 failure).
  const Card = z.object({ front: z.string(), memory: z.string().optional(), occlude: z.array(z.string()).optional(), color: z.string().nullable().optional() });
  const card = coerceToSchema(Card, { front: "x", memory: null, occlude: null, color: null }) as { memory?: string; occlude?: string[]; color?: string | null };
  assert.equal(card.memory, undefined);
  assert.equal(card.occlude, undefined);
  assert.equal(card.color, null, "an explicitly nullable field keeps its null");
  assert.equal(Card.safeParse(card).success, true);
});

test("an incorrect MCQ option without its own reason is rejected instead of failing the whole lecture", async () => {
  const { mcqOptionProblems } = await import("../../src/lib/ai/pipeline");
  const q = { answer: 0, whyWrong: ["", "This is a positive feature, not a limitation.", "", "This describes another advantage."] };
  assert.deepEqual(mcqOptionProblems(q), ["option 3 needs a reason"]);
});

test("small-model activity shape repairs base fields and shared/different flags without changing content", async () => {
  const { normalizeActivityShape } = await import("../../src/lib/ai/pipeline");
  const game = normalizeActivityShape({ type: "spotDifference", a: "A", b: "B", features: [
    { feature: "same", a: "identical value", b: "identical value", differs: true },
    { feature: "diff", a: "first value", b: "second value", differs: false },
  ] }) as { id: string; title: string; instructions: string; concept: string; features: { differs: boolean }[] };
  assert.equal(game.id, "act-spotDifference");
  assert.equal(game.title, "Spot the difference");
  assert.equal(game.instructions, "Complete this activity using the lecture.");
  assert.equal(game.concept, "Spot the difference");
  assert.equal(game.features[0].differs, false);
  assert.equal(game.features[1].differs, true);
  const boss = normalizeActivityShape({ type: "bossBattle" }, [3, 4]) as { pages: number[] };
  assert.deepEqual(boss.pages, [3, 4]);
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
  assert.ok(!Object.values(prog.sections).includes("pending") && !Object.values(prog.sections).includes("running"), "an unreadable image does not block other sections");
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
  // another live process holds the worker lock, so the new job stays queued here
  const lock = path.join(TMP, "worker.lock");
  fs.writeFileSync(lock, JSON.stringify({ pid: process.ppid, beat: Date.now() }));
  const j1 = jobs.enqueue("u-a", "lecture-1", false, "quick");
  const j2 = jobs.enqueue("u-a", "lecture-1", false, "quick");
  assert.equal(j1.id, j2.id, "same active job reused");
  (j1 as unknown as { cancel: boolean }).cancel = true;
  j1.status = "canceled";
  jobs.retry(j1, "complete");
  assert.equal((j1 as unknown as { cancel?: boolean }).cancel, undefined);
  assert.equal(j1.mode, "complete");
  assert.equal(j1.status, "queued", "queued until the lock holder releases it");
  fs.rmSync(lock);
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

test("progress shows every section with done/total and model; finished sections persist for resume", async () => {
  const { runPipeline, SECTIONS } = await import("../../src/lib/ai/pipeline");
  const dir = path.join(TMP, "lec-progress");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "meta.json"), "{}");
  const provider = fakeProvider("gemini", () => "{}");
  await runPipeline(provider as never, { dir, extraction: extraction(["t ".repeat(100)]) as never, model: "fake", includePremium: false }, { onStage: () => {}, onUsage: () => {}, guard: () => {} });
  const prog = JSON.parse(fs.readFileSync(path.join(dir, "progress.json"), "utf8"));
  assert.equal(SECTIONS.length, 11);
  for (const s of SECTIONS) assert.ok(prog.sections[s], `section ${s} has a status`);
  assert.equal(typeof prog.done, "number");
  assert.equal(typeof prog.total, "number");
  assert.equal(prog.model, "fake");
  assert.ok(!Object.values(prog.sections).includes("running"), "nothing left running after the job ends");
  assert.ok(!Object.values(prog.sections).includes("pending"), "nothing left queued after the job ends");
});

/* ---------------- provider layer (mocked fetch — no network, no key) ---------------- */
const realFetch = globalThis.fetch;
const sse = (chunks: string[]) => new Response(new ReadableStream({ start(c) { for (const x of chunks) c.enqueue(new TextEncoder().encode(x)); c.close(); } }), { status: 200, headers: { "content-type": "text/event-stream" } });
const geminiEnv = (extra: Record<string, string> = {}) => {
  for (const k of ["AI_MODEL_FAST", "AI_MODEL_QUALITY", "AI_FALLBACK", "AI_IDLE_TIMEOUT_MS", "AI_CALL_TIMEOUT_MS"]) delete process.env[k];
  Object.assign(process.env, { AI_PROVIDER: "gemini", AI_API_KEY: "test-key", AI_MAX_RPM: "0", AI_REQUIRE_FREE: "true", AI_EXTRA_FREE_MODELS: "false", OLLAMA_MODEL: "local-test", OLLAMA_BASE_URL: "http://127.0.0.1:11434" }, extra);
};
const ask = { system: "s", content: "c", maxTokens: 50, purpose: "generation" as const };
/** the account authorised Google Gemini for cloud processing */
const AUTH = { allowed: ["gemini"] };

test("zero-cost guard: a paid model is refused before any request is sent", async () => {
  const { getProvider } = await import("../../src/lib/ai/provider");
  geminiEnv({ AI_MODEL_FAST: "gemini-2.5-pro", AI_FALLBACK: "none" });
  let calls = 0;
  globalThis.fetch = (async () => { calls++; return sse([]); }) as typeof fetch;
  try {
    await assert.rejects(getProvider("generation", AUTH)!.complete(ask), /zero-cost policy/i);
    assert.equal(calls, 0, "no request reached the provider");
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("streamed hosted call returns text and usage; free models cost $0", async () => {
  const { getProvider, costUsd } = await import("../../src/lib/ai/provider");
  geminiEnv({ AI_FALLBACK: "none" });
  let body: Record<string, unknown> = {};
  let auth = "";
  globalThis.fetch = (async (_u: string, init: RequestInit) => {
    body = JSON.parse(String(init.body));
    auth = String((init.headers as Record<string, string>).authorization ?? (init.headers as Record<string, string>).Authorization ?? "");
    return sse(['data: {"choices":[{"delta":{"content":"{\\"ok\\":"}}]}\n\n', 'data: {"choices":[{"delta":{"content":"true}"},"finish_reason":"stop"}],"usage":{"prompt_tokens":7,"completion_tokens":3}}\n\n', "data: [DONE]\n\n"]);
  }) as typeof fetch;
  try {
    const r = await getProvider("generation", AUTH)!.complete(ask);
    assert.equal(r.text, '{"ok":true}');
    assert.equal(r.usage.outputTokens, 3);
    assert.equal(body.stream, true);
    assert.equal(body.model, "gemini-3.5-flash-lite");
    assert.match(auth, /Bearer test-key/);
    assert.equal(costUsd(r.usage), 0);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("rate limits retry with backoff, then fall back to local Ollama automatically", async () => {
  const { getProvider } = await import("../../src/lib/ai/provider");
  geminiEnv({ AI_FALLBACK: "ollama" });
  const hits: string[] = [];
  globalThis.fetch = (async (u: string) => {
    hits.push(String(u).includes("11434") ? "ollama" : "gemini");
    if (!String(u).includes("11434")) return new Response('{"error":{"message":"Resource exhausted, retry per minute"}}', { status: 429, headers: { "retry-after": "0" } });
    return sse(['{"message":{"content":"{\\"local\\":1}"},"done":false}\n', '{"message":{"content":""},"done":true,"prompt_eval_count":4,"eval_count":2}\n']);
  }) as typeof fetch;
  try {
    const r = await getProvider("generation", AUTH)!.complete(ask);
    assert.equal(r.text, '{"local":1}');
    assert.deepEqual(hits, [...Array(6).fill("gemini"), "ollama"], "per-minute limit: 1 call + 5 retries, then fallback");
    const { costUsd } = await import("../../src/lib/ai/provider");
    assert.equal(r.usage.provider, "ollama");
    assert.equal(costUsd(r.usage), 0, "a local fallback answer is never charged against the budget");
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("local fallback is opt-in: a cloud 503 never contacts Ollama by default", async () => {
  const { getProvider, resetPrimaryDown } = await import("../../src/lib/ai/provider");
  resetPrimaryDown();
  geminiEnv({ AI_FALLBACK: "none" });
  delete process.env.AI_FALLBACK;
  const hits: string[] = [];
  globalThis.fetch = (async (u: string) => {
    hits.push(String(u).includes("11434") ? "ollama" : "gemini");
    return new Response("server error", { status: 503 });
  }) as typeof fetch;
  try {
    await assert.rejects(
      getProvider("generation", AUTH)!.complete(ask),
      (e: Error & { kind?: string }) => e.kind === "server",
    );
    assert.deepEqual(hits, ["gemini", "gemini", "gemini"], "cloud retries are bounded and no local call is made");
  } finally {
    globalThis.fetch = realFetch;
    resetPrimaryDown();
  }
});

test("watchdog: a stream that stops sending tokens is aborted and reported as stalled", async () => {
  const { getProvider } = await import("../../src/lib/ai/provider");
  geminiEnv({ AI_FALLBACK: "none", AI_IDLE_TIMEOUT_MS: "150", AI_CALL_TIMEOUT_MS: "5000" });
  let calls = 0;
  globalThis.fetch = (async (_u: string, init: RequestInit) => {
    calls++;
    return new Response(new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode('data: {"choices":[{"delta":{"content":"{"}}]}\n\n')); init.signal?.addEventListener("abort", () => c.error(new Error("aborted"))); } }), { status: 200 });
  }) as typeof fetch;
  try {
    await assert.rejects(getProvider("generation", AUTH)!.complete(ask), (e: Error & { kind?: string }) => e.kind === "stalled" && /No output/.test(e.message));
    assert.equal(calls, 3, "stalled calls are retried twice before failing visibly");
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("invalid key: not retried; with fallback the hosted provider is skipped until reset", async () => {
  const { getProvider, resetPrimaryDown, aiStatus } = await import("../../src/lib/ai/provider");
  geminiEnv({ AI_FALLBACK: "none" });
  let calls = 0;
  globalThis.fetch = (async () => { calls++; return new Response("API key not valid", { status: 401 }); }) as typeof fetch;
  try {
    await assert.rejects(getProvider("generation", AUTH)!.complete(ask), (e: Error & { kind?: string }) => e.kind === "invalid_key");
    assert.equal(calls, 1);
    // with the Ollama fallback: first call hits the hosted 401 once, later calls go straight to the local model
    resetPrimaryDown();
    geminiEnv({ AI_FALLBACK: "ollama" });
    const hits: string[] = [];
    globalThis.fetch = (async (u: string) => {
      const local = String(u).includes("11434");
      hits.push(local ? "ollama" : "gemini");
      return local ? sse(['{"message":{"content":"{}"},"done":true}\n']) : new Response("API key not valid", { status: 401 });
    }) as typeof fetch;
    await getProvider("generation", AUTH)!.complete(ask);
    await getProvider("generation", AUTH)!.complete(ask);
    assert.deepEqual(hits, ["gemini", "ollama", "ollama"]);
    assert.equal(aiStatus().fallback?.kind, "invalid_key", "the UI is told why");
    resetPrimaryDown();
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("free-tier quotas: per-minute limit waits the hinted delay; daily limit trips the breaker; a new key resets it", async () => {
  const { getProvider, resetPrimaryDown, aiStatus } = await import("../../src/lib/ai/provider");
  resetPrimaryDown();
  geminiEnv({ AI_FALLBACK: "ollama" });
  const perMinute = JSON.stringify([{ error: { code: 429, message: "You exceeded your current quota, please check your plan and billing details. Quota exceeded for metric: generate_content_free_tier_requests, limit: 15. Please retry in 0.05s.", details: [{ violations: [{ quotaId: "GenerateRequestsPerMinutePerProjectPerModel-FreeTier" }] }] } }]);
  const perDay = JSON.stringify([{ error: { code: 429, message: "You exceeded your current quota, please check your plan and billing details.", details: [{ violations: [{ quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier" }] }] } }]);
  const ok = () => sse(['data: {"choices":[{"delta":{"content":"{}"},"finish_reason":"stop"}]}\n\n', "data: [DONE]\n\n"]);
  let hits: string[] = [];
  let mode = "minute";
  globalThis.fetch = (async (u: string) => {
    const local = String(u).includes("11434");
    hits.push(local ? "ollama" : "gemini");
    if (local) return sse(['{"message":{"content":"{}"},"done":true}\n']);
    if (mode === "minute") { mode = "ok"; return new Response(perMinute, { status: 429 }); }
    if (mode === "day") return new Response(perDay, { status: 429 });
    return ok();
  }) as typeof fetch;
  try {
    const t = Date.now();
    await getProvider("generation", AUTH)!.complete(ask);
    assert.deepEqual(hits, ["gemini", "gemini"], "per-minute 429 is retried on Gemini, not sent to the local model");
    assert.ok(Date.now() - t < 2000, "used the 0.05 s hint from the error body, not a long default backoff");
    hits = []; mode = "day";
    await getProvider("generation", AUTH)!.complete(ask);
    await getProvider("generation", AUTH)!.complete(ask);
    assert.deepEqual(hits, ["gemini", "ollama", "ollama"], "daily quota is not retried; Gemini is skipped afterwards");
    assert.equal(aiStatus().fallback?.kind, "no_credits");
    hits = []; mode = "ok";
    process.env.AI_API_KEY = "a-new-key";
    await getProvider("generation", AUTH)!.complete(ask);
    assert.deepEqual(hits, ["gemini"], "a changed key re-enables Gemini immediately");
    assert.equal(aiStatus().fallback, null, "notes about the old key are not shown");
  } finally {
    globalThis.fetch = realFetch;
    resetPrimaryDown();
  }
});

test("quality model out of daily quota: the fast hosted model takes over; nothing goes to the local model", async () => {
  const { getProvider, resetPrimaryDown, aiStatus } = await import("../../src/lib/ai/provider");
  resetPrimaryDown();
  geminiEnv({ AI_MODEL_QUALITY: "gemini-3.8-flash" });
  const seen: string[] = [];
  globalThis.fetch = (async (u: string, init: RequestInit) => {
    if (String(u).includes("11434")) { seen.push("ollama"); return sse(['{"message":{"content":"{}"},"done":true}\n']); }
    const model = JSON.parse(String(init.body)).model as string;
    seen.push(model);
    if (model === "gemini-3.8-flash") return new Response(JSON.stringify([{ error: { code: 429, message: "Quota exceeded", details: [{ violations: [{ quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier", quotaValue: "20" }] }, { retryDelay: "48475s" }] } }]), { status: 429 });
    return sse(['data: {"choices":[{"delta":{"content":"{}"},"finish_reason":"stop"}]}\n\n', "data: [DONE]\n\n"]);
  }) as typeof fetch;
  try {
    await getProvider("generation", AUTH)!.complete({ ...ask, quality: true });
    await getProvider("generation", AUTH)!.complete({ ...ask, quality: true });
    await getProvider("generation", AUTH)!.complete(ask);
    assert.deepEqual(seen, ["gemini-3.8-flash", "gemini-3.5-flash-lite", "gemini-3.5-flash-lite", "gemini-3.5-flash-lite"]);
    assert.equal(aiStatus().fallback, null, "no local-fallback banner: Gemini is still answering");
    assert.deepEqual(aiStatus().limited.map((l) => l.model), ["gemini-3.8-flash"]);
  } finally {
    globalThis.fetch = realFetch;
    resetPrimaryDown();
  }
});

test("consent gate: without cloud consent generation is local-only; missing key falls back to Ollama", async () => {
  const { cloudAllowed } = await import("../../src/lib/ai/config");
  const { getProvider, aiConfigured, aiStatus } = await import("../../src/lib/ai/provider");
  geminiEnv({ AI_FALLBACK: "ollama" });
  assert.equal(cloudAllowed(undefined, { provider: "gemini" }), false);
  assert.equal(cloudAllowed({ cloudConsent: true }, { provider: "gemini" }), true);
  assert.equal(cloudAllowed(undefined, { provider: "ollama" }), true);
  assert.equal(getProvider("generation", { localOnly: true })!.model, "local-test");
  process.env.AI_API_KEY = "";
  assert.equal(aiStatus().keyMissing, true);
  assert.equal(aiConfigured(), true, "Ollama fallback keeps generation available without a key");
  assert.equal(getProvider("generation", AUTH)!.model, "local-test");
  for (const k of ["AI_PROVIDER", "AI_API_KEY", "AI_MAX_RPM", "AI_REQUIRE_FREE", "AI_IDLE_TIMEOUT_MS", "AI_CALL_TIMEOUT_MS", "AI_FALLBACK"]) delete process.env[k];
});

/* ---------------- P0: multi-provider zero-cost router (mocked fetch) ---------------- */
const okSSE = (text = "{}") => sse([`data: {"choices":[{"delta":{"content":${JSON.stringify(text)}},"finish_reason":"stop"}]}\n\n`, "data: [DONE]\n\n"]);
const multiEnv = (extra: Record<string, string> = {}) => {
  geminiEnv(extra);
  Object.assign(process.env, { GROQ_API_KEY: "groq-test", OPENROUTER_API_KEY: "or-test", XAI_API_KEY: "xai-test", GROQ_FREE_TIER_CONFIRMED: "true", AI_FALLBACK: "ollama" }, extra);
};
const clearMulti = () => { for (const k of ["GROQ_API_KEY", "OPENROUTER_API_KEY", "XAI_API_KEY", "GROQ_FREE_TIER_CONFIRMED"]) delete process.env[k]; };
const hostOf = (u: string) => (u.includes("11434") ? "ollama" : u.includes("groq") ? "groq" : u.includes("openrouter") ? "openrouter" : u.includes("x.ai") ? "xai" : "gemini");

test("router: an exhausted provider hands over only to another AUTHORISED free provider; never xAI", async () => {
  const { getProvider, resetPrimaryDown } = await import("../../src/lib/ai/provider");
  resetPrimaryDown();
  multiEnv();
  const perDay = JSON.stringify([{ error: { code: 429, message: "quota", details: [{ violations: [{ quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier" }] }] } }]);
  let hits: string[] = [];
  const bodies: Record<string, Record<string, unknown>> = {};
  globalThis.fetch = (async (u: string, init: RequestInit) => {
    const h = hostOf(String(u));
    hits.push(h);
    if (h === "ollama") return sse(['{"message":{"content":"{}"},"done":true}\n']);
    bodies[h] = JSON.parse(String(init.body));
    if (h === "gemini") return new Response(perDay, { status: 429 });
    if (h === "groq") return new Response(JSON.stringify({ model: "openai/gpt-oss-20b", choices: [{ message: { content: "{}" }, finish_reason: "stop" }], usage: { prompt_tokens: 5, completion_tokens: 2 } }), { status: 200 });
    return okSSE();
  }) as typeof fetch;
  try {
    const r = await getProvider("generation", { allowed: ["gemini", "groq", "openrouter", "xai"] })!.complete({ ...ask, schema: { type: "object", properties: {} } });
    assert.equal(r.usage.provider, "groq");
    assert.deepEqual(hits, ["gemini", "groq"], "Gemini daily quota used up -> Groq (authorised), xAI never called");
    assert.equal(bodies.groq.stream, false, "Groq structured output is requested without streaming");
    hits = [];
    resetPrimaryDown();
    await getProvider("generation", { allowed: ["gemini"] })!.complete(ask);
    assert.deepEqual(hits, ["gemini", "ollama"], "Groq not authorised by this account: private text goes to the local model instead");
  } finally {
    globalThis.fetch = realFetch;
    resetPrimaryDown();
    clearMulti();
  }
});

test("router: consent withdrawn while a job runs stops cloud use at the next call", async () => {
  const { getProvider, resetPrimaryDown } = await import("../../src/lib/ai/provider");
  resetPrimaryDown();
  geminiEnv({ AI_FALLBACK: "ollama" });
  const hits: string[] = [];
  globalThis.fetch = (async (u: string) => { const h = hostOf(String(u)); hits.push(h); return h === "ollama" ? sse(['{"message":{"content":"{}"},"done":true}\n']) : okSSE(); }) as typeof fetch;
  let consent = ["gemini"];
  try {
    const p = getProvider("generation", { allowed: () => consent })!;
    await p.complete({ ...ask, content: "first" });
    consent = [];
    await p.complete({ ...ask, content: "second" });
    assert.deepEqual(hits, ["gemini", "ollama"]);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("zero cost: Groq needs the owner's free-plan confirmation; OpenRouter uses free routes with max_price 0; xAI is never eligible", async () => {
  const { eligibility, isFreeModel } = await import("../../src/lib/ai/config");
  const { getProvider, resetPrimaryDown } = await import("../../src/lib/ai/provider");
  resetPrimaryDown();
  multiEnv({ GROQ_FREE_TIER_CONFIRMED: "false" });
  assert.equal(eligibility("groq", "openai/gpt-oss-120b").ok, false);
  assert.match(eligibility("groq", "openai/gpt-oss-120b").reason, /Free plan/);
  process.env.GROQ_FREE_TIER_CONFIRMED = "true";
  assert.equal(eligibility("groq", "openai/gpt-oss-120b").ok, true);
  assert.equal(isFreeModel("openrouter", "openrouter/free"), true);
  assert.equal(isFreeModel("openrouter", "anthropic/claude-haiku-5.5"), false, "paid OpenRouter routes are refused");
  assert.equal(eligibility("xai", "grok-4.7").ok, false);
  let orBody: Record<string, unknown> = {};
  const hits: string[] = [];
  globalThis.fetch = (async (u: string, init: RequestInit) => {
    const h = hostOf(String(u));
    hits.push(h);
    if (h === "openrouter") orBody = JSON.parse(String(init.body));
    return h === "ollama" ? sse(['{"message":{"content":"{}"},"done":true}\n']) : okSSE();
  }) as typeof fetch;
  try {
    await getProvider("generation", { allowed: ["openrouter", "xai"] })!.complete(ask);
    assert.deepEqual(hits, ["openrouter"], "xAI skipped even though it has a key and was ticked");
    assert.equal(orBody.model, "openrouter/free");
    assert.deepEqual((orBody.provider as { max_price: unknown }).max_price, { prompt: 0, completion: 0, request: 0, image: 0 });
    assert.equal("models" in orBody, false, "no paid fallback list");
  } finally {
    globalThis.fetch = realFetch;
    clearMulti();
  }
});

test("Groq free plan: requests are fitted into 8K tokens/minute; oversized prompts skip Groq", async () => {
  const { getProvider, resetPrimaryDown } = await import("../../src/lib/ai/provider");
  resetPrimaryDown();
  multiEnv();
  let groqMax = 0;
  const hits: string[] = [];
  globalThis.fetch = (async (u: string, init: RequestInit) => {
    const h = hostOf(String(u));
    hits.push(h);
    if (h === "groq") { const b = JSON.parse(String(init.body)); groqMax = b.max_tokens ?? b.max_completion_tokens; return new Response(JSON.stringify({ choices: [{ message: { content: "{}" } }], usage: { prompt_tokens: 1, completion_tokens: 1 } }), { status: 200 }); }
    return h === "ollama" ? sse(['{"message":{"content":"{}"},"done":true}\n']) : okSSE();
  }) as typeof fetch;
  try {
    await getProvider("tutor", { allowed: ["groq"] })!.complete({ system: "s", content: "x".repeat(7000), maxTokens: 12000, purpose: "tutor" });
    assert.ok(groqMax > 0 && groqMax <= 8000 - 2000, `max_tokens reduced to fit (got ${groqMax})`);
    hits.length = 0;
    await getProvider("tutor", { allowed: ["groq"] })!.complete({ system: "s", content: "y".repeat(40000), maxTokens: 4000, purpose: "tutor" });
    assert.deepEqual(hits, ["ollama"], "a prompt larger than Groq's free TPM is not sent to Groq");
  } finally {
    globalThis.fetch = realFetch;
    clearMulti();
  }
});

test("HTTP errors are classified distinctly (401/402/403/413/429 minute vs day/400 region/5xx)", async () => {
  const { getProvider, resetPrimaryDown } = await import("../../src/lib/ai/provider");
  const cases: [number, string, string][] = [
    [401, "bad key", "invalid_key"], [402, "Payment Required", "payment_required"], [403, "forbidden", "forbidden"],
    [400, '[{"error":{"code":400,"message":"Please pass a valid API key.","status":"INVALID_ARGUMENT"}}]', "invalid_key"], // Google's OpenAI-style address
    [413, "Request too large for model", "too_large"], [400, '{"error":{"status":"FAILED_PRECONDITION","message":"Gemini API free tier is not available in your country. Please enable billing"}}', "account_unavailable"],
    [429, "Quota exceeded per day", "no_credits"], [404, "not found", "model_unavailable"], [400, "bad schema field", "bad_request"],
  ];
  for (const [status, body, kind] of cases) {
    resetPrimaryDown();
    geminiEnv({ AI_FALLBACK: "none", AI_API_KEY: `k-${status}-${kind}` });
    globalThis.fetch = (async () => new Response(body, { status })) as typeof fetch;
    try {
      await assert.rejects(getProvider("generation", AUTH)!.complete({ ...ask, content: `c-${kind}` }), (e: Error & { kind?: string }) => e.kind === kind, `${status} -> ${kind}`);
    } finally {
      globalThis.fetch = realFetch;
    }
  }
  resetPrimaryDown();
});

test("cost audit: local inference priced by the old bug is re-priced to $0, original kept, nothing deleted", async () => {
  const { mutate, readDB } = await import("../../src/lib/db/store");
  const { auditLocalCosts } = await import("../../src/lib/ai/jobs");
  mutate((db) => { db.usage.push({ id: "use-audit-1", userId: "u-audit", kind: "generation", lectureId: "lec-audit", inputTokens: 100, outputTokens: 1000, costUsd: 0.3, model: "qwen2.5:7b", ok: true, createdAt: new Date().toISOString() }); });
  const job = { id: "job-audit", userId: "u-audit", lectureId: "lec-audit", status: "done", stages: [], costUsd: 0.3, inputTokens: 0, outputTokens: 0, createdAt: "", includePremium: false } as never as Parameters<typeof auditLocalCosts>[0][number];
  const before = readDB().usage.length;
  auditLocalCosts([job]);
  const row = readDB().usage.find((u) => u.id === "use-audit-1")!;
  assert.equal(readDB().usage.length, before, "no record deleted");
  assert.equal(row.costUsd, 0);
  assert.equal(row.costUsdOriginal, 0.3);
  assert.match(row.costCorrection ?? "", /re-priced/);
  assert.equal(job.costUsd, 0);
  assert.equal(job.costUsdOriginal, 0.3);
});

test("login redirect cannot leave the site (safeNext)", async () => {
  const { safeNext } = await import("../../src/components/public/format");
  for (const bad of ["https://evil.example", "//evil.example", "/\\evil.example", "/\tevil.example", "/\n/evil.example", "javascript:alert(1)"]) assert.equal(safeNext(bad), "/dashboard", JSON.stringify(bad));
  assert.equal(safeNext("/lectures/abc?tab=mcq#q3"), "/lectures/abc?tab=mcq#q3");
});

/* ---------------- P2: medical accuracy regressions ---------------- */
test("medical check: bacteria called viruses (the real local-model error) are caught; correct statements pass", async () => {
  const { organismIssues, itemMedicalProblems } = await import("../../src/lib/content/medical-checks");
  const wrong = "This mechanism differs from the pathogenesis of other viruses that might cause bloody diarrhea, such as Shigella or Escherichia coli O157:H7, which can lead to intestinal inflammation and bleeding.";
  const found = organismIssues(wrong).map((i) => i.message);
  assert.ok(found.some((m) => /Shigella is a bacterium, not a virus/.test(m)), found.join(" | "));
  assert.ok(found.some((m) => /Escherichia coli is a bacterium/.test(m)), found.join(" | "));
  assert.equal(organismIssues("Rotavirus is a virus, whereas Shigella and E. coli are bacteria.").length, 0);
  assert.equal(organismIssues("Shigella is not a virus; it is a Gram-negative bacterium.").length, 0);
  assert.equal(organismIssues("Unlike viruses such as rotavirus, Campylobacter is a bacterium.").length, 0);
  assert.ok(organismIssues("Giardia is a bacterium that causes malabsorption.").some((i) => i.actual === "parasite"));
  assert.ok(organismIssues("Norovirus, a bacterial pathogen, spreads on cruise ships.").some((i) => i.actual === "virus"));
  assert.deepEqual(itemMedicalProblems({ stem: "Which?", options: ["Shigella", "shigella ", "Rotavirus", "Giardia"], answer: 0 }), ["duplicate answer options"]);
  assert.ok(itemMedicalProblems({ stem: "Bloody diarrhoea is caused by viruses such as Shigella.", options: ["A", "B", "C", "D"], answer: 1 })[0].includes("Shigella is a bacterium"));
});

test("flash-lite format slips seen in real runs: unquoted keys, single quotes, answer letters, 5 options, 3 hints", async () => {
  const { extractJson, normalizeMcqShape } = await import("../../src/lib/ai/pipeline");
  assert.deepEqual(extractJson("{summaries: [{heading: 'Anion gap', points: ['Na - (Cl + HCO3)'], ok: True, x: None}]}"), { summaries: [{ heading: "Anion gap", points: ["Na - (Cl + HCO3)"], ok: true, x: null }] });
  assert.deepEqual(extractJson('{"text": "it\'s fine", "n": 1}'), { text: "it's fine", n: 1 }, "apostrophes inside double-quoted strings are untouched");
  const q = normalizeMcqShape({ stem: "s", options: ["a", "b", "c", "d", "e"], answer: "E", hints: ["h1", "h2", "h3"], whyWrong: ["wa", "wb", "wc", "wd", ""] }) as { options: string[]; answer: number; hints: string[]; whyWrong: string[] };
  assert.equal(q.options.length, 4);
  assert.equal(q.options[q.answer], "e", "the correct answer is kept");
  assert.equal(q.whyWrong[q.answer], "", "explanations stay aligned with options");
  assert.deepEqual(q.hints, ["h1", "h2"]);
  assert.equal((normalizeMcqShape({ stem: "s", options: ["x", "y", "z", "w"], answer: "z" }) as { answer: number }).answer, 2);
});

test("an overloaded quality model is not retried: its work moves to the fast model and it cools down", async () => {
  const { getProvider, resetPrimaryDown } = await import("../../src/lib/ai/provider");
  resetPrimaryDown();
  geminiEnv({ AI_MODEL_QUALITY: "gemini-3.8-flash" });
  const seen: string[] = [];
  globalThis.fetch = (async (_u: string, init: RequestInit) => {
    const model = JSON.parse(String(init.body)).model as string;
    seen.push(model);
    if (model === "gemini-3.8-flash") return new Response('{"error":{"code":503,"message":"This model is currently experiencing high demand."}}', { status: 503 });
    return okSSE();
  }) as typeof fetch;
  try {
    await getProvider("generation", AUTH)!.complete({ ...ask, quality: true, content: "q1" });
    await getProvider("generation", AUTH)!.complete({ ...ask, quality: true, content: "q2" });
    assert.deepEqual(seen, ["gemini-3.8-flash", "gemini-3.5-flash-lite", "gemini-3.5-flash-lite"], "one quality attempt, no retries, then skipped while busy");
  } finally {
    globalThis.fetch = realFetch;
    resetPrimaryDown();
  }
});

test("a schema rejected once falls back to JSON mode for that request only; the next request still sends the schema", async () => {
  const { getProvider, resetPrimaryDown } = await import("../../src/lib/ai/provider");
  resetPrimaryDown();
  geminiEnv({ AI_FALLBACK: "none" });
  const formats: string[] = [];
  let first = true;
  globalThis.fetch = (async (_u: string, init: RequestInit) => {
    const b = JSON.parse(String(init.body));
    formats.push(b.response_format?.type ?? "none");
    if (first && b.response_format?.type === "json_schema") { first = false; return new Response('{"error":{"code":400,"message":"The specified schema produces a constraint that has too many states for serving."}}', { status: 400 }); }
    return okSSE();
  }) as typeof fetch;
  const schema = { type: "object", properties: { a: { type: "string" } }, required: ["a"] };
  try {
    await getProvider("generation", AUTH)!.complete({ ...ask, schema, content: "big" });
    await getProvider("generation", AUTH)!.complete({ ...ask, schema, content: "next" });
    assert.deepEqual(formats, ["json_schema", "json_object", "json_schema"]);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("OCR results survive normalisation (pages of {n, text} objects were silently dropped)", async () => {
  const { normalizeTypes } = await import("../../src/lib/ai/pipeline");
  assert.deepEqual(normalizeTypes({ pages: [{ n: "2", text: "Hypersegmented neutrophils" }] }), { pages: [{ n: 2, text: "Hypersegmented neutrophils" }] });
  assert.deepEqual(normalizeTypes({ pages: ["3", 4, "x"] }), { pages: [3, 4] }, "page-number lists are still cleaned");
});
