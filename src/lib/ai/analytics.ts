/**
 * Operational AI analytics for the owner dashboard. Pure functions over the DB and job list (no I/O, no AI calls).
 *
 * Honesty rules for every figure:
 * - Durations, call counts, sections and retries are MEASURED by this server.
 * - Token counts are "reported" when the provider returned a usage block, otherwise "estimated" (text length / 4),
 *   or "unknown" for jobs recorded before this tracking existed.
 * - Every USD figure is an ESTIMATE: tokens x the price table in provider.ts. Provider billing is never read.
 */
import type { DB, UsageEvent } from "../db/store";
import type { Job } from "./jobs";

export type TokenSource = "reported" | "partly estimated" | "estimated" | "none" | "unknown";
export type CostSource = "free tier ($0)" | "estimate (price table)" | "estimate (default price, unknown model)" | "estimate (basis not recorded)" | "no AI calls";

export type JobRow = {
  id: string; lectureId: string; userId: string; status: Job["status"]; mode: string; trial: boolean;
  models: string; calls: number; inputTokens: number; outputTokens: number; tokenSource: TokenSource;
  costUsd: number; costSource: CostSource; durationMs: number | null;
  sectionsOk: number; sectionsFailed: number; failedSections: string[]; runs: number; retries: number;
  createdAt: string; finishedAt: string | null;
};

const r4 = (n: number) => Math.round(n * 10000) / 10000;
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const mean = (xs: number[]) => (xs.length ? sum(xs) / xs.length : null);

function eventsFor(job: Job, usage: UsageEvent[]) {
  const end = job.finishedAt ? Date.parse(job.finishedAt) + 2000 : Infinity;
  return usage.filter((u) => u.ok && u.userId === job.userId && u.lectureId === job.lectureId && u.createdAt >= job.createdAt && Date.parse(u.createdAt) <= end);
}

export function jobRow(job: Job, usage: UsageEvent[]): JobRow {
  const calls = sum(Object.values(job.used ?? {}));
  const tracked = job.sectionLog !== undefined || job.activeMs !== undefined || job.estimatedCalls !== undefined;
  const est = job.estimatedCalls ?? 0;
  const tokenSource: TokenSource = !tracked ? "unknown" : calls === 0 ? "none" : est === 0 ? "reported" : est >= calls ? "estimated" : "partly estimated";
  const bases = new Set(eventsFor(job, usage).map((u) => u.costBasis ?? "unrecorded"));
  const costSource: CostSource = calls === 0 && bases.size === 0 ? "no AI calls"
    : bases.has("default-price") ? "estimate (default price, unknown model)"
    : bases.has("unrecorded") || bases.size === 0 ? "estimate (basis not recorded)"
    : bases.has("price-table") ? "estimate (price table)" : "free tier ($0)";
  const log = Object.entries(job.sectionLog ?? {});
  const runs = job.attempts ?? 1;
  return {
    id: job.id, lectureId: job.lectureId, userId: job.userId, status: job.status, mode: job.mode ?? "complete", trial: !!job.trial,
    models: job.model ?? "", calls, inputTokens: job.inputTokens, outputTokens: job.outputTokens, tokenSource,
    costUsd: r4(job.costUsd), costSource, durationMs: job.activeMs ?? null,
    sectionsOk: log.filter(([, s]) => s === "done" || s === "cached").length,
    sectionsFailed: log.filter(([, s]) => s === "failed").length,
    failedSections: log.filter(([, s]) => s === "failed").map(([n]) => n),
    runs, retries: Math.max(0, runs - 1), createdAt: job.createdAt, finishedAt: job.finishedAt ?? null,
  };
}

const RATE = /\b429\b|rate.?limit|quota|too many requests|exhausted/i;

