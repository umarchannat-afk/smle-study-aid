/** Free-model ladder: every Gemini model has its own daily allowance, so the next one takes over (mocked fetch, no network, no key). */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

process.env.SMLE_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "smle-ladder-"));
process.env.SESSION_SECRET ||= "test-secret-test-secret-test-secret-1234";
const realFetch = globalThis.fetch;
const sse = (chunks: string[]) => new Response(new ReadableStream({ start(c) { for (const x of chunks) c.enqueue(new TextEncoder().encode(x)); c.close(); } }), { status: 200, headers: { "content-type": "text/event-stream" } });
const ok = (text = "{}") => sse([`data: {"choices":[{"delta":{"content":${JSON.stringify(text)}},"finish_reason":"stop"}],"usage":{"prompt_tokens":10,"completion_tokens":5}}\n\n`, "data: [DONE]\n\n"]);
const perDay = () => new Response(JSON.stringify([{ error: { code: 429, message: "You exceeded your current quota", details: [{ violations: [{ quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier", quotaValue: "500" }] }] } }]), { status: 429 });
const AUTH = { allowed: ["gemini"] };
const ask = { system: "s", content: "c", maxTokens: 50, purpose: "generation" as const };
type Body = { model: string; response_format?: unknown; reasoning_effort?: string; max_tokens: number };

/** Runs `fn` with a fresh router whose answers come from `reply`; returns the models that were called. */
async function withGemini(reply: (b: Body) => Response, fn: (p: typeof import("../../src/lib/ai/provider"), bodies: Body[]) => Promise<void>, env: Record<string, string> = {}) {
  for (const k of ["AI_MODEL_FAST", "AI_MODEL_QUALITY", "AI_FALLBACK", "AI_EXTRA_FREE_MODELS", "AI_IDLE_TIMEOUT_MS", "AI_CALL_TIMEOUT_MS", "GROQ_API_KEY", "OPENROUTER_API_KEY"]) delete process.env[k];
  Object.assign(process.env, { AI_PROVIDER: "gemini", AI_API_KEY: "ladder-key", AI_MAX_RPM: "0", AI_REQUIRE_FREE: "true" }, env);
  const provider = await import("../../src/lib/ai/provider");
  const { resetQuotaForTests } = await import("../../src/lib/ai/quota");
  resetQuotaForTests();
  const bodies: Body[] = [];
  globalThis.fetch = (async (_u: string, init: RequestInit) => { const b = JSON.parse(String(init.body)) as Body; bodies.push(b); return reply(b); }) as typeof fetch;
  try {
    await fn(provider, bodies);
  } finally {
    globalThis.fetch = realFetch;
    resetQuotaForTests();
  }
}

test("used-up fast model: the next free model answers with the same key, and the used-up one is not asked again", async () => {
  await withGemini((b) => (b.model === "gemini-3.5-flash-lite" ? perDay() : ok()), async (p, bodies) => {
    const g = p.getProvider("generation", AUTH)!;
    const r = await g.complete(ask);
    assert.equal(r.usage.provider, "gemini");
    await g.complete({ ...ask, content: "second" });
    assert.deepEqual(bodies.map((b) => b.model), ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-3.1-flash-lite"]);
    const s = p.aiStatus();
    assert.equal(s.providers.find((x) => x.id === "gemini")!.down, null, "Gemini is not shown as down while another free model answers");
    assert.deepEqual(s.limited.map((l) => l.model), ["gemini-3.5-flash-lite"]);
  });
});

test("both Flash-Lite models used up: Gemma answers small requests as plain JSON; a long prompt goes to a larger model", async () => {
  await withGemini((b) => (b.model.includes("flash-lite") ? perDay() : ok('<thought>let me think {"a":0}</thought>\n{"a":1}')), async (p, bodies) => {
    const g = p.getProvider("generation", AUTH)!;
    const schema = { type: "object", properties: { a: { type: "integer" } } };
    const r = await g.complete({ ...ask, schema });
    assert.equal(r.text, '{"a":1}', "the model's own thinking is removed");
    const gemma = bodies.at(-1)!;
    assert.match(gemma.model, /^gemma-4-/);
    assert.equal(gemma.response_format, undefined, "Gemma gets the shape from the prompt, not as a schema");
    await g.complete({ ...ask, schema, content: "x".repeat(80_000) });
    assert.doesNotMatch(bodies.at(-1)!.model, /gemma/, "80,000 characters do not fit Gemma's 16K tokens a minute");
  });
});

test("quality requests use the 20-a-day models first; one that keeps failing goes last", async () => {
  await withGemini((b) => (b.model === "gemini-3.8-flash" ? new Response('{"error":{"code":503,"message":"high demand"}}', { status: 503 }) : ok()), async (p, bodies) => {
    const g = p.getProvider("generation", AUTH)!;
    await g.complete({ ...ask, quality: true });
    assert.deepEqual(bodies.map((b) => b.model), ["gemini-3.8-flash", "gemini-helium"], "one try, then the next quality model");
    assert.equal(bodies[1].reasoning_effort, "low", "models that cannot think minimally are asked for low");
    assert.ok(bodies[1].max_tokens > 1000, "room for that thinking");
    p.resetPrimaryDown(); // cooldown over
    bodies.length = 0;
    await g.complete({ ...ask, quality: true, content: "later" });
    assert.deepEqual(bodies.map((b) => b.model), ["gemini-helium"], "the model that failed last time is no longer first");
    bodies.length = 0;
    await g.complete({ ...ask, content: "everyday" });
    assert.deepEqual(bodies.map((b) => b.model), ["gemini-3.5-flash-lite"], "everyday work never spends the small allowances");
  }, { AI_MODEL_QUALITY: "gemini-3.8-flash" });
});

test("everything used up: the error says when work can continue (midnight Pacific)", async () => {
  await withGemini(() => perDay(), async (p, bodies) => {
    const { nextReset } = await import("../../src/lib/ai/quota");
    await assert.rejects(p.getProvider("generation", AUTH)!.complete(ask), (e: Error & { kind?: string; resumeAt?: number }) => {
      assert.equal(e.kind, "no_credits");
      assert.ok(Math.abs((e.resumeAt ?? 0) - nextReset("gemini")) < 120_000, "resumes at Google's own reset");
      return true;
    });
    const n = bodies.length;
    assert.equal(new Set(bodies.map((b) => b.model)).size, n, "each free model is asked once");
    await assert.rejects(p.getProvider("generation", AUTH)!.complete({ ...ask, content: "again" }));
    assert.equal(bodies.length, n, "no more requests until the reset");
    assert.equal(p.aiStatus().providers.find((x) => x.id === "gemini")!.down?.kind, "no_credits");
  });
});

test("a model that is not free for this key (limit: 0) or unknown (404) is skipped, not waited for", async () => {
  await withGemini((b) => (b.model === "gemini-3.5-flash-lite" ? new Response('{"error":{"code":429,"message":"Quota exceeded for metric: generate_content_free_tier_requests, limit: 0, model: x. Please retry in 40s."}}', { status: 429 }) : b.model === "gemini-3.1-flash-lite" ? new Response("not found", { status: 404 }) : ok()), async (p, bodies) => {
    const t = Date.now();
    await p.getProvider("generation", AUTH)!.complete(ask);
    assert.ok(Date.now() - t < 3000);
    assert.equal(bodies.length, 3);
    assert.match(bodies[2].model, /^gemma-4-/);
  });
});

test("a full minute on one model is filled by the next one instead of waiting", async () => {
  await withGemini(() => ok(), async (p, bodies) => {
    const g = p.getProvider("generation", AUTH)!;
    const t = Date.now();
    await Promise.all(Array.from({ length: 20 }, (_, i) => g.complete({ ...ask, content: `n${i}` })));
    assert.ok(Date.now() - t < 10_000, "no waiting for the next minute");
    const count = (m: string) => bodies.filter((b) => b.model === m).length;
    assert.ok(count("gemini-3.5-flash-lite") <= 13, "2 of 15 requests a minute stay free for the tutor");
    assert.equal(count("gemini-3.5-flash-lite") + count("gemini-3.1-flash-lite"), 20);
  }, { AI_MAX_RPM: "15" });
});

test("AI_EXTRA_FREE_MODELS=false keeps the app on the two chosen models", async () => {
  await withGemini(() => perDay(), async (p, bodies) => {
    await assert.rejects(p.getProvider("generation", AUTH)!.complete(ask));
    assert.deepEqual(bodies.map((b) => b.model), ["gemini-3.5-flash-lite"]);
  }, { AI_EXTRA_FREE_MODELS: "false" });
});

test("a different API key starts with its own allowance", async () => {
  await withGemini(() => perDay(), async (p, bodies) => {
    await assert.rejects(p.getProvider("generation", AUTH)!.complete(ask));
    const { recordSuccess, exhausted } = await import("../../src/lib/ai/quota");
    for (let i = 0; i < 500; i++) recordSuccess("gemini", "gemini-3.5-flash-lite", { inputTokens: 1, outputTokens: 1 });
    assert.ok(exhausted("gemini", "gemini-3.5-flash-lite"));
    bodies.length = 0;
    process.env.AI_API_KEY = "another-key";
    globalThis.fetch = (async (_u: string, init: RequestInit) => { bodies.push(JSON.parse(String(init.body))); return ok(); }) as typeof fetch;
    await p.getProvider("generation", AUTH)!.complete(ask);
    assert.deepEqual(bodies.map((b) => b.model), ["gemini-3.5-flash-lite"], "counts of the old key are not used against the new one");
  });
});

test("Try now asks Google again even when this app counted the day as used up; a new refusal is believed", async () => {
  let open = false;
  await withGemini(() => (open ? ok() : perDay()), async (p, bodies) => {
    const q = await import("../../src/lib/ai/quota");
    const g = p.getProvider("generation", AUTH)!;
    for (let i = 0; i < 500; i++) q.recordSuccess("gemini", "gemini-3.5-flash-lite", { inputTokens: 1, outputTokens: 1 });
    await assert.rejects(g.complete(ask));
    assert.ok(!bodies.some((b) => b.model === "gemini-3.5-flash-lite"), "normally the count is believed and no request is wasted");
    q.tryAgainNow();
    bodies.length = 0;
    await assert.rejects(g.complete({ ...ask, content: "still closed" }));
    assert.equal(bodies.filter((b) => b.model === "gemini-3.5-flash-lite").length, 1);
    await assert.rejects(g.complete({ ...ask, content: "closed again" }));
    assert.equal(bodies.filter((b) => b.model === "gemini-3.5-flash-lite").length, 1, "one check, not one per request");
    open = true;
    q.tryAgainNow();
    bodies.length = 0;
    await g.complete({ ...ask, content: "a" });
    await g.complete({ ...ask, content: "b" });
    assert.deepEqual(bodies.map((b) => b.model), ["gemini-3.5-flash-lite", "gemini-3.5-flash-lite"]);
  });
});
