/**
 * The single server-side decision for "may this viewer start or resume generation of this lecture?".
 * Used by POST /api/generate (start + retry) and by upload auto-generation, so the rules cannot drift apart.
 */
import "server-only";
import { isOwnerUser, type Viewer } from "./auth/entitlements";
import { claimTrial, getBeta, isTrialLecture, type StartCheck } from "./beta";
import { generationsThisMonth, listJobs } from "./ai/jobs";

export function generationCheck(v: Viewer, lectureId: string, pageCount: number, ip: string, kind: "start" | "retry"): StartCheck {
  const owner = isOwnerUser(v.user);
  const cfg = getBeta();
  if (cfg.generationPaused) return { ok: false, status: 503, error: "New AI generation is temporarily paused by the administrator. Your lectures and completed sections are safe." };
  if (owner) return { ok: true, trial: false };
  if (pageCount > cfg.maxPagesPerLecture) return { ok: false, status: 413, error: `This lecture has ${pageCount} pages; the limit is ${cfg.maxPagesPerLecture}. Split it into smaller files.` };
  // paid plan (or owner-granted plan): normal monthly allowance; retries of an existing job never consume one
  if (v.plan.id !== "none") {
    if (kind === "retry") return { ok: true, trial: false };
    const limit = v.user.genAllowance ?? v.plan.allowances.lectureGenerationsPerMonth; // owner override per student
    if (generationsThisMonth(v.user.id) >= limit) return { ok: false, status: 429, error: `Monthly lecture generation allowance reached (${limit}${v.user.genAllowance != null ? " for this account" : ` on ${v.plan.name}`}).` };
    return { ok: true, trial: false };
  }
  // free plan: only through the trial
  if (!v.trial) return { ok: false, status: 403, error: "Lecture generation needs a plan or the free trial, which is not open right now." };
  if (pageCount > cfg.maxPages) return { ok: false, status: 413, error: `Free trial lectures can have up to ${cfg.maxPages} pages (this one has ${pageCount}).` };
  const bound = isTrialLecture(v.user.id, lectureId);
  if (kind === "retry" && !bound) return { ok: false, status: 403, error: "Only your free trial lecture can be generated on the trial." };
  // one trial generation at a time per student (prevents parallel abuse)
  if (!bound && listJobs(v.user.id).some((j) => j.status === "queued" || j.status === "running")) return { ok: false, status: 409, error: "Wait for your current generation to finish." };
  return claimTrial(v.user, lectureId, ip);
}
