import { z } from "zod";
import { gate, err, json } from "@/lib/api";
import { effectivePlans, mutate, newId, readDB, resetDB } from "@/lib/db/store";
import { FEATURES } from "@/config/plans";
import { changePlan, expire, paymentFailed, renew } from "@/lib/billing";
import { listLectures, getReport } from "@/lib/content/store";
import { listAllJobs, monthSpendUsd } from "@/lib/ai/jobs";
import { aiAnalytics } from "@/lib/ai/analytics";
import { isOwnerUser } from "@/lib/auth/session";
import { BETA_DEFAULTS, betaBudgetCeiling, getBeta, trialSpendUsd } from "@/lib/beta";
import { aiConfigured } from "@/lib/ai/provider";

/** Administrator dashboard data. All seeded/demo rows are flagged so they are never shown as real. */
export async function GET() {
  const g = await gate(undefined, { admin: true });
  if ("res" in g) return g.res;
  const db = readDB();
  const lectures = listLectures(g.v).map((m) => ({ id: m.id, title: m.title, subject: m.subject, mode: m.generator.mode, review: m.reviewStatus, complete: getReport(m.id, g.v)?.complete ?? false }));
  return json({
    plans: effectivePlans(db),
    overrides: db.planOverrides,
    featureFlags: db.featureFlags,
    features: FEATURES,
    users: db.users.map((u) => ({ id: u.id, email: u.email, name: u.name, role: u.role, demo: !!u.demo, betaAccess: u.betaAccess ?? null, createdAt: u.createdAt, sub: db.subscriptions.find((s) => s.userId === u.id) ?? null })),
    invoices: db.invoices.slice(-50).reverse(),
    revenue: { realPaymentsEnabled: false, note: "Real payments are disabled. All invoices are demonstration records with no money charged." },
    usage: { monthSpendUsd: Math.round(monthSpendUsd() * 10000) / 10000, capUsd: Number(process.env.AI_MONTHLY_BUDGET_USD ?? "25"), events: db.usage.slice(-100).reverse(), failed: db.usage.filter((u) => !u.ok).slice(-30).reverse(), aiConfigured: aiConfigured() },
    reports: db.reports.slice().reverse(),
    waitlist: db.waitlist,
    verifications: db.verifications,
    discounts: db.discounts,
    announcements: db.announcements,
    lectures,
    edits: db.edits.slice(-50).reverse(),
    beta: betaOverview(db, isOwnerUser(g.v.user)),
    analytics: aiAnalytics(db, listAllJobs(), { monthlyBudgetUsd: Number(process.env.AI_MONTHLY_BUDGET_USD ?? "25"), jobBudgetUsd: Number(process.env.AI_JOB_BUDGET_USD ?? "5"), betaRemainingUsd: r4(Math.max(0, getBeta(db).betaBudgetUsd - trialSpendUsd(db))) }),
    feedback: (db.feedback ?? []).slice().reverse().slice(0, 300).map((f) => ({ ...f, email: db.users.find((u) => u.id === f.userId)?.email ?? "deleted account" })),
  });
}

