/** Takes the place of src/lib/auth/session.ts: one student per browser, with every feature. There is no sign-in. */
import { FEATURES, type Feature, type PlanConfig, type PlanId } from "@/config/plans";
import { effectivePlans, mutate, readDB, type Subscription, type User } from "@/lib/db/store";
import { env } from "./process";

export const ME = "me";
export type Viewer = { user: User; sub: Subscription; plan: PlanConfig; features: Set<Feature> };

function student(): User {
  const known = readDB().users.find((u) => u.id === ME);
  if (known) return known;
  const user: User = { id: ME, email: "", name: "Doctor", role: "student", createdAt: new Date().toISOString(), profile: { onboarded: true, language: "en", cloudProviders: [] } };
  mutate((db) => { db.users.push(user); });
  return user;
}
export function entitlementsFor(user: User): Viewer {
  return { user, sub: { userId: user.id, plan: "advanced", status: "active", provider: "none", updatedAt: user.createdAt }, plan: { ...effectivePlans().advanced, name: "Free" }, features: new Set(FEATURES) };
}
export const getViewer = async (): Promise<Viewer | null> => entitlementsFor(student());
export const requireViewer = async (_next?: string): Promise<Viewer> => entitlementsFor(student());
export const can = (v: Viewer | null, _f: Feature) => !!v;
export const canUpload = (_u: User) => true;
export const hasUnlimitedAllowance = (_u: User) => true;
export const isOwnerUser = (_u: User) => false;
export const isAdmin = (_v: Viewer | null) => false;
export const promoPlan = (): PlanId | null => null;
export function publicUser(v: Viewer) {
  return { ...v.user, role: v.user.role as string, plan: v.plan.id, planName: env.AI_API_KEY ? "Free AI is on" : "Add your free AI key", status: v.sub.status as string, features: [...v.features], cancelAtPeriodEnd: false, currentPeriodEnd: null as string | null, canUpload: true };
}
export type PublicUser = ReturnType<typeof publicUser>;
