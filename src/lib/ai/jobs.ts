/**
 * Controlled background job queue for lecture generation. One job runs at a time per server
 * (cost + rate-limit safety); jobs survive restarts as records in .data/jobs.json and can be
 * retried — completed stages are reused from cache, so retries only pay for what failed.
 */
import "server-only";
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "../paths";
import { mutate, newId, readDB } from "../db/store";
import { readJson, writeJson, userDir } from "../content/store";
import { runPipeline, YIELD, type StageState } from "./pipeline";
import { getProvider } from "./provider";

export type Job = {
  id: string;
  userId: string;
  lectureId: string;
  status: "queued" | "running" | "done" | "incomplete" | "failed" | "canceled";
  stages: StageState[];
  costUsd: number;
  inputTokens: number;
  outputTokens: number;
  createdAt: string;
  finishedAt?: string;
  error?: string;
  includePremium: boolean;
  mode?: "quick" | "complete";
};

const FILE = path.join(DATA_DIR, "jobs.json");
// Shared across all route bundles in this process (Next dev compiles routes separately).
const G = globalThis as unknown as { __smleJobs?: { jobs: Job[] | null; running: boolean; queue: string[] } };
const S = (G.__smleJobs ??= { jobs: null, running: false, queue: [] });
// Jobs interrupted by a server stop are re-queued automatically on the next start (completed stages are cached).
const load = () => {
  if (!S.jobs) {
    S.jobs = ((readJson(FILE) as Job[] | undefined) ?? []).map((j) => (j.status === "running" || j.status === "queued" ? { ...j, status: "queued" as const, stages: [], error: undefined } : j));
    for (const j of S.jobs) if (j.status === "queued" && !S.queue.includes(j.id)) S.queue.push(j.id);
    if (S.queue.length) setTimeout(() => void pump(), 2000);
  }
  return S.jobs;
};
/** Called at server start (instrumentation.ts) so interrupted generation continues without anyone opening the app. */
export function resumeInterrupted() {
  load();
}
const save = () => writeJson(FILE, load());

export const listJobs = (userId: string) => load().filter((j) => j.userId === userId).slice(-30).reverse();
export const getJob = (id: string, userId: string) => load().find((j) => j.id === id && j.userId === userId) ?? null;

export function monthSpendUsd() {
  const m = new Date().toISOString().slice(0, 7);
  return readDB().usage.filter((u) => u.createdAt.startsWith(m)).reduce((a, u) => a + u.costUsd, 0);
}
export function generationsThisMonth(userId: string) {
  const m = new Date().toISOString().slice(0, 7);
  return load().filter((j) => j.userId === userId && j.createdAt.startsWith(m) && j.status !== "failed" && j.status !== "canceled").length;
}


export function enqueue(userId: string, lectureId: string, includePremium: boolean, mode: "quick" | "complete" = "complete"): Job {
  // duplicate-generation prevention: an active job for the same lecture is reused
  const active = load().find((j) => j.userId === userId && j.lectureId === lectureId && (j.status === "queued" || j.status === "running"));
  if (active) return active;
  const job: Job = { id: newId("job"), userId, lectureId, status: "queued", stages: [], costUsd: 0, inputTokens: 0, outputTokens: 0, createdAt: new Date().toISOString(), includePremium, mode };
  load().push(job);
  save();
  S.queue.push(job.id);
  void pump();
  return job;
}

export function retry(job: Job, mode?: "quick" | "complete") {
  if (job.status === "queued" || job.status === "running") return;
  if (mode) job.mode = mode;
  delete (job as Job & { cancel?: boolean }).cancel;
  job.status = "queued";
  job.error = undefined;
  job.stages = [];
  save();
  S.queue.push(job.id);
  void pump();
}

export function cancel(job: Job) {
  if (job.status === "queued") {
    job.status = "canceled";
    save();
  } else if (job.status === "running") (job as Job & { cancel?: boolean }).cancel = true;
}

/** Cross-process worker lock: only one server process generates at a time (prevents duplicate workers). */
const LOCK = path.join(DATA_DIR, "worker.lock");
function holdLock(): boolean {
  try {
    const cur = JSON.parse(fs.readFileSync(LOCK, "utf8")) as { pid: number; beat: number };
    if (cur.pid !== process.pid && Date.now() - cur.beat < 120_000) {
      try { process.kill(cur.pid, 0); return false; } catch { /* stale lock from a dead process */ }
    }
  } catch { /* no lock yet */ }
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(LOCK, JSON.stringify({ pid: process.pid, beat: Date.now() }));
  return true;
}

