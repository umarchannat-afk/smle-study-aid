import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, verifySession } from "./token";
import { readDB, effectivePlans, type User, type Subscription } from "../db/store";
import type { Feature, PlanConfig, PlanId } from "@/config/plans";

export type Viewer = {
  user: User;
  sub: Subscription;
  plan: PlanConfig;
  features: Set<Feature>;
};

/** The owner identity is configured by the server operator, never by a client claim. */
export function isOwnerUser(user: User) {
  // This personal owner grant is deliberately limited to a local development app.
  if (process.env.NODE_ENV !== "development") return false;
  const ownerEmail = process.env.OWNER_EMAIL?.trim().toLowerCase();
  return !!ownerEmail && !user.demo && user.email.toLowerCase() === ownerEmail;
}

/** Entitlements are derived ONLY from server-side subscription state. */
export function entitlementsFor(user: User): Viewer {
  const db = readDB();
  const plans = effectivePlans(db);
  const sub = db.subscriptions.find((s) => s.userId === user.id) ?? { userId: user.id, plan: "none" as PlanId, status: "none" as const, provider: "none" as const, updatedAt: "" };
  const activeish = sub.status === "active" || (sub.status === "canceled" && sub.currentPeriodEnd && new Date(sub.currentPeriodEnd) > new Date());
  const owner = isOwnerUser(user);
  const planId: PlanId = owner ? "advanced" : activeish ? sub.plan : "none";
  const plan = plans[planId];
  const features = new Set<Feature>(owner ? plan.features : plan.features.filter((f) => db.featureFlags[f] !== false));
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
      viewer = { ...viewer, plan, features: new Set(plan.features.filter((f) => db.featureFlags[f] !== false)) };
    }
  }
  return viewer;
}

export async function requireViewer(next = "/dashboard"): Promise<Viewer> {
  const v = await getViewer();
  if (!v) redirect(`/login?next=${encodeURIComponent(next)}`);
  return v;
}

export function can(v: Viewer | null, f: Feature) {
  return !!v && v.features.has(f);
}

export function isAdmin(v: Viewer | null) {
  return !!v && (v.user.role === "admin" || isOwnerUser(v.user));
}

export function publicUser(v: Viewer) {
  const { passwordHash: _ph, ...u } = v.user;
  return { ...u, role: isOwnerUser(v.user) ? "owner" : u.role, plan: v.plan.id, planName: isOwnerUser(v.user) ? "Owner · Advanced" : v.plan.name, status: isOwnerUser(v.user) ? "owner" : v.sub.status, features: [...v.features], cancelAtPeriodEnd: !!v.sub.cancelAtPeriodEnd, currentPeriodEnd: v.sub.currentPeriodEnd ?? null };
}
export type PublicUser = ReturnType<typeof publicUser>;
