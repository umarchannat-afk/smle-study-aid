/**
 * Lecture generation jobs. Jobs start immediately (no single-job queue): every job runs its sections as
 * parallel tasks and all model calls share one pool of AI_CONCURRENCY slots in the provider layer, so a
 * slow or stuck call never serialises other lectures. Jobs survive restarts (.data/jobs.json) and resume
 * from cached sections; a cross-process lock ensures only one server process runs generation.
 */
import "server-only";
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "../paths";
import { mutate, newId, readDB } from "../db/store";
import { readJson, writeJson, userDir } from "../content/store";
import { runPipeline, type StageState } from "./pipeline";
import { getProvider } from "./provider";
import { cloudAllowed, getAIConfig } from "./config";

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
  startedAt?: string;
  finishedAt?: string;
  attempts?: number;
  error?: string;
  includePremium: boolean;
  mode?: "quick" | "complete";
  model?: string;
};

const FILE = path.join(DATA_DIR, "jobs.json");
// Shared across all route bundles in this process (Next dev compiles routes separately).
const G = globalThis as unknown as { __smleJobs?: { jobs: Job[] | null; active?: Set<string> } };
const S = (G.__smleJobs ??= { jobs: null, active: new Set() });
S.active ??= new Set();
const active = S.active;
// Jobs interrupted by a server stop restart automatically on the next start (finished sections are cached).
const load = () => {
  if (!S.jobs) {
    S.jobs = ((readJson(FILE) as Job[] | undefined) ?? []).map((j) => (j.status === "running" || j.status === "queued" ? { ...j, status: "queued" as const, stages: [], error: undefined } : j));
    if (S.jobs.some((j) => j.status === "queued")) setTimeout(() => pump(), 500).unref?.();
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
  const existing = load().find((j) => j.userId === userId && j.lectureId === lectureId && (j.status === "queued" || j.status === "running"));
  if (existing) return existing;
  const job: Job = { id: newId("job"), userId, lectureId, status: "queued", stages: [], costUsd: 0, inputTokens: 0, outputTokens: 0, createdAt: new Date().toISOString(), includePremium, mode };
  load().push(job);
  save();
  pump();
  return job;
}

export function retry(job: Job, mode?: "quick" | "complete") {
  if (job.status === "queued" || job.status === "running") return;
  delete (job as Job & { cancel?: boolean }).cancel;
  if (mode) job.mode = mode;
  job.status = "queued";
  job.error = undefined;
  job.stages = [];
  save();
  pump();
}

export function cancel(job: Job) {
  if (job.status === "queued") {
    job.status = "canceled";
    save();
  } else if (job.status === "running") (job as Job & { cancel?: boolean }).cancel = true;
}

/** Cross-process worker lock: only one server process generates (prevents duplicate workers). */
const LOCK = path.join(DATA_DIR, "worker.lock");
function holdLock(): boolean {
  try {
    const cur = JSON.parse(fs.readFileSync(LOCK, "utf8")) as { pid: number; beat: number };
    if (cur.pid !== process.pid && Date.now() - cur.beat < 120_000) {
      try {
        process.kill(cur.pid, 0);
        return false;
      } catch {
        /* stale lock from a dead process */
      }
    }
  } catch {
    /* no lock yet */
  }
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(LOCK, JSON.stringify({ pid: process.pid, beat: Date.now() }));
  return true;
}
const H = globalThis as unknown as { __smleBeat?: ReturnType<typeof setInterval> };

/** Start every queued job now, each in the background; the provider pool limits concurrent model calls. */
function pump() {
  if (!holdLock()) {
    setTimeout(() => pump(), 30_000).unref?.();
    return;
  }
  H.__smleBeat ??= setInterval(() => {
    try {
      fs.writeFileSync(LOCK, JSON.stringify({ pid: process.pid, beat: Date.now() }));
    } catch {
      /* ignore */
    }
  }, 30_000);
  H.__smleBeat.unref?.();
  for (const job of load().filter((j) => j.status === "queued" && !active.has(j.id))) void runJob(job);
}

async function runJob(job: Job) {
  active.add(job.id);
  job.status = "running";
  job.startedAt = new Date().toISOString();
  job.attempts = (job.attempts ?? 0) + 1;
  save();
  const dir = path.join(userDir(job.userId), job.lectureId);
  try {
    const cfg = getAIConfig();
    const user = readDB().users.find((u) => u.id === job.userId);
    const localOnly = !cloudAllowed(user?.profile, cfg);
    const provider = getProvider("generation", { localOnly });
    if (!provider) throw new Error(`No API key set for ${cfg.provider}. Add AI_API_KEY to .env.local and restart the app.`);
    const local = provider.model !== cfg.modelFast;
    job.model = local ? `${provider.model} (local${localOnly ? " — cloud not authorised" : " — no API key"})` : cfg.modelFast;
    const extraction = readJson(path.join(dir, "extraction.json"));
    if (!extraction) throw new Error("Extraction missing — re-upload the lecture.");
    const budget = Number(process.env.AI_MONTHLY_BUDGET_USD ?? "25");
    const jobBudget = Number(process.env.AI_JOB_BUDGET_USD ?? "5");
    const report = await runPipeline(
      provider,
      { dir, extraction: extraction as never, model: provider.model, includePremium: job.includePremium, mode: job.mode ?? "complete", qualityModel: local ? provider.model : cfg.modelQuality, maxPromptChars: cfg.maxPromptChars },
      {
        onStage: () => {},
        onUsage: (u, cost) => {
          job.costUsd += cost;
          job.inputTokens += u.inputTokens + u.cacheReadTokens;
          job.outputTokens += u.outputTokens;
          mutate((db) => db.usage.push({ id: newId("use"), userId: job.userId, kind: "generation", lectureId: job.lectureId, inputTokens: u.inputTokens, outputTokens: u.outputTokens, costUsd: cost, model: u.model, ok: true, createdAt: new Date().toISOString() }));
          save();
        },
        guard: (estimate) => {
          if ((job as Job & { cancel?: boolean }).cancel) throw new Error("Canceled by user");
          if (job.costUsd + estimate > jobBudget) throw new Error(`This job reached its $${jobBudget} per-generation cost cap and was paused.`);
          if (monthSpendUsd() + estimate > budget) throw new Error(`Monthly AI budget of $${budget} reached — generation paused to protect spending.`);
        },
      },
    );
    const prog = readJson(path.join(dir, "progress.json")) as { failures?: string[] } | undefined;
    const failures = prog?.failures ?? [];
    job.status = failures.length ? "incomplete" : job.mode === "quick" || report.complete ? "done" : "incomplete";
    job.error = failures.length ? `Retry needed for: ${failures.map((x) => x.split(":")[0]).join(", ")}. Completed sections are saved.` : undefined;
    const metaFile = path.join(dir, "meta.json");
    const meta = readJson(metaFile) as Record<string, unknown>;
    writeJson(metaFile, { ...meta, reviewStatus: "ai-generated", generator: { mode: "live", model: job.model, configVersion: "gen-v1", generatedAt: new Date().toISOString() } });
  } catch (e) {
    job.status = (e as Error).message === "Canceled by user" ? "canceled" : "failed";
    job.error = (e as Error).message;
    mutate((db) => db.usage.push({ id: newId("use"), userId: job.userId, kind: "generation", lectureId: job.lectureId, inputTokens: 0, outputTokens: 0, costUsd: 0, model: "-", ok: false, error: job.error, createdAt: new Date().toISOString() }));
  } finally {
    job.finishedAt = new Date().toISOString();
    active.delete(job.id);
    save();
  }
}
