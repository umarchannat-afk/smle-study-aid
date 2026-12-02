/**
 * Free lecture trial + beta controls. Everything here is enforced server-side; clients only see the result.
 *
 * - Disabled by default (`trialEnabled: false`) until the owner turns it on in the admin dashboard.
 * - A trial claim is created atomically (synchronous read-check-write inside one mutate()) when an eligible
 *   student starts their first generation, so concurrent requests cannot claim twice or exceed the participant cap.
 * - Retries/resumes of a lecture already bound to the claim never consume another allowance.
 * - Spending: per-trial job cap, per-trial token cap and the global beta budget are checked before every model
 *   call (jobs.ts guard). They are always ADDITIONAL to AI_JOB_BUDGET_USD / AI_MONTHLY_BUDGET_USD, never instead.
 * - `generationPaused` is an emergency stop for every AI call (getProvider returns null; running jobs stop).
 */
import "server-only";
import crypto from "node:crypto";
import { mutate, readDB, type DB, type User } from "./db/store";
import { emailConfigured } from "./email";

export type BetaConfig = {
  trialEnabled: boolean;
  /** maximum students who may claim a trial (granted users are exempt from this cap, never from budgets) */
  maxParticipants: number;
  /** complete lecture packs per trial */
  trialGenerations: number;
  /** maximum pages for a trial lecture */
  maxPages: number;
  /** maximum pages for any non-owner lecture generation */
  maxPagesPerLecture: number;
  /** input+output tokens per trial (all its lectures) */
  maxTokensPerTrial: number;
  /** USD per trial (all its lectures); also bounded by AI_JOB_BUDGET_USD per job */
  trialSpendCapUsd: number;
  /** USD across all trials, all time; also bounded by AI_MONTHLY_BUDGET_USD */
  betaBudgetUsd: number;
  /** AI tutor messages per day for trial students */
  tutorMessagesPerDay: number;
  /** only students the owner granted beta access may claim */
  requireApproval: boolean;
  /** trial claims allowed from one network address */
  maxClaimsPerIp: number;
  /** emergency stop for every AI call */
  generationPaused: boolean;
};

export type TrialClaim = {
  userId: string;
  claimedAt: string;
  lectureIds: string[];
  completed: string[];
  /** sha256 of the canonical email and of the claiming IP (never stored in clear) */
  emailHash: string;
  ipHash: string;
};

export const BETA_DEFAULTS: BetaConfig = {
  trialEnabled: false,
  maxParticipants: 50,
  trialGenerations: 1,
  maxPages: 60,
  maxPagesPerLecture: 200,
  maxTokensPerTrial: 1_500_000,
  trialSpendCapUsd: 1,
  betaBudgetUsd: 10,
  tutorMessagesPerDay: 10,
  requireApproval: false,
  maxClaimsPerIp: 2,
  generationPaused: false,
};

/** Hard ceiling for the beta budget, settable only through the server environment (default $100). */
export const betaBudgetCeiling = () => Math.max(0, Number(process.env.BETA_BUDGET_MAX_USD ?? "100") || 0);
export const getBeta = (db: DB = readDB()): BetaConfig => {
  const c = { ...BETA_DEFAULTS, ...(db.beta ?? {}) };
  return { ...c, betaBudgetUsd: Math.min(c.betaBudgetUsd, betaBudgetCeiling()) };
};
export const generationPaused = () => getBeta().generationPaused;

const sha = (s: string) => crypto.createHash("sha256").update(s).digest("hex").slice(0, 32);
/** Gmail-style aliases (dots, +tags) map to one mailbox so one person cannot claim several trials. */
export function canonicalEmail(email: string) {
  const [local0, domain0] = email.trim().toLowerCase().split("@");
  if (!domain0) return email.trim().toLowerCase();
  const domain = domain0 === "googlemail.com" ? "gmail.com" : domain0;
  let local = local0.split("+")[0];
  if (domain === "gmail.com") local = local.replace(/\./g, "");
  return `${local}@${domain}`;
}

/** Turnstile is the human check; in production a trial needs it (or explicit owner approval). */
/** A live trial needs a verified email in production, or whenever an email provider is configured. */
export const emailVerificationRequired = () => process.env.NODE_ENV === "production" || emailConfigured() || process.env.REQUIRE_EMAIL_VERIFICATION === "true";
const humanCheckRequired = () => process.env.NODE_ENV === "production" || !!process.env.TURNSTILE_SECRET;

