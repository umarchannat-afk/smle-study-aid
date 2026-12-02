import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, verifySession } from "./token";
import { readDB, effectivePlans } from "../db/store";
import type { Feature } from "@/config/plans";
import type { Viewer } from "./entitlements";

export { isOwnerUser, entitlementsFor, type Viewer } from "./entitlements";
import { isOwnerUser, entitlementsFor } from "./entitlements";

export async function getViewer(): Promise<Viewer | null> {
  const jar = await cookies();
  const p = await verifySession(jar.get(SESSION_COOKIE)?.value);
  if (!p) return null;
  const user = readDB().users.find((u) => u.id === p.uid);
  if (!user || (p.v ?? 0) !== (user.sessionVersion ?? 0)) return null;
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
  const { passwordHash: _ph, sessionVersion: _sv, ...u } = v.user;
  return { ...u, role: isOwnerUser(v.user) ? "owner" : u.role, plan: v.plan.id, planName: isOwnerUser(v.user) ? "Owner · Advanced" : v.plan.name, status: isOwnerUser(v.user) ? "owner" : v.sub.status, features: [...v.features], cancelAtPeriodEnd: !!v.sub.cancelAtPeriodEnd, currentPeriodEnd: v.sub.currentPeriodEnd ?? null };
}
export type PublicUser = ReturnType<typeof publicUser>;
