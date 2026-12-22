/**
 * Spending safeguard shared by EVERY AI entry point (generation, tutor, translation, simulator, Saudi Lens, OSCE).
 * Checked in getProvider() and again before each generation or translation batch, so no feature can run past the budget.
 */
import "server-only";
import { readDB, type DB } from "./db/store";

/** Emergency stop: AI_PAUSED=true in the server environment stops every AI call. */
export const aiPaused = () => process.env.AI_PAUSED === "true";
export const monthlyBudgetUsd = () => Number(process.env.AI_MONTHLY_BUDGET_USD ?? "25");

/** Estimated AI spend recorded this calendar month (UTC), all users and purposes. */
export function monthSpendUsd(db: DB = readDB(), now = new Date()) {
  const m = now.toISOString().slice(0, 7);
  return db.usage.filter((u) => u.createdAt.startsWith(m)).reduce((a, u) => a + u.costUsd, 0);
}

/** Why no model call may be made right now, or null. Free models cost $0 and never use up the budget. */
export function aiSpendBlock(db: DB = readDB()): string | null {
  if (aiPaused()) return "AI is paused by the administrator.";
  const budget = monthlyBudgetUsd();
  const spent = monthSpendUsd(db);
  return spent > 0 && spent >= budget ? `Monthly AI budget of $${budget} reached.` : null;
}
