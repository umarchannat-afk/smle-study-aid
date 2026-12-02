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
import { costBasis, getProvider } from "./provider";
import { allowedProviders, getAIConfig, isFreeModel, type ProviderName } from "./config";
import { aiSpendBlock, generationPaused, markTrialLecture, monthSpendUsd as betaMonthSpend, trialGuard } from "../beta";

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
  mode?: "express" | "quick" | "complete" | "custom";
  /** Custom mode: the sections to generate */
  sections?: string[];
  model?: string;
  /** calls per provider:model that actually answered */
  used?: Record<string, number>;
  costUsdOriginal?: number;
  /** generated under the free trial (does not count toward a paid plan's monthly allowance) */
  trial?: boolean;
  /** measured wall-clock time spent running, summed over all runs (retries/resumes) */
  activeMs?: number;
  /** model calls whose token counts were estimated because the provider did not report them */
  estimatedCalls?: number;
  /** last known state of every section (kept after the job finishes, for analytics) */
  sectionLog?: Record<string, "done" | "cached" | "skipped" | "failed">;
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
    auditLocalCosts(S.jobs);
    if (S.jobs.some((j) => j.status === "queued")) setTimeout(() => pump(), 500).unref?.();
  }
  return S.jobs;
};
/** Called at server start (instrumentation.ts) so interrupted generation continues without anyone opening the app. */
export function resumeInterrupted() {
  load();
}
const save = () => writeJson(FILE, load());

/** "gemini:gemini-3.5-flash-lite" counts → readable summary of what actually generated the guide. */
function summarizeModels(used: Record<string, number> = {}) {
  const parts = Object.entries(used).sort((a, b) => b[1] - a[1]).map(([k, n]) => {
    const [prov, ...m] = k.split(":");
    return `${prov === "ollama" ? "local" : prov} · ${m.join(":")}${Object.keys(used).length > 1 ? ` (${n})` : ""}`;
  });
  return parts.join(" + ") || "—";
}

const LOCAL_MODEL = /^(qwen|llama|mistral|gemma|phi|deepseek)[\w.\-]*:[\w.\-]+$/i;
/**
 * One-time, transparent cost audit: usage records of local (Ollama) or free-tier models that were priced as paid
 * by an earlier bug are re-priced to $0. The original value is kept in costUsdOriginal with a note; nothing is deleted.
 * Job totals are recomputed from their own records the same way.
 */
export function auditLocalCosts(jobs: Job[]) {
  const note = "re-priced to $0 on 2026-11-26: local Ollama / free-tier inference has no external cost (earlier pricing bug)";
  const isFree = (u: { model: string; provider?: string }) => u.provider === "ollama" || LOCAL_MODEL.test(u.model) || isFreeModel((u.provider ?? "gemini") as ProviderName, u.model) || isFreeModel("gemini", u.model);
  let changed = false;
  mutate((db) => {
    for (const u of db.usage) {
      if (u.costUsd > 0 && u.costUsdOriginal === undefined && isFree(u)) {
        u.costUsdOriginal = u.costUsd;
        u.costUsd = 0;
        u.costCorrection = note;
        changed = true;
      }
    }
  });
  if (!changed && !jobs.some((j) => j.costUsd > 0 && j.costUsdOriginal === undefined)) return;
  const usage = readDB().usage;
  for (const j of jobs) {
    if (!(j.costUsd > 0) || j.costUsdOriginal !== undefined) continue;
    const mine = usage.filter((u) => u.userId === j.userId && u.lectureId === j.lectureId && u.kind === "generation");
    const real = mine.reduce((a, u) => a + u.costUsd, 0);
    if (real < j.costUsd) {
      j.costUsdOriginal = j.costUsd;
      j.costUsd = real;
    }
  }
  try {
    writeJson(FILE, jobs);
  } catch {
    /* retried next start */
  }
}

