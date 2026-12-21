import "server-only";
import { NextResponse } from "next/server";
import { getViewer, can, isAdmin, type Viewer } from "./auth/session";
import type { Feature } from "@/config/plans";

export const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { "cache-control": "no-store" } });
export const err = (status: number, error: string, extra: object = {}) => json({ error, ...extra }, status);

/** Server-side gate used by every protected route. Never trust client claims. */
export async function gate(feature?: Feature, opts: { admin?: boolean } = {}): Promise<{ v: Viewer } | { res: NextResponse }> {
  const v = await getViewer();
  if (!v) return { res: err(401, "Sign in required") };
  if (opts.admin && !isAdmin(v)) return { res: err(403, "Administrator only") };
  if (feature && !can(v, feature)) return { res: err(403, "Upgrade required", { feature, plan: v.plan.id, upgrade: "/pricing" }) };
  return { v };
}

export const demoMode = () => process.env.NODE_ENV === "development" && process.env.DEMO_MODE === "true";