export function aiAnalytics(db: Pick<DB, "usage">, jobs: Job[], opts: { monthlyBudgetUsd: number; jobBudgetUsd: number; betaRemainingUsd: number }, now = new Date()) {
  const rows = jobs.map((j) => jobRow(j, db.usage));
  const day = (d: Date) => d.toISOString().slice(0, 10);
  const daily: { day: string; usd: number; generationUsd: number; tutorUsd: number; calls: number }[] = [];
  for (let i = 29; i >= 0; i--) {
    const d = day(new Date(now.getTime() - i * 864e5));
    const ev = db.usage.filter((u) => u.ok && u.createdAt.startsWith(d));
    daily.push({ day: d, usd: r4(sum(ev.map((u) => u.costUsd))), generationUsd: r4(sum(ev.filter((u) => u.kind === "generation").map((u) => u.costUsd))), tutorUsd: r4(sum(ev.filter((u) => u.kind === "tutor").map((u) => u.costUsd))), calls: ev.length });
  }
  const monthly: { month: string; usd: number; calls: number }[] = [];
  for (let i = 5; i >= 0; i--) {
    const m = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1)).toISOString().slice(0, 7);
    const ev = db.usage.filter((u) => u.ok && u.createdAt.startsWith(m));
    monthly.push({ month: m, usd: r4(sum(ev.map((u) => u.costUsd))), calls: ev.length });
  }
  const byModel = new Map<string, { key: string; calls: number; failed: number; inputTokens: number; outputTokens: number; costUsd: number; reported: number; known: number }>();
  for (const u of db.usage) {
    const key = u.ok ? `${u.provider ?? "unknown"} · ${u.model}` : `${u.provider ?? "unknown"} · (failed calls)`;
    const m = byModel.get(key) ?? { key, calls: 0, failed: 0, inputTokens: 0, outputTokens: 0, costUsd: 0, reported: 0, known: 0 };
    if (u.ok) { m.calls++; m.inputTokens += u.inputTokens; m.outputTokens += u.outputTokens; m.costUsd += u.costUsd; } else m.failed++;
    if (u.tokensReported !== undefined) { m.known++; if (u.tokensReported) m.reported++; }
    byModel.set(key, m);
  }
  const monthSpend = monthly[monthly.length - 1].usd;
  const finished = rows.filter((r) => r.status !== "queued" && r.status !== "running" && r.status !== "canceled");
  const packs = rows.filter((r) => r.status === "done" && r.mode === "complete");
  const failedEvents = db.usage.filter((u) => !u.ok);
  return {
    notes: [
      "All costs are estimates: token counts × the model price table (src/lib/ai/provider.ts). Provider billing is not read; compare with the provider's usage page.",
      "Free-tier models are counted as $0. Unknown paid models are priced at a conservative default ($5 / $25 per million tokens).",
      "Token counts are reported by the provider where it returns usage, otherwise estimated from text length. Jobs recorded before this tracking show “unknown”.",
      "Durations, sections, calls and retries are measured by this server.",
    ],
    budget: { monthlyUsd: opts.monthlyBudgetUsd, jobUsd: opts.jobBudgetUsd, monthSpendUsd: monthSpend, remainingMonthlyUsd: r4(Math.max(0, opts.monthlyBudgetUsd - monthSpend)), betaRemainingUsd: opts.betaRemainingUsd },
    totals: {
      jobs: rows.length, finished: finished.length, completedPacks: packs.length,
      failedJobs: rows.filter((r) => r.status === "failed").length, incompleteJobs: rows.filter((r) => r.status === "incomplete").length,
      avgCostPerCompletedPackUsd: packs.length ? r4(mean(packs.map((r) => r.costUsd))!) : null,
      avgCostPerFinishedJobUsd: finished.length ? r4(mean(finished.map((r) => r.costUsd))!) : null,
      avgDurationMs: mean(packs.map((r) => r.durationMs).filter((x): x is number => x != null)),
      sectionsOk: sum(rows.map((r) => r.sectionsOk)), sectionsFailed: sum(rows.map((r) => r.sectionsFailed)),
      retries: sum(rows.map((r) => r.retries)),
      providerFailures: failedEvents.length, rateLimitErrors: failedEvents.filter((u) => RATE.test(u.error ?? "")).length,
      allTimeUsd: r4(sum(db.usage.map((u) => u.costUsd))),
    },
    daily, monthly,
    models: [...byModel.values()].map((m) => ({ ...m, costUsd: r4(m.costUsd), tokenReporting: m.known ? `${Math.round((m.reported / m.known) * 100)}% reported` : "not recorded" })).sort((a, b) => b.costUsd - a.costUsd || b.calls - a.calls),
    jobs: rows.slice(-60).reverse(),
  };
}
export type AiAnalytics = ReturnType<typeof aiAnalytics>;
