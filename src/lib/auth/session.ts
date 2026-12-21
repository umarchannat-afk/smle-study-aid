import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, verifySession } from "./token";
import { readDB, effectivePlans, type User, type Subscription } from "../db/store";
import { FEATURES, type Feature, type PlanConfig, type PlanId } from "@/config/plans";

export type Viewer = {
  user: User;
  sub: Subscription;
  plan: PlanConfig;
  features: Set<Feature>;
};

/** The owner identity is configured by the server operator, never by a client claim. */
export function isOwnerUser(user: User) {
  // Local development always honours OWNER_EMAIL. A production host must opt in explicitly
  // with OWNER_GRANT=true, so deploying the app never silently creates an owner account.
  if (process.env.NODE_ENV !== "development" && process.env.OWNER_GRANT !== "true") return false;
  const ownerEmail = process.env.OWNER_EMAIL?.trim().toLowerCase();
  return !!ownerEmail && !user.demo && user.email.toLowerCase() === ownerEmail;
}

/**
 * Administrators (and the configured owner) are never metered: unlimited lecture
 * generations and live-tutor messages regardless of the plan's allowances.
 */
export function hasUnlimitedAllowance(user: User) {
  return user.role === "admin" || isOwnerUser(user);
}

const PLAN_RANK: Record<PlanId, number> = { none: 0, basic: 1, advanced: 2, lifetime: 3 };

/**
 * Temporary hosted promotion: every account gets this plan until PROMO_UNTIL (ISO date).
 * Server-side env only, so the free window closes by itself and no subscription is written.
 */
export function promoPlan(): PlanId | null {
  const plan = process.env.PROMO_PLAN?.trim().toLowerCase();
  if (plan !== "basic" && plan !== "advanced" && plan !== "lifetime") return null;
  const until = process.env.PROMO_UNTIL?.trim();
  if (until && !(Date.parse(until) > Date.now())) return null;
  return plan;
}

/** Entitlements are derived ONLY from server-side subscription state. */
export function entitlementsFor(user: User): Viewer {
  const db = readDB();
  const plans = effectivePlans(db);
  const sub = db.subscriptions.find((s) => s.userId === user.id) ?? { userId: user.id, plan: "none" as PlanId, status: "none" as const, provider: "none" as const, updatedAt: "" };
  const activeish = sub.status === "active" || (sub.status === "canceled" && sub.currentPeriodEnd && new Date(sub.currentPeriodEnd) > new Date());
  const owner = isOwnerUser(user);
  const paid: PlanId = activeish ? sub.plan : "none";
  const promo = owner ? null : promoPlan();
  const planId: PlanId = owner ? "advanced" : promo && PLAN_RANK[promo] > PLAN_RANK[paid] ? promo : paid;
  const plan = plans[planId];
  const features = new Set<Feature>(FEATURES);
  return { user, sub, plan, features };
}

export async function getViewer(): Promise<Viewer | null> {
  const jar = await cookies();
  const p = await verifySession(jar.get(SESSION_COOKIE)?.value);
  if (!p) return null;
  const user = readDB().users.find((u) => u.id === p.uid);
  if (!user) return null;
  let viewer = entitlementsFor(user);
  // A local-only preview narrows the owner's entitlements so plan restrictions can be tested.
  if (process.env.NODE_ENV === "development" && isOwnerUser(user)) {
    const preview = (await cookies()).get("sa_plan_preview")?.value;
    if (preview === "basic" || preview === "advanced" || preview === "lifetime" || preview === "none") {
      const db = readDB();
      const plan = effectivePlans(db)[preview];
      viewer = { ...viewer, plan, features: new Set(FEATURES) };
    }
  }
  return viewer;
}

export async function requireViewer(next = "/dashboard"): Promise<Viewer> {
  const v = await getViewer();
  if (!v) redirect(`/login?next=${encodeURIComponent(next)}`);
  return v;
}

// The app is free for everyone: every signed-in user has every feature.
export function can(v: Viewer | null, _f: Feature): boolean {
  return !!v;
}

export function isAdmin(v: Viewer | null) {
  return !!v && (v.user.role === "admin" || isOwnerUser(v.user));
}

/**
 * Uploading and generating new lectures spends the shared, limited AI quota.
 * Open only to the owner and admins, unless UPLOADS_OPEN=true is set in the server's env file.
 * Everyone else keeps full access to the lectures that already exist.
 */
export function canUpload(user: User) {
  return process.env.UPLOADS_OPEN === "true" || isOwnerUser(user) || user.role === "admin";
}

export function publicUser(v: Viewer) {
  const { passwordHash: _ph, ...u } = v.user;
  return { ...u, role: isOwnerUser(v.user) ? "owner" : u.role, plan: v.plan.id, planName: isOwnerUser(v.user) ? "Owner · Advanced" : v.plan.name, status: isOwnerUser(v.user) ? "owner" : v.sub.status, features: [...v.features], cancelAtPeriodEnd: !!v.sub.cancelAtPeriodEnd, currentPeriodEnd: v.sub.currentPeriodEnd ?? null, canUpload: canUpload(v.user) };
}
export type PublicUser = ReturnType<typeof publicUser>;