/** Checkpoint file prefixes per study section (stages/<name>-<sub>-<hash>.json). */
const SECTION_STAGES: Record<string, string[]> = {
  overview: ["summaries-overview-"], keywords: ["visuals-keywords-"], "rapid-revision": ["summaries-quick-"], slides: ["pages-", "vision-"],
  mcqs: ["mcqs-"], "detailed-summaries": ["summaries-visual-", "links-concepts-interlinks-"], diagrams: ["visuals-diagrams-loops-"],
  flashcards: ["flashcards-"], clinical: ["clinical-"], activities: ["activities-"], "final-revision": ["summaries-final-"],
};
/**
 * "Regenerate": move the chosen sections' checkpoints to stages/_replaced-<time>/ (kept, not deleted) so the next run
 * generates them again. The current study content stays visible until the new version has validated.
 */
export function retireCheckpoints(userId: string, lectureId: string, sections: string[]) {
  const stages = path.join(userDir(userId), lectureId, "stages");
  const prefixes = sections.flatMap((s) => SECTION_STAGES[s] ?? []);
  if (!prefixes.length || !fs.existsSync(stages)) return 0;
  const dest = path.join(stages, `_replaced-${new Date().toISOString().replace(/[:.]/g, "-")}`);
  let moved = 0;
  for (const f of fs.readdirSync(stages)) {
    if (!f.endsWith(".json") || !prefixes.some((p) => f.startsWith(p))) continue;
    fs.mkdirSync(dest, { recursive: true });
    fs.renameSync(path.join(stages, f), path.join(dest, f));
    moved++;
  }
  return moved;
}

/** All jobs (administrator dashboard). */
export const listAllJobs = () => load();
export const listJobs = (userId: string) => load().filter((j) => j.userId === userId).slice(-30).reverse();
export const getJob = (id: string, userId: string) => load().find((j) => j.id === id && j.userId === userId) ?? null;

export function monthSpendUsd() {
  return betaMonthSpend();
}
export function generationsThisMonth(userId: string) {
  const m = new Date().toISOString().slice(0, 7);
  return load().filter((j) => j.userId === userId && j.createdAt.startsWith(m) && !j.trial && j.status !== "failed" && j.status !== "canceled").length;
}

export function enqueue(userId: string, lectureId: string, includePremium: boolean, mode: NonNullable<Job["mode"]> = "complete", sections?: string[], trial = false): Job {
  // duplicate-generation prevention: an active job for the same lecture is reused
  const existing = load().find((j) => j.userId === userId && j.lectureId === lectureId && (j.status === "queued" || j.status === "running"));
  if (existing) return existing;
  const job: Job = { id: newId("job"), userId, lectureId, status: "queued", stages: [], costUsd: 0, inputTokens: 0, outputTokens: 0, createdAt: new Date().toISOString(), includePremium, mode, sections: mode === "custom" ? sections : undefined, ...(trial ? { trial: true } : {}) };
  load().push(job);
  save();
  pump();
  return job;
}