export function trialSpendUsd(db: DB = readDB(), userId?: string) {
  const claims = (db.trials ?? []).filter((c) => !userId || c.userId === userId);
  let total = 0;
  for (const c of claims) {
    for (const u of db.usage) {
      if (u.userId !== c.userId || u.createdAt < c.claimedAt) continue;
      if (u.kind === "tutor" || (u.lectureId && c.lectureIds.includes(u.lectureId))) total += u.costUsd;
    }
  }
  return total;
}

export type TrialInfo = {
  /** trial generation open to this user right now (claim or continue) */
  canGenerate: boolean;
  /** has (or may get) trial study access */
  active: boolean;
  claim: TrialClaim | null;
  remaining: number;
  reason?: string;
  limits: { maxPages: number; generations: number };
};

/** Trial status for a user on the free ("none") plan. Pure read; claiming happens in claimTrial(). */
export function trialInfo(user: User, db: DB = readDB()): TrialInfo {
  const cfg = getBeta(db);
  const claim = (db.trials ?? []).find((c) => c.userId === user.id) ?? null;
  const packs = user.genAllowance ?? cfg.trialGenerations; // owner override per student; budgets still apply
  const limits = { maxPages: cfg.maxPages, generations: packs };
  const remaining = Math.max(0, packs - (claim?.lectureIds.length ?? 0));
  const out = (canGenerate: boolean, reason?: string): TrialInfo => ({ canGenerate, active: !!claim || canGenerate, claim, remaining, reason, limits });
  if (user.demo) return out(false, "Demo accounts cannot claim a trial.");
  if (user.betaAccess === "revoked") return out(false, "Beta access was withdrawn for this account.");
  if (cfg.generationPaused) return out(false, "New AI generation is temporarily paused.");
  if (trialSpendUsd(db) >= cfg.betaBudgetUsd) return out(false, "The free beta budget has been used up.");
  if (claim) {
    const unfinished = claim.lectureIds.some((id) => !claim.completed.includes(id));
    if (remaining > 0 || unfinished) {
      if (trialSpendUsd(db, user.id) >= cfg.trialSpendCapUsd) return out(false, "This trial reached its spending limit.");
      return out(true);
    }
    return out(false, "Your free trial lecture has been used. Your generated content stays available.");
  }
  if (!cfg.trialEnabled) return out(false, "The free trial is not open right now.");
  const granted = user.betaAccess === "granted";
  if (cfg.requireApproval && !granted) return out(false, "The free trial is invitation-only right now.");
  if (humanCheckRequired() && !granted && !user.humanVerifiedAt) return out(false, process.env.TURNSTILE_SECRET ? "This account did not pass the sign-up human check." : "The free trial needs anti-bot protection (Turnstile) to be configured.");
  if (emailVerificationRequired() && !user.emailVerifiedAt) return out(false, emailConfigured() ? "Verify your email address to claim the free trial." : "The free trial needs email verification to be configured.");
  const claims = db.trials ?? [];
  if (!granted && claims.length >= cfg.maxParticipants) return out(false, "All free beta places are taken.");
  if (claims.some((c) => c.emailHash === sha(canonicalEmail(user.email)))) return out(false, "A trial was already claimed for this email address.");
  return out(true);
}

/** True when the owner invited this email (canonical form, so Gmail dots/+tags match). */
export function isInvited(email: string, db: DB = readDB()) {
  const c = canonicalEmail(email);
  return (db.invites ?? []).some((i) => canonicalEmail(i.email) === c);
}

/** Estimated AI spend recorded this calendar month (UTC), all users and purposes. */
export function monthSpendUsd(db: DB = readDB(), now = new Date()) {
  const m = now.toISOString().slice(0, 7);
  return db.usage.filter((u) => u.createdAt.startsWith(m)).reduce((a, u) => a + u.costUsd, 0);
}
export const monthlyBudgetUsd = () => Number(process.env.AI_MONTHLY_BUDGET_USD ?? "25");

/**
 * Spending safeguard shared by EVERY AI entry point (generation, tutor, translation): returns why no model call may
 * be made right now, or null. Checked in getProvider() and again before each generation call (jobs.ts guard).
 */