const r4 = (n: number) => Math.round(n * 10000) / 10000;
/** Beta monitoring: counts and estimated costs only (estimates come from provider token metadata x price table). */
function betaOverview(db: ReturnType<typeof readDB>, owner: boolean) {
  const cfg = getBeta(db);
  const real = db.users.filter((u) => !u.demo);
  const jobs = listAllJobs();
  const email = (id: string) => db.users.find((u) => u.id === id)?.email ?? "deleted account";
  const errs = db.usage.filter((u) => !u.ok);
  const rate = errs.filter((u) => /\b429\b|rate.?limit|quota|too many requests|exhausted/i.test(u.error ?? ""));
  const trials = db.trials ?? [];
  const trialSpent = trialSpendUsd(db);
  const byStatus = (s: string) => jobs.filter((j) => j.status === s).length;
  return {
    owner,
    config: cfg,
    defaults: BETA_DEFAULTS,
    ceilingUsd: betaBudgetCeiling(),
    hardCaps: { monthlyUsd: Number(process.env.AI_MONTHLY_BUDGET_USD ?? "25"), jobUsd: Number(process.env.AI_JOB_BUDGET_USD ?? "5") },
    stats: {
      students: real.filter((u) => u.role === "student" && !isOwnerUser(u)).length,
      participants: trials.length,
      activeParticipants: trials.filter((c) => c.lectureIds.some((id) => !c.completed.includes(id))).length,
      claimed: trials.reduce((a, c) => a + c.lectureIds.length, 0),
      completed: trials.reduce((a, c) => a + c.completed.length, 0),
      jobs: { done: byStatus("done"), incomplete: byStatus("incomplete"), failed: byStatus("failed"), running: byStatus("running") + byStatus("queued"), canceled: byStatus("canceled") },
      trialSpendUsd: r4(trialSpent),
      remainingBetaUsd: r4(Math.max(0, cfg.betaBudgetUsd - trialSpent)),
      totalSpendUsd: r4(db.usage.reduce((a, u) => a + u.costUsd, 0)),
      monthSpendUsd: r4(monthSpendUsd()),
      providerFailures: errs.length,
      rateLimitErrors: rate.length,
      recentErrors: errs.slice(-15).reverse().map((u) => ({ at: u.createdAt, error: (u.error ?? "").slice(0, 200), provider: u.provider ?? null })),
    },
    lectures: jobs.slice(-40).reverse().map((j) => ({ id: j.id, lectureId: j.lectureId, email: email(j.userId), status: j.status, trial: !!j.trial, costUsd: r4(j.costUsd), tokens: j.inputTokens + j.outputTokens, model: j.model ?? "", createdAt: j.createdAt })),
    participants: trials.map((c) => ({ userId: c.userId, email: email(c.userId), claimedAt: c.claimedAt, lectures: c.lectureIds.length, completed: c.completed.length, spendUsd: r4(trialSpendUsd(db, c.userId)), access: db.users.find((u) => u.id === c.userId)?.betaAccess ?? null })),
  };
}

const Action = z.discriminatedUnion("type", [
  z.object({ type: z.literal("plan"), id: z.enum(["basic", "advanced", "lifetime"]), patch: z.object({ priceUsd: z.number().min(0).max(5000).nullable().optional(), name: z.string().min(2).max(40).optional(), available: z.boolean().optional(), tagline: z.string().max(140).optional(), allowances: z.object({ lectureGenerationsPerMonth: z.number().int().min(0).max(500).optional(), tutorMessagesPerDay: z.number().int().min(0).max(5000).optional(), storageMb: z.number().int().min(0).max(100000).optional() }).optional() }) }),
  z.object({ type: z.literal("flag"), feature: z.enum(FEATURES), enabled: z.boolean() }),
  z.object({ type: z.literal("user-plan"), userId: z.string(), plan: z.enum(["none", "basic", "advanced", "lifetime"]) }),
  z.object({ type: z.literal("sub-event"), userId: z.string(), event: z.enum(["renew", "fail", "expire"]) }),
  z.object({ type: z.literal("discount"), code: z.string().regex(/^[A-Z0-9]{3,20}$/), percentOff: z.number().int().min(1).max(100), active: z.boolean() }),
  z.object({ type: z.literal("announcement"), text: z.string().min(3).max(300) }),
  z.object({ type: z.literal("announcement-toggle"), id: z.string(), active: z.boolean() }),
  z.object({ type: z.literal("report"), id: z.string(), status: z.enum(["open", "resolved"]) }),
  z.object({ type: z.literal("verification"), userId: z.string(), status: z.enum(["approved", "rejected"]) }),
  z.object({ type: z.literal("reset-demo") }),
  z.object({
    type: z.literal("beta-config"),
    patch: z.object({
      trialEnabled: z.boolean(), generationPaused: z.boolean(), requireApproval: z.boolean(),
      maxParticipants: z.number().int().min(0).max(100000), trialGenerations: z.number().int().min(1).max(10),
      maxPages: z.number().int().min(1).max(500), maxPagesPerLecture: z.number().int().min(1).max(2000),
      maxTokensPerTrial: z.number().int().min(10000).max(50_000_000), trialSpendCapUsd: z.number().min(0).max(100),
      betaBudgetUsd: z.number().min(0).max(100000), tutorMessagesPerDay: z.number().int().min(0).max(500), maxClaimsPerIp: z.number().int().min(1).max(1000),
    }).partial(),
  }),
  z.object({ type: z.literal("beta-access"), userId: z.string().max(80), access: z.enum(["granted", "revoked", "none"]) }),
  z.object({ type: z.literal("feedback"), id: z.string().max(80), status: z.enum(["open", "resolved"]) }),
]);
/** Beta/trial controls change who can spend AI budget: owner only (not ordinary administrators). */
const OWNER_ONLY = new Set(["beta-config", "beta-access"]);

