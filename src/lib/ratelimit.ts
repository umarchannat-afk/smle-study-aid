/**
 * Lightweight in-process token-bucket rate limits (single-instance beta). Buckets reset on restart; that is
 * acceptable because spending caps in lib/ai/jobs.ts are persistent and enforced independently.
 */
import { NextResponse } from "next/server";

/** [requests, per seconds]. Override one with RATE_LIMIT_<NAME>="requests/seconds", e.g. RATE_LIMIT_TUTOR="60/300". */
const DEFAULTS = { signup: [5, 3600], login: [10, 600], upload: [20, 3600], generate: [12, 3600], translate: [30, 3600], tutor: [40, 600], feedback: [20, 3600], email: [5, 3600], token: [30, 600] } as const;
export type LimitName = keyof typeof DEFAULTS;
type Bucket = { tokens: number; at: number };
const G = globalThis as unknown as { __smleRl?: Map<string, Bucket> };
const buckets = (G.__smleRl ??= new Map());

function limitFor(name: LimitName): [number, number] {
  const m = /^(\d+)\/(\d+)$/.exec(process.env[`RATE_LIMIT_${name.toUpperCase()}`] ?? "");
  return m ? [Number(m[1]), Number(m[2])] : [...DEFAULTS[name]];
}

/** Client address as seen by the platform proxy (Railway sets X-Forwarded-For). Used only as a rate-limit key. */
export function clientIp(req: Request) {
  return (req.headers.get("x-forwarded-for")?.split(",")[0] || req.headers.get("x-real-ip") || "local").trim().slice(0, 64);
}

export function take(name: LimitName, who: string, now = Date.now()): { ok: true } | { ok: false; retryAfter: number } {
  const [cap, per] = limitFor(name);
  const rate = cap / (per * 1000);
  const key = `${name}:${who}`;
  const b = buckets.get(key) ?? { tokens: cap, at: now };
  b.tokens = Math.min(cap, b.tokens + (now - b.at) * rate);
  b.at = now;
  buckets.set(key, b);
  if (buckets.size > 20_000) for (const [k, v] of buckets) if (v.tokens >= cap) buckets.delete(k);
  if (b.tokens < 1) return { ok: false, retryAfter: Math.max(1, Math.ceil((1 - b.tokens) / rate / 1000)) };
  b.tokens -= 1;
  return { ok: true };
}

/** 429 response when over the limit, otherwise null. Checks every key given (e.g. user id AND client address). */
export function limited(name: LimitName, ...who: string[]): NextResponse | null {
  for (const w of who) {
    const r = take(name, w);
    if (!r.ok) return NextResponse.json({ error: `Too many requests. Please wait ${r.retryAfter} seconds and try again.` }, { status: 429, headers: { "retry-after": String(r.retryAfter), "cache-control": "no-store" } });
  }
  return null;
}

export function resetRateLimits() { buckets.clear(); }