async function pump() {
  if (S.running) return;
  if (!holdLock()) { setTimeout(() => void pump(), 60_000); return; }
  const beat = setInterval(() => { try { fs.writeFileSync(LOCK, JSON.stringify({ pid: process.pid, beat: Date.now() })); } catch { /* ignore */ } }, 30_000);
  try { await pumpOnce(); } finally { clearInterval(beat); }
}

/** Next job: shortest lecture first (ties: oldest), so short uploads are not stuck behind long ones. */
function pickNext(): string | undefined {
  const size = (id: string) => {
    const j = load().find((x) => x.id === id);
    if (!j) return 1e9;
    const m = readJson(path.join(userDir(j.userId), j.lectureId, "meta.json")) as { pageCount?: number } | undefined;
    return (m?.pageCount ?? 999) * (j.mode === "quick" ? 0.5 : 1);
  };
  let best = -1;
  S.queue.forEach((id, i) => { if (best < 0 || size(id) < size(S.queue[best])) best = i; });
  return best < 0 ? undefined : S.queue.splice(best, 1)[0];
}

async function pumpOnce() {
  const id = pickNext();
  if (!id) return;
  const job = load().find((j) => j.id === id);
  if (!job || job.status !== "queued") return pump();
  S.running = true;
  job.status = "running";
  save();
  try {
    const provider = getProvider("generation");
    if (!provider) throw new Error("Live AI generation is not configured on this server (demo mode). Ask the administrator to set an AI API key.");
    const dir = path.join(userDir(job.userId), job.lectureId);
    const extraction = readJson(path.join(dir, "extraction.json"));
    if (!extraction) throw new Error("Extraction missing — re-upload the lecture.");
    const budget = Number(process.env.AI_MONTHLY_BUDGET_USD ?? "25");
    const jobBudget = Number(process.env.AI_JOB_BUDGET_USD ?? "5");
    const report = await runPipeline(
      provider,
      { dir, extraction: extraction as never, model: provider.model, includePremium: job.includePremium, mode: job.mode ?? "complete" },
      {
        onStage: (s) => {
          const i = job.stages.findIndex((x) => x.name === s.name);
          if (i >= 0) job.stages[i] = { ...job.stages[i], ...s };
          else job.stages.push(s);
          save();
        },
        onUsage: (u, cost, stage) => {
          job.costUsd += cost;
          job.inputTokens += u.inputTokens + u.cacheReadTokens;
          job.outputTokens += u.outputTokens;
          mutate((db) => db.usage.push({ id: newId("use"), userId: job.userId, kind: "generation", lectureId: job.lectureId, inputTokens: u.inputTokens, outputTokens: u.outputTokens, costUsd: cost, model: u.model, ok: true, createdAt: new Date().toISOString() }));
          save();
          void stage;
        },
        shouldYield: () => S.queue.some((qid) => qid !== job.id && load().some((x) => x.id === qid && x.status === "queued")),
        guard: (estimate) => {
          if ((job as Job & { cancel?: boolean }).cancel) throw new Error("Canceled by user");
          if (job.costUsd + estimate > jobBudget) throw new Error(`This job reached its $${jobBudget} per-generation cost cap and was paused.`);
          if (monthSpendUsd() + estimate > budget) throw new Error(`Monthly AI budget of $${budget} reached — generation paused to protect spending.`);
        },
      },
    );
    const prog = readJson(path.join(dir, "progress.json")) as { failures?: string[] } | undefined;
    const sectionFailures = prog?.failures ?? [];
    // Quick Study finishes "done" when its sections passed; Complete needs every completion check.
    job.status = sectionFailures.length ? "incomplete" : (job.mode === "quick" || report.complete) ? "done" : "incomplete";
    if (sectionFailures.length) job.error = `Retry needed for: ${sectionFailures.map((x) => x.split(":")[0]).join(", ")}. Completed sections are saved.`;
    const metaFile = path.join(dir, "meta.json");
    const meta = readJson(metaFile) as Record<string, unknown>;
    writeJson(metaFile, { ...meta, reviewStatus: "ai-generated", generator: { mode: "live", model: provider.model, configVersion: "gen-v1", generatedAt: new Date().toISOString() } });
  } catch (e) {
    if ((e as Error).message === YIELD) {
      // fair scheduling: back of the queue; finished sections stay cached
      job.status = "queued";
      S.queue.push(job.id);
      return;
    }
    job.status = (e as Error).message === "Canceled by user" ? "canceled" : "failed";
    job.error = (e as Error).message;
    mutate((db) => db.usage.push({ id: newId("use"), userId: job.userId, kind: "generation", lectureId: job.lectureId, inputTokens: 0, outputTokens: 0, costUsd: 0, model: "-", ok: false, error: job.error, createdAt: new Date().toISOString() }));
  } finally {
    if (job.status !== "queued") job.finishedAt = new Date().toISOString();
    save();
    S.running = false;
    void pump();
  }
}
