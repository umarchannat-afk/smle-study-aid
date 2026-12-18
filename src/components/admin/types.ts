import type { Feature, PlanConfig, PlanId } from "@/config/plans";
import type { Invoice, Report, Subscription, UsageEvent } from "@/lib/db/store";

/** Shape of GET /api/admin/config (type-only imports; nothing server-side reaches the client bundle). */
export type AdminData = {
  plans: Record<PlanId, PlanConfig>;
  featureFlags: Partial<Record<Feature, boolean>>;
  features: Feature[];
  users: { id: string; email: string; name: string; role: string; demo: boolean; createdAt: string; sub: Subscription | null }[];
  invoices: Invoice[];
  revenue: { realPaymentsEnabled: boolean; note: string };
  usage: { monthSpendUsd: number; capUsd: number; events: UsageEvent[]; failed: UsageEvent[]; aiConfigured: boolean };
  reports: Report[];
  waitlist: { email: string; createdAt: string; studentProof?: string }[];
  verifications: { userId: string; status: "pending" | "approved" | "rejected"; note: string; createdAt: string }[];
  discounts: { code: string; percentOff: number; active: boolean; note: string }[];
  announcements: { id: string; text: string; active: boolean; createdAt: string }[];
  lectures: { id: string; title: string; subject: string; mode: string; review: string; complete: boolean }[];
  edits: { id: string; lectureId: string; itemId: string; field: string; before: string; after: string; by: string; createdAt: string }[];
};

export type AdminAction = Record<string, unknown> & { type: string };
/** Posts an admin action, reloads data on success. Resolves true when the server accepted it. */
export type Act = (body: AdminAction, ok: string) => Promise<boolean>;
