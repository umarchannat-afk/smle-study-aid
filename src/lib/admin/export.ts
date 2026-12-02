/**
 * Non-sensitive business metrics as CSV. Never includes emails, names, password hashes, tokens, IPs, feedback text,
 * lecture titles or lecture content. Students appear only as a pseudonymous reference (hash of the internal id).
 */
import crypto from "node:crypto";
import type { DB } from "../db/store";
import type { Job } from "../ai/jobs";
import { aiAnalytics, jobRow } from "../ai/analytics";

export const EXPORT_KINDS = ["summary", "daily", "jobs", "students"] as const;
export type ExportKind = (typeof EXPORT_KINDS)[number];

const ref = (id: string) => "s-" + crypto.createHash("sha256").update(id).digest("hex").slice(0, 10);
function cell(v: unknown) {
  let s = v == null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s; // spreadsheet formula injection guard
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
export const toCsv = (rows: Record<string, unknown>[], cols: string[]) => [cols.join(","), ...rows.map((r) => cols.map((c) => cell(r[c])).join(","))].join("\r\n") + "\r\n";

export function exportCsv(kind: ExportKind, db: DB, jobs: Job[], opts: { monthlyBudgetUsd: number; jobBudgetUsd: number; betaRemainingUsd: number }, now = new Date()): string {
  const real = db.users.filter((u) => !u.demo);
  if (kind === "daily") {
    const a = aiAnalytics(db, jobs, opts, now);
    return toCsv(a.daily, ["day", "calls", "usd", "generationUsd", "tutorUsd"]);
  }
  if (kind === "jobs") {
    const rows = jobs.map((j) => jobRow(j, db.usage)).map((r) => ({ ...r, student: ref(r.userId), failedSections: r.failedSections.join(" ") }));
    return toCsv(rows, ["createdAt", "finishedAt", "student", "status", "mode", "trial", "models", "calls", "inputTokens", "outputTokens", "tokenSource", "costUsd", "costSource", "durationMs", "sectionsOk", "sectionsFailed", "failedSections", "runs", "retries"]);
  }
  if (kind === "students") {
    const rows = real.filter((u) => !u.owner).map((u) => {
      const sub = db.subscriptions.find((s) => s.userId === u.id);
      const claim = (db.trials ?? []).find((c) => c.userId === u.id);
      const mine = jobs.filter((j) => j.userId === u.id);
      return {
        student: ref(u.id), joinedMonth: u.createdAt.slice(0, 7), plan: sub?.plan ?? "none", status: sub?.status ?? "none", periodEnd: sub?.currentPeriodEnd?.slice(0, 10) ?? "",
        emailVerified: !!u.emailVerifiedAt, betaAccess: u.betaAccess ?? "", trialClaimed: !!claim, trialCompleted: claim?.completed.length ?? 0,
        generations: mine.length, completedPacks: mine.filter((j) => j.status === "done").length,
        estSpendUsd: Math.round(db.usage.filter((x) => x.userId === u.id).reduce((a, x) => a + x.costUsd, 0) * 10000) / 10000,
      };
    });
    return toCsv(rows, ["student", "joinedMonth", "plan", "status", "periodEnd", "emailVerified", "betaAccess", "trialClaimed", "trialCompleted", "generations", "completedPacks", "estSpendUsd"]);
  }
  const a = aiAnalytics(db, jobs, opts, now);
  const students = real.filter((u) => !u.owner);
  const metrics: [string, unknown][] = [
    ["generatedAt", now.toISOString()],
    ["students", students.length],
    ["emailVerifiedStudents", students.filter((u) => u.emailVerifiedAt).length],
    ["paidOrGrantedPlans", db.subscriptions.filter((s) => s.plan !== "none" && students.some((u) => u.id === s.userId)).length],
    ["trialParticipants", (db.trials ?? []).length],
    ["trialPacksCompleted", (db.trials ?? []).reduce((n, c) => n + c.completed.length, 0)],
    ["jobs", a.totals.jobs], ["completedPacks", a.totals.completedPacks], ["failedJobs", a.totals.failedJobs], ["incompleteJobs", a.totals.incompleteJobs],
    ["sectionsOk", a.totals.sectionsOk], ["sectionsFailed", a.totals.sectionsFailed], ["retries", a.totals.retries],
    ["providerFailures", a.totals.providerFailures], ["rateLimitErrors", a.totals.rateLimitErrors],
    ["estMonthSpendUsd", a.budget.monthSpendUsd], ["monthlyBudgetUsd", a.budget.monthlyUsd], ["estRemainingMonthlyUsd", a.budget.remainingMonthlyUsd],
    ["estBetaRemainingUsd", a.budget.betaRemainingUsd], ["estAllTimeUsd", a.totals.allTimeUsd],
    ["estAvgCostPerCompletedPackUsd", a.totals.avgCostPerCompletedPackUsd ?? ""], ["avgPackDurationMs", a.totals.avgDurationMs == null ? "" : Math.round(a.totals.avgDurationMs)],
    ["feedbackOpen", (db.feedback ?? []).filter((f) => f.status === "open").length], ["feedbackResolved", (db.feedback ?? []).filter((f) => f.status === "resolved").length],
    ["note", "USD figures are estimates (tokens x price table), not provider billing"],
  ];
  return toCsv(metrics.map(([metric, value]) => ({ metric, value })), ["metric", "value"]);
}
