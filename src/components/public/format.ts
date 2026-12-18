import type { PlanConfig } from "@/config/plans";

/** "$10", "$9.50" — always one string so it renders as a single text node. */
export function formatUsd(n: number) {
  return Number.isInteger(n) ? `$${n}` : `$${n.toFixed(2)}`;
}

export function formatStorage(mb: number) {
  if (mb >= 1024) {
    const gb = mb / 1024;
    return `${Number.isInteger(gb) ? gb : gb.toFixed(1)} GB`;
  }
  return `${mb} MB`;
}

export function billingLabel(p: PlanConfig) {
  if (p.billing === "monthly") return "Billed monthly";
  if (p.billing === "one-time") return "One-time payment";
  return "Free";
}

export function priceSuffix(p: PlanConfig) {
  return p.billing === "monthly" ? "/month" : p.billing === "one-time" ? "one-time" : "";
}

/** Lifetime (or any plan) is purchasable only when a price is set AND it's marked available. */
export function purchasable(p: PlanConfig) {
  return p.available && p.priceUsd != null;
}

export function formatDate(iso?: string | null) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

/** Only allow same-origin relative redirects. */
export function safeNext(next: string | undefined | null, fallback = "/dashboard") {
  if (!next || typeof next !== "string") return fallback;
  // only same-origin paths: no scheme, no protocol-relative "//", no backslashes or control characters
  if (!next.startsWith("/") || /[\u0000-\u001f\u007f\\]/.test(next)) return fallback;
  try {
    const u = new URL(next, "http://same.origin");
    if (u.origin !== "http://same.origin") return fallback;
    return u.pathname + u.search + u.hash;
  } catch {
    return fallback;
  }
}
