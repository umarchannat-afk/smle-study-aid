/**
 * Provider-independent billing (spec V2 §10).
 * Only the MOCK provider is implemented end-to-end. It never charges money, never sees card
 * data and labels every invoice "demo". Real providers (Moyasar for mada/Apple Pay, Stripe)
 * are declared but refuse to run until credentials + approvals exist.
 */
import "server-only";
import { mutate, newId, readDB, effectivePlans, type Subscription } from "../db/store";
import type { PlanId } from "@/config/plans";

export type CheckoutResult = { ok: true; demo: boolean; invoiceId?: string; message: string } | { ok: false; error: string; status: number };

export interface BillingProvider {
  id: "mock" | "moyasar" | "stripe";
  chargesRealMoney: boolean;
  checkout(userId: string, plan: PlanId, discountCode?: string): Promise<CheckoutResult>;
}

const PERIOD_DAYS = 30;
const addDays = (d: number) => new Date(Date.now() + d * 864e5).toISOString();

function priceFor(plan: PlanId, code?: string) {
  const db = readDB();
  const p = effectivePlans(db)[plan];
  if (p.priceUsd == null) return null;
  const disc = code ? db.discounts.find((d) => d.active && d.code.toUpperCase() === code.toUpperCase()) : undefined;
  return { amount: Math.round(p.priceUsd * (1 - (disc?.percentOff ?? 0) / 100) * 100) / 100, discount: disc?.code };
}

export const MockProvider: BillingProvider = {
  id: "mock",
  chargesRealMoney: false,
  async checkout(userId, plan, code) {
    const plans = effectivePlans();
    const cfg = plans[plan];
    if (plan === "none") return { ok: false, error: "Invalid plan", status: 400 };
    if (!cfg.available || cfg.priceUsd == null) return { ok: false, error: `${cfg.name} is not available yet — join the waitlist.`, status: 409 };
    const price = priceFor(plan, code)!;
    const invoiceId = newId("inv");
    mutate((db) => {
      const now = new Date().toISOString();
      const sub: Subscription = { userId, plan, status: "active", provider: "mock", currentPeriodEnd: cfg.billing === "one-time" ? undefined : addDays(PERIOD_DAYS), cancelAtPeriodEnd: false, updatedAt: now };
      db.subscriptions = [...db.subscriptions.filter((s) => s.userId !== userId), sub];
      db.invoices.push({ id: invoiceId, userId, plan, amountUsd: price.amount, status: "paid-demo", createdAt: now, note: `DEMONSTRATION ONLY — no money was charged${price.discount ? ` (code ${price.discount})` : ""}` });
    });
    return { ok: true, demo: true, invoiceId, message: `Demo subscription to ${cfg.name} activated. No money was charged.` };
  },
};

const Disabled = (id: "moyasar" | "stripe" | "mock"): BillingProvider => ({
  id,
  chargesRealMoney: id !== "mock",
  async checkout() {
    return { ok: false, error: id === "mock" ? "Payments are not available yet. Demonstration billing is disabled on this server." : `${id} payments are disabled until merchant credentials, legal terms and provider approval are configured.`, status: 503 };
  },
});

/** Demo billing grants plans without payment: allowed only outside production, or when explicitly enabled for a demo. */
export const MOCK_BILLING_PHRASE = "grant-free-demo-plans-on-this-server";
/** Production needs the exact phrase (not just "true") so demo billing cannot be switched on by accident. */
export const mockBillingAllowed = () => process.env.NODE_ENV !== "production" || process.env.ALLOW_MOCK_BILLING === MOCK_BILLING_PHRASE;

export function provider(): BillingProvider {
  const p = process.env.BILLING_PROVIDER ?? "mock";
  if (p === "moyasar") return Disabled("moyasar");
  if (p === "stripe") return Disabled("stripe");
  // the mock provider activates plans without payment: never in production unless explicitly allowed for a demo
  if (!mockBillingAllowed()) return Disabled("mock");
  return MockProvider;
}

/* lifecycle operations — used by routes, webhooks and the admin dashboard */
export function setSubscription(userId: string, patch: Partial<Subscription>) {
  mutate((db) => {
    const cur = db.subscriptions.find((s) => s.userId === userId) ?? { userId, plan: "none" as PlanId, status: "none" as const, provider: "mock" as const, updatedAt: "" };
    const next = { ...cur, ...patch, updatedAt: new Date().toISOString() };
    db.subscriptions = [...db.subscriptions.filter((s) => s.userId !== userId), next];
  });
}

export function cancelAtPeriodEnd(userId: string) {
  setSubscription(userId, { status: "canceled", cancelAtPeriodEnd: true });
}
export function resume(userId: string) {
  setSubscription(userId, { status: "active", cancelAtPeriodEnd: false });
}
export function changePlan(userId: string, plan: PlanId) {
  setSubscription(userId, { plan, status: plan === "none" ? "none" : "active", cancelAtPeriodEnd: false, currentPeriodEnd: plan === "none" ? undefined : addDays(PERIOD_DAYS) });
}
export function expire(userId: string) {
  setSubscription(userId, { status: "expired", currentPeriodEnd: new Date(Date.now() - 1000).toISOString() });
}
export function paymentFailed(userId: string) {
  setSubscription(userId, { status: "past_due" });
  mutate((db) => db.invoices.push({ id: newId("inv"), userId, plan: db.subscriptions.find((s) => s.userId === userId)?.plan ?? "none", amountUsd: 0, status: "failed-demo", createdAt: new Date().toISOString(), note: "DEMONSTRATION — simulated failed renewal" }));
}
export function renew(userId: string) {
  setSubscription(userId, { status: "active", currentPeriodEnd: addDays(PERIOD_DAYS) });
}