export function retry(job: Job, mode?: NonNullable<Job["mode"]>, sections?: string[]) {
  if (job.status === "queued" || job.status === "running") return;
  delete (job as Job & { cancel?: boolean }).cancel;
  if (mode) job.mode = mode;
  job.sections = job.mode === "custom" ? sections ?? job.sections : undefined;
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
/** On shutdown: stop the heartbeat and free the worker lock so the next deployment starts generating immediately. */
export function releaseWorker() {
  try {
    if (H.__smleBeat) clearInterval(H.__smleBeat);
    const cur = JSON.parse(fs.readFileSync(LOCK, "utf8")) as { pid: number };
    if (cur.pid === process.pid) fs.unlinkSync(LOCK);
  } catch { /* nothing to release */ }
}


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
    // consent is re-read before every model call: withdrawing it stops cloud use for this job at once
    const allowed = () => allowedProviders(readDB().users.find((u) => u.id === job.userId)?.profile);
    if (generationPaused()) throw new Error("AI generation was paused by the administrator. Completed sections are saved; retry later.");
    const block = aiSpendBlock(job.userId);
    if (block) throw new Error(`${block} Completed sections are saved; retry later.`);
    const provider = getProvider("generation", { allowed, userId: job.userId });
    if (!provider) throw new Error("No AI provider available.");
    const local = provider.name === "ollama";
    job.model = local ? `${provider.model} (local${allowed().length ? "" : " — cloud not authorised"})` : `${provider.name} · ${provider.model}`;
    job.used ??= {}; // cumulative across retries, like costUsd and token totals
    const extraction = readJson(path.join(dir, "extraction.json"));
    if (!extraction) throw new Error("Extraction missing — re-upload the lecture.");
    const budget = Number(process.env.AI_MONTHLY_BUDGET_USD ?? "25");
    const jobBudget = Number(process.env.AI_JOB_BUDGET_USD ?? "5");
    const report = await runPipeline(
      provider,
      { dir, extraction: extraction as never, model: provider.model, includePremium: job.includePremium, mode: job.mode ?? "complete", sections: job.sections, qualityModel: local ? provider.model : cfg.modelQuality, maxPromptChars: cfg.maxPromptChars },
      {
        onStage: (st) => {
          if (st.status !== "pending" && st.status !== "running") job.sectionLog = { ...job.sectionLog, [st.name]: st.status };
        },
        onUsage: (u, cost) => {
          const tag = `${u.provider ?? "?"}:${u.model}`;
          job.used = { ...job.used, [tag]: (job.used?.[tag] ?? 0) + 1 };
          job.model = summarizeModels(job.used);
          job.costUsd += cost;
          job.inputTokens += u.inputTokens + u.cacheReadTokens;
          job.outputTokens += u.outputTokens;
          if (!u.reported) job.estimatedCalls = (job.estimatedCalls ?? 0) + 1;
          mutate((db) => db.usage.push({ id: newId("use"), userId: job.userId, kind: "generation", lectureId: job.lectureId, inputTokens: u.inputTokens, outputTokens: u.outputTokens, costUsd: cost, model: u.model, provider: u.provider, ok: true, tokensReported: !!u.reported, costBasis: costBasis(u), createdAt: new Date().toISOString() }));
          save();
        },
        guard: (estimate) => {
          if ((job as Job & { cancel?: boolean }).cancel) throw new Error("Canceled by user");
          if (generationPaused()) throw new Error("AI generation was paused by the administrator. Completed sections are saved; retry later.");
          if (job.trial) trialGuard(job.userId, job.inputTokens + job.outputTokens, estimate);
          if (job.costUsd + estimate > jobBudget) throw new Error(`This job reached its $${jobBudget} per-generation cost cap and was paused.`);
          if (monthSpendUsd() + estimate > budget) throw new Error(`Monthly AI budget of $${budget} reached — generation paused to protect spending.`);
        },
      },
    );
    const prog = readJson(path.join(dir, "progress.json")) as { failures?: string[]; sections?: Record<string, string> } | undefined;
    const failures = prog?.failures ?? [];
    // the pipeline's own per-section result is authoritative for analytics (stage events only cover the outer steps)
    const ok = ["done", "cached", "skipped", "failed"] as const;
    const fromProgress = Object.fromEntries(Object.entries(prog?.sections ?? {}).filter(([, st]) => (ok as readonly string[]).includes(st))) as Job["sectionLog"];
    if (fromProgress && Object.keys(fromProgress).length) job.sectionLog = fromProgress;
    job.status = failures.length ? "incomplete" : job.mode === "quick" || job.mode === "express" || job.mode === "custom" || report.complete ? "done" : "incomplete";
    job.error = failures.length ? `Retry needed for: ${failures.map((x) => x.split(":")[0]).join(", ")}. Completed sections are saved.` : undefined;
    const metaFile = path.join(dir, "meta.json");
    const meta = readJson(metaFile) as Record<string, unknown>;
    writeJson(metaFile, { ...meta, reviewStatus: "ai-generated", generator: { mode: "live", model: job.model, models: job.used, configVersion: "gen-v1", generatedAt: new Date().toISOString() } });
  } catch (e) {
    job.status = (e as Error).message === "Canceled by user" ? "canceled" : "failed";
    job.error = (e as Error).message;
    mutate((db) => db.usage.push({ id: newId("use"), userId: job.userId, kind: "generation", lectureId: job.lectureId, inputTokens: 0, outputTokens: 0, costUsd: 0, model: "-", ok: false, error: job.error, createdAt: new Date().toISOString() }));
  } finally {
    if (job.trial) markTrialLecture(job.userId, job.lectureId, job.status === "done");
    job.finishedAt = new Date().toISOString();
    if (job.startedAt) job.activeMs = (job.activeMs ?? 0) + Math.max(0, Date.parse(job.finishedAt) - Date.parse(job.startedAt));
    active.delete(job.id);
    save();
  }
}