export function aiSpendBlock(userId?: string, db: DB = readDB()): string | null {
  const cfg = getBeta(db);
  if (cfg.generationPaused) return "AI generation was paused by the administrator.";
  const budget = monthlyBudgetUsd();
  if (monthSpendUsd(db) >= budget) return `Monthly AI budget of $${budget} reached.`;
  if (!userId) return null;
  const user = db.users.find((u) => u.id === userId);
  const claim = (db.trials ?? []).find((c) => c.userId === userId);
  const plan = db.subscriptions.find((x) => x.userId === userId)?.plan ?? "none";
  if (user && !user.owner && plan === "none" && claim) {
    if (user.betaAccess === "revoked") return "Beta access was withdrawn for this account.";
    if (trialSpendUsd(db) >= cfg.betaBudgetUsd) return "The free beta budget has been used up.";
    if (trialSpendUsd(db, userId) >= cfg.trialSpendCapUsd) return "This trial reached its spending limit.";
  }
  return null;
}

/** Public, non-personal availability for the marketing site and sign-up page. */
export function trialAvailability() {
  const db = readDB();
  const cfg = getBeta(db);
  const open = cfg.trialEnabled && !cfg.generationPaused && trialSpendUsd(db) < cfg.betaBudgetUsd && (db.trials ?? []).length < cfg.maxParticipants;
  return { open, maxPages: cfg.maxPages, generations: cfg.trialGenerations };
}

export type StartCheck = { ok: true; trial: boolean } | { ok: false; status: number; error: string };

/**
 * Atomic trial bind for one lecture: re-checks eligibility inside the write so two concurrent requests
 * cannot both claim (Node runs this synchronously; db writes are serialised in one process).
 */
export function claimTrial(user: User, lectureId: string, ip: string): StartCheck {
  return mutate((db): StartCheck => {
    const info = trialInfo(user, db);
    const existing = (db.trials ??= []).find((c) => c.userId === user.id);
    if (existing?.lectureIds.includes(lectureId)) return info.reason && !info.canGenerate ? { ok: false, status: 403, error: info.reason } : { ok: true, trial: true };
    if (!info.canGenerate || info.remaining <= 0) return { ok: false, status: 403, error: info.reason ?? "Your free trial lecture has been used." };
    const ipHash = sha(`ip:${ip}`);
    if (!existing) {
      if (ip !== "local" && user.betaAccess !== "granted" && db.trials.filter((c) => c.ipHash === ipHash).length >= getBeta(db).maxClaimsPerIp) return { ok: false, status: 403, error: "Too many free trials were claimed from this network." };
      db.trials.push({ userId: user.id, claimedAt: new Date().toISOString(), lectureIds: [lectureId], completed: [], emailHash: sha(canonicalEmail(user.email)), ipHash });
    } else existing.lectureIds.push(lectureId);
    return { ok: true, trial: true };
  });
}

export function markTrialLecture(userId: string, lectureId: string, done: boolean) {
  mutate((db) => {
    const c = (db.trials ?? []).find((x) => x.userId === userId && x.lectureIds.includes(lectureId));
    if (!c) return;
    c.completed = done ? [...new Set([...c.completed, lectureId])] : c.completed.filter((x) => x !== lectureId);
  });
}

export const isTrialLecture = (userId: string, lectureId: string, db: DB = readDB()) => !!(db.trials ?? []).find((c) => c.userId === userId && c.lectureIds.includes(lectureId));

/** Per-model-call guard for trial jobs (added on top of the normal job/monthly caps). Throws to pause the job. */
export function trialGuard(userId: string, jobTokens: number, estimateUsd: number) {
  const db = readDB();
  const cfg = getBeta(db);
  if (cfg.generationPaused) throw new Error("AI generation was paused by the administrator. Completed sections are saved; retry later.");
  const user = db.users.find((u) => u.id === userId);
  if (user?.betaAccess === "revoked") throw new Error("Beta access was withdrawn for this account.");
  if (trialSpendUsd(db) + estimateUsd > cfg.betaBudgetUsd) throw new Error("The free beta budget is used up — generation paused. Completed sections are saved.");
  if (trialSpendUsd(db, userId) + estimateUsd > cfg.trialSpendCapUsd) throw new Error("This free trial reached its spending limit. Completed sections are saved.");
  const tokens = trialTokens(db, userId);
  if (Math.max(tokens, jobTokens) >= cfg.maxTokensPerTrial) throw new Error("This free trial reached its token limit. Completed sections are saved.");
}

function trialTokens(db: DB, userId: string) {
  const c = (db.trials ?? []).find((x) => x.userId === userId);
  if (!c) return 0;
  return db.usage.filter((u) => u.userId === userId && u.createdAt >= c.claimedAt && u.lectureId && c.lectureIds.includes(u.lectureId)).reduce((a, u) => a + u.inputTokens + u.outputTokens, 0);
}
