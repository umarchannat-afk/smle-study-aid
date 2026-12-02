import test, { before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "smle-analytics-"));
process.env.SMLE_DATA_DIR = TMP;
process.env.AI_MONTHLY_BUDGET_USD = "2";
// no AI provider is reachable from these tests
Object.assign(process.env, { AI_API_KEY: "", GEMINI_API_KEY: "", AI_FALLBACK: "none", OLLAMA_BASE_URL: "http://127.0.0.1:9" });

type Store = typeof import("../../src/lib/db/store");
let mutate: Store["mutate"], readDB: Store["readDB"];
let analytics: typeof import("../../src/lib/ai/analytics");
let beta: typeof import("../../src/lib/beta");
let provider: typeof import("../../src/lib/ai/provider");
before(async () => {
  ({ mutate, readDB } = await import("../../src/lib/db/store"));
  analytics = await import("../../src/lib/ai/analytics");
  beta = await import("../../src/lib/beta");
  provider = await import("../../src/lib/ai/provider");
});

const now = new Date();
const iso = (msAgo: number) => new Date(now.getTime() - msAgo).toISOString();
const usage = (o: Record<string, unknown>) => ({ id: Math.random().toString(36), userId: "u1", kind: "generation" as const, lectureId: "L1", inputTokens: 1000, outputTokens: 500, costUsd: 0.01, model: "gpt-4.1-mini", provider: "openai", ok: true, createdAt: iso(60e3), ...o });
type J = import("../../src/lib/ai/jobs").Job;
const job = (o: Partial<J>): J => ({ id: "j1", userId: "u1", lectureId: "L1", status: "done", stages: [], costUsd: 0.02, inputTokens: 2000, outputTokens: 1000, createdAt: iso(120e3), finishedAt: iso(1000), includePremium: true, mode: "complete", used: { "openai:gpt-4.1-mini": 2 }, ...o });

test("job rows separate measured, reported and estimated figures", () => {
  const ev = [usage({ tokensReported: true, costBasis: "price-table" }), usage({ tokensReported: true, costBasis: "price-table" })];
  const r = analytics.jobRow(job({ activeMs: 95_000, estimatedCalls: 0, attempts: 2, sectionLog: { summaries: "done", mcqs: "failed", flashcards: "cached" } }), ev as never);
  assert.equal(r.tokenSource, "reported");
  assert.equal(r.costSource, "estimate (price table)");
  assert.equal(r.durationMs, 95_000);
  assert.deepEqual([r.sectionsOk, r.sectionsFailed, r.retries], [2, 1, 1]);
  assert.deepEqual(r.failedSections, ["mcqs"]);

  const legacy = analytics.jobRow(job({ id: "old" }), [usage({})] as never);
  assert.equal(legacy.tokenSource, "unknown", "jobs from before tracking are not presented as measured");
  assert.equal(legacy.costSource, "estimate (basis not recorded)");
  assert.equal(legacy.durationMs, null);

  const partly = analytics.jobRow(job({ estimatedCalls: 1, activeMs: 1 }), [usage({ costBasis: "default-price" })] as never);
  assert.equal(partly.tokenSource, "partly estimated");
  assert.equal(partly.costSource, "estimate (default price, unknown model)");
});

test("dashboard totals: daily/monthly spend, remaining budget, average per completed pack", () => {
  const db = { usage: [usage({ costUsd: 0.5 }), usage({ costUsd: 0.25, kind: "tutor" }), usage({ ok: false, costUsd: 0, error: "429 Too Many Requests" })] } as never;
  const a = analytics.aiAnalytics(db, [job({ costUsd: 0.4 }), job({ id: "j2", costUsd: 0.2 }), job({ id: "j3", status: "failed", costUsd: 0.1 })], { monthlyBudgetUsd: 2, jobBudgetUsd: 5, betaRemainingUsd: 1 }, now);
  assert.equal(a.daily.length, 30);
  assert.equal(a.daily[29].usd, 0.75);
  assert.equal(a.daily[29].tutorUsd, 0.25);
  assert.equal(a.budget.monthSpendUsd, 0.75);
  assert.equal(a.budget.remainingMonthlyUsd, 1.25);
  assert.equal(a.totals.avgCostPerCompletedPackUsd, 0.3);
  assert.equal(a.totals.rateLimitErrors, 1);
  assert.ok(a.notes.some((n) => /estimates/.test(n)));
});

test("every AI entry point is blocked by pause, the monthly budget and trial budgets", () => {
  mutate((db) => {
    db.users.push({ id: "u-paid", email: "p@x.test", name: "P", role: "student", createdAt: "" }, { id: "u-trial", email: "t@x.test", name: "T", role: "student", createdAt: "" });
    db.subscriptions.push({ userId: "u-paid", plan: "advanced", status: "active", provider: "none", updatedAt: "" }, { userId: "u-trial", plan: "none", status: "none", provider: "none", updatedAt: "" });
    db.trials = [{ userId: "u-trial", claimedAt: iso(3600e3), lectureIds: ["L9"], completed: [], emailHash: "h", ipHash: "i" }];
    db.beta = { betaBudgetUsd: 10, trialSpendCapUsd: 0.05 };
  });
  assert.equal(beta.aiSpendBlock("u-paid"), null);
  mutate((db) => db.usage.push(usage({ userId: "u-trial", lectureId: "L9", costUsd: 0.06, createdAt: iso(1000) }) as never));
  assert.match(beta.aiSpendBlock("u-trial")!, /trial reached its spending limit/, "trial tutor/translation stop at the per-trial cap");
  assert.equal(beta.aiSpendBlock("u-paid"), null, "paid users are not limited by trial caps");
  assert.equal(provider.getProvider("tutor", { userId: "u-trial" }), null, "the router refuses the call");

  mutate((db) => db.usage.push(usage({ userId: "u-paid", costUsd: 2, createdAt: iso(1000) }) as never));
  assert.match(beta.aiSpendBlock("u-paid")!, /Monthly AI budget of \$2 reached/);
  assert.equal(provider.getProvider("generation", { userId: "u-paid" }), null);
  assert.equal(provider.getProvider("tutor"), null, "no user context: still blocked by the global budget");

  mutate((db) => { db.usage = []; db.beta = { ...db.beta, generationPaused: true }; });
  assert.match(beta.aiSpendBlock()!, /paused/);
  mutate((db) => { db.beta = { ...db.beta, generationPaused: false }; });
  assert.equal(readDB().beta?.generationPaused, false);
});
