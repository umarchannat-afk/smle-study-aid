import type { Feature, PlanConfig, PlanId } from "@/config/plans";
import type { Feedback, Invoice, Report, Subscription, UsageEvent } from "@/lib/db/store";
import type { BetaConfig } from "@/lib/beta";
import type { AiAnalytics, JobRow } from "@/lib/ai/analytics";

/** Shape of GET /api/admin/config (type-only imports; nothing server-side reaches the client bundle). */
export type AdminData = {
  plans: Record<PlanId, PlanConfig>;
  featureFlags: Partial<Record<Feature, boolean>>;
  features: Feature[];
  users: {
    id: string; email: string; name: string; role: string; demo: boolean; betaAccess: "granted" | "revoked" | null; createdAt: string; sub: Subscription | null;
    emailVerified: boolean; humanVerified: boolean; genAllowance: number | null; planAllowance: number | null; generationsThisMonth: number;
    trial: { eligible: boolean; reason: string | null; claimed: boolean; lectures: number; completed: number; remaining: number } | null;
    spendUsd: number; history: JobRow[];
  }[];
  invites: { email: string; createdAt: string; by: string }[];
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
  analytics: AiAnalytics;
  beta: {
    owner: boolean;
    config: BetaConfig;
    defaults: BetaConfig;
    ceilingUsd: number;
    hardCaps: { monthlyUsd: number; jobUsd: number };
    stats: {
      students: number; participants: number; activeParticipants: number; claimed: number; completed: number;
      jobs: { done: number; incomplete: number; failed: number; running: number; canceled: number };
      trialSpendUsd: number; remainingBetaUsd: number; totalSpendUsd: number; monthSpendUsd: number;
      providerFailures: number; rateLimitErrors: number; recentErrors: { at: string; error: string; provider: string | null }[];
    };
    lectures: { id: string; lectureId: string; email: string; status: string; trial: boolean; costUsd: number; tokens: number; model: string; createdAt: string }[];
    participants: { userId: string; email: string; claimedAt: string; lectures: number; completed: number; spendUsd: number; access: string | null }[];
  };
  feedback: (Feedback & { email: string })[];
};

export type AdminAction = Record<string, unknown> & { type: string };
/** Posts an admin action, reloads data on success. Resolves true when the server accepted it. */
export type Act = (body: AdminAction, ok: string) => Promise<boolean>;
