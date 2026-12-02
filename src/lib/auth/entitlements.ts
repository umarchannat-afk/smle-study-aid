/** Entitlement rules with no Next.js request APIs (importable by tests and scripts). */
import { readDB, effectivePlans, type User, type Subscription } from "../db/store";
import type { Feature, PlanConfig, PlanId } from "@/config/plans";
import { getBeta, trialInfo, type TrialInfo } from "../beta";

export type Viewer = {
  user: User;
  sub: Subscription;
  plan: PlanConfig;
  features: Set<Feature>;
  /** set for free-plan students with trial access (claimed or currently claimable) */
  trial?: TrialInfo;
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
  if (planId === "none" && !owner) {
    // Free trial: the complete Advanced study experience for the trial lecture(s); generation only while the trial allows it.
    const trial = trialInfo(user, db);
    if (trial.active) {
      const cfg = getBeta(db);
      const adv = plans.advanced.features.filter((f) => db.featureFlags[f] !== false && (f !== "lecture.generate" || trial.canGenerate));
      const revoked = user.betaAccess === "revoked";
      const trialPlan: PlanConfig = { ...plan, name: "Free trial", features: adv, allowances: { lectureGenerationsPerMonth: 0, tutorMessagesPerDay: revoked ? 0 : cfg.tutorMessagesPerDay, storageMb: Math.max(plan.allowances.storageMb, 300) } };
      return { user, sub, plan: trialPlan, features: new Set(revoked ? adv.filter((f) => f !== "tutor") : adv), trial };
    }
  }
  return { user, sub, plan, features };
}