export async function POST(req: Request) {
  const g = await gate(undefined, { admin: true });
  if ("res" in g) return g.res;
  const a = Action.safeParse(await req.json().catch(() => null));
  if (!a.success) return err(400, "Invalid admin action: " + a.error.issues[0]?.message);
  const x = a.data;
  if (OWNER_ONLY.has(x.type) && !isOwnerUser(g.v.user)) return err(403, "Only the owner can change beta and trial controls.");
  switch (x.type) {
    case "plan":
      mutate((db) => {
        const cur = db.planOverrides[x.id] ?? {};
        db.planOverrides[x.id] = { ...cur, ...x.patch, allowances: { ...(cur.allowances ?? effectivePlans(db)[x.id].allowances), ...(x.patch.allowances ?? {}) } } as never;
      });
      break;
    case "flag":
      mutate((db) => (db.featureFlags[x.feature] = x.enabled));
      break;
    case "user-plan":
      changePlan(x.userId, x.plan);
      break;
    case "sub-event":
      if (x.event === "renew") renew(x.userId);
      if (x.event === "fail") paymentFailed(x.userId);
      if (x.event === "expire") expire(x.userId);
      break;
    case "discount":
      mutate((db) => {
        db.discounts = [...db.discounts.filter((d) => d.code !== x.code), { code: x.code, percentOff: x.percentOff, active: x.active, note: "Created by admin (applies to demo billing only)" }];
      });
      break;
    case "announcement":
      mutate((db) => db.announcements.push({ id: newId("ann"), text: x.text, active: true, createdAt: new Date().toISOString() }));
      break;
    case "announcement-toggle":
      mutate((db) => db.announcements.forEach((n) => n.id === x.id && (n.active = x.active)));
      break;
    case "report":
      mutate((db) => db.reports.forEach((r) => r.id === x.id && (r.status = x.status)));
      break;
    case "verification":
      mutate((db) => db.verifications.forEach((v) => v.userId === x.userId && (v.status = x.status)));
      break;
    case "reset-demo":
      // wipes every account: local development only, never on a real server
      if (process.env.NODE_ENV !== "development") return err(403, "Resetting data is disabled outside local development.");
      resetDB();
      break;
    case "beta-config": {
      const ceiling = betaBudgetCeiling();
      if (x.patch.betaBudgetUsd !== undefined && x.patch.betaBudgetUsd > ceiling) return err(400, `The beta budget cannot exceed the server ceiling of $${ceiling} (BETA_BUDGET_MAX_USD).`);
      mutate((db) => (db.beta = { ...(db.beta ?? {}), ...x.patch }));
      break;
    }
    case "beta-access":
      if (!mutate((db) => {
        const u = db.users.find((y) => y.id === x.userId && !y.demo);
        if (!u) return false;
        u.betaAccess = x.access === "none" ? undefined : x.access;
        return true;
      })) return err(404, "User not found");
      break;
    case "feedback":
      mutate((db) => (db.feedback ?? []).forEach((f) => f.id === x.id && (f.status = x.status)));
      break;
  }
  return json({ ok: true });
}
