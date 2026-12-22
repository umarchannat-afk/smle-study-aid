import { z } from "zod";
import { gate, err, json } from "@/lib/api";
import { effectivePlans, mutate, newId, readDB, resetDB } from "@/lib/db/store";
import { FEATURES } from "@/config/plans";
import { changePlan, expire, paymentFailed, renew } from "@/lib/billing";
import { listLectures, getReport } from "@/lib/content/store";
import { monthSpendUsd } from "@/lib/ai/jobs";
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
    users: db.users.map((u) => ({ id: u.id, email: u.email, name: u.name, role: u.role, demo: !!u.demo, createdAt: u.createdAt, sub: db.subscriptions.find((s) => s.userId === u.id) ?? null })),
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
  });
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
]);

export async function POST(req: Request) {
  const g = await gate(undefined, { admin: true });
  if ("res" in g) return g.res;
  const a = Action.safeParse(await req.json().catch(() => null));
  if (!a.success) return err(400, "Invalid admin action: " + a.error.issues[0]?.message);
  const x = a.data;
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
  }
  return json({ ok: true });
}
