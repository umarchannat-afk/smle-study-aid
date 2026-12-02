/** Entitlement rules with no Next.js request APIs (importable by tests and scripts). */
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
  // production owner: flag written only by scripts/init-owner.mjs (requires shell access to the server volume)
  if (user.owner === true && !user.demo) return true;
  // local development convenience: OWNER_EMAIL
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

