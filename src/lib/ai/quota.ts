import "server-only";
/**
 * Persistent per-provider/per-model quota tracking and circuit breakers (.data/ai-quota.json), so a restart never
 * re-hits an exhausted daily allowance. Counts are this app's own (estimated) unless a provider reported them in
 * rate-limit headers or a 429 body (marked "provider").
 */
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "../paths";
import { MODELS, PROVIDER_META, type ProviderId } from "./registry";

export type QuotaEntry = {
  day: string;
  requests: number;
  inputTokens: number;
  outputTokens: number;
  cachedTokens: number;
  retries: number;
  errors: number;
  lastOkAt?: string;
  lastError?: { at: string; kind: string; message: string };
  /** limits learned from the provider (429 bodies / headers) override registry defaults */
  limits?: { rpd?: number; rpm?: number; tpm?: number; tpd?: number; source: "provider" };
  /** provider-reported remaining allowance (from rate-limit headers) */
  remaining?: { requests?: number; tokens?: number; resetRequestsAt?: number; resetTokensAt?: number; at: number };
  freeTierSeenAt?: string;
  /** set by "Try now": ask the provider although this app's own count says the day is used up */
  askAnyway?: boolean;
};
export type Down = { until: number; kind: string; reason: string; fp: string; model: string; provider: string; at: number };
/** keys: which API key (short hash) today's counts of a provider belong to */
type State = { entries: Record<string, QuotaEntry>; down: Record<string, Down>; keys?: Record<string, string> };
const FILE = path.join(DATA_DIR, "ai-quota.json");
const G = globalThis as unknown as { __smleQuota?: { state: State; timer?: ReturnType<typeof setTimeout>; window: Record<string, { t: number; n: number }[]> } };

function load(): NonNullable<typeof G.__smleQuota> {
  if (!G.__smleQuota) {
    let state: State = { entries: {}, down: {} };
    try {
      const raw = JSON.parse(fs.readFileSync(FILE, "utf8")) as Partial<State>;
      state = { entries: raw.entries ?? {}, down: raw.down ?? {}, keys: raw.keys };
    } catch {
      /* first run */
    }
    G.__smleQuota = { state, window: {} };
  }
  return G.__smleQuota;
}
function persist(now = false) {
  const q = load();
  const write = () => {
    q.timer = undefined;
    try {
      fs.mkdirSync(path.dirname(FILE), { recursive: true });
      const tmp = FILE + ".tmp";
      fs.writeFileSync(tmp, JSON.stringify(q.state));
      fs.renameSync(tmp, FILE);
    } catch {
      /* diagnostics only */
    }
  };
  if (now) {
    clearTimeout(q.timer);
    write();
  } else q.timer ??= setTimeout(write, 1000);
}

/** Day bucket for daily quotas: Gemini resets at midnight Pacific; others are tracked per UTC day (estimate). */
export function dayKey(provider: string, t = Date.now()) {
  if (PROVIDER_META[provider as ProviderId]?.dailyReset === "midnight-pacific") return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(new Date(t));
  return new Date(t).toISOString().slice(0, 10);
}
/** Next daily reset (ms epoch). Exact for midnight-Pacific providers; an estimate otherwise. */
export function nextReset(provider: string, t = Date.now()) {
  const today = dayKey(provider, t);
  let lo = t;
  let hi = t + 26 * 3600_000;
  while (hi - lo > 60_000) {
    const mid = Math.floor((lo + hi) / 2);
    if (dayKey(provider, mid) === today) lo = mid;
    else hi = mid;
  }
  return hi;
}
const k = (provider: string, model: string) => `${provider}|${model}`;
function entry(provider: string, model: string): QuotaEntry {
  const s = load().state;
  const day = dayKey(provider);
  const e = (s.entries[k(provider, model)] ??= { day, requests: 0, inputTokens: 0, outputTokens: 0, cachedTokens: 0, retries: 0, errors: 0 });
  if (e.day !== day) Object.assign(e, { day, requests: 0, inputTokens: 0, outputTokens: 0, cachedTokens: 0, retries: 0, errors: 0, askAnyway: undefined });
  return e;
}

/** With another API key the day's counts start again: the old key's allowance says nothing about the new one. */
export function useKey(provider: string, fp: string) {
  const s = load().state;
  const old = (s.keys ??= {})[provider];
  if (old === fp) return;
  s.keys[provider] = fp;
  if (old) for (const [key, e] of Object.entries(s.entries)) if (key.startsWith(`${provider}|`)) Object.assign(e, { requests: 0, inputTokens: 0, outputTokens: 0, cachedTokens: 0, retries: 0, errors: 0, limits: undefined, remaining: undefined, lastError: undefined });
  persist();
}

export function recordSuccess(provider: string, model: string, u: { inputTokens: number; outputTokens: number; cachedTokens?: number }) {
  const e = entry(provider, model);
  e.requests++;
  e.inputTokens += u.inputTokens;
  e.outputTokens += u.outputTokens;
  e.cachedTokens += u.cachedTokens ?? 0;
  e.lastOkAt = new Date().toISOString();
  persist();
}
export function recordFailure(provider: string, model: string, kind: string, message: string, countsAsRequest = true) {
  const e = entry(provider, model);
  if (countsAsRequest) e.requests++; // refused calls (429) are not counted: the provider does not count them either
  e.errors++;
  e.lastError = { at: new Date().toISOString(), kind, message: message.slice(0, 300) };
  persist();
}
export function recordRetry(provider: string, model: string) {
  entry(provider, model).retries++;
  persist();
}
export function learnLimits(provider: string, model: string, l: { rpd?: number; rpm?: number; tpm?: number; tpd?: number }) {
  const e = entry(provider, model);
  e.limits = { ...e.limits, ...Object.fromEntries(Object.entries(l).filter(([, v]) => Number.isFinite(v) && (v as number) > 0)), source: "provider" };
  persist();
}
export function markFreeTierSeen(provider: string, model: string) {
  entry(provider, model).freeTierSeenAt = new Date().toISOString();
  persist();
}

/** Parses reset values like "2m59.56s", "7.66s", "120ms" or plain seconds. */
function parseReset(v: string | null): number | undefined {
  if (!v) return undefined;
  if (/^\d+(\.\d+)?$/.test(v)) {
    const n = Number(v);
    return n > 1e12 ? n : n > 1e9 ? n * 1000 : Date.now() + n * 1000; // epoch ms, epoch s, or seconds
  }
  let ms = 0;
  for (const [, num, unit] of v.matchAll(/([\d.]+)(ms|h|m|s)/g)) ms += Number(num) * (unit === "h" ? 3600_000 : unit === "m" ? 60_000 : unit === "s" ? 1000 : 1);
  return ms ? Date.now() + ms : undefined;
}
/** Groq: x-ratelimit-*-requests = per day, *-tokens = per minute. OpenRouter: X-RateLimit-* on errors. */
export function observeHeaders(provider: string, model: string, h: Headers) {
  const lr = h.get("x-ratelimit-limit-requests") ?? h.get("x-ratelimit-limit");
  const rr = h.get("x-ratelimit-remaining-requests") ?? h.get("x-ratelimit-remaining");
  const lt = h.get("x-ratelimit-limit-tokens");
  const rt = h.get("x-ratelimit-remaining-tokens");
  if (!lr && !rr && !lt && !rt) return;
  const e = entry(provider, model);
  if (provider === "groq") {
    if (lr) e.limits = { ...e.limits, rpd: Number(lr), source: "provider" };
    if (lt) e.limits = { ...e.limits, tpm: Number(lt), source: "provider" };
  } else if (lr) e.limits = { ...e.limits, rpm: Number(lr), source: "provider" };
  e.remaining = {
    requests: rr != null ? Number(rr) : e.remaining?.requests,
    tokens: rt != null ? Number(rt) : e.remaining?.tokens,
    resetRequestsAt: parseReset(h.get("x-ratelimit-reset-requests") ?? h.get("x-ratelimit-reset")) ?? e.remaining?.resetRequestsAt,
    resetTokensAt: parseReset(h.get("x-ratelimit-reset-tokens")) ?? e.remaining?.resetTokensAt,
    at: Date.now(),
  };
  persist();
}

/** Daily limit for a model: provider-reported first, then the registry. */
export function dailyLimit(provider: string, model: string) {
  return entry(provider, model).limits?.rpd ?? MODELS[provider as ProviderId]?.find((m) => m.id === model)?.rpd;
}
export function tpmLimit(provider: string, model: string) {
  return entry(provider, model).limits?.tpm ?? MODELS[provider as ProviderId]?.find((m) => m.id === model)?.tpm;
}
/** Requests-per-minute limit for a model: provider-reported first, then the registry. */
export function rpmLimit(provider: string, model: string) {
  return entry(provider, model).limits?.rpm ?? MODELS[provider as ProviderId]?.find((m) => m.id === model)?.rpm;
}
/** The last answer today was an error and nothing worked since: prefer another model of the same kind. */
export function struggling(provider: string, model: string) {
  const e = entry(provider, model);
  const bad = e.lastError ? Date.parse(e.lastError.at) : 0;
  return bad > Date.now() - 6 * 3600_000 && bad > (e.lastOkAt ? Date.parse(e.lastOkAt) : 0);
}
/** True when this app knows the day's allowance is used up (no request is sent). */
export function exhausted(provider: string, model: string) {
  const e = entry(provider, model);
  const rpd = dailyLimit(provider, model);
  if (rpd && e.requests >= rpd && !e.askAnyway) return true;
  return e.remaining?.requests === 0 && (e.remaining.resetRequestsAt ?? 0) > Date.now();
}

/* ---------- tokens-per-minute pacing (in memory) ---------- */
/** Reserves tokens when a request starts; set `n` on the returned entry once the real count is known. */
export function reserveTokens(provider: string, model: string, n: number) {
  const row = { t: Date.now(), n };
  (load().window[k(provider, model)] ??= []).push(row);
  return row;
}
export function tokensLastMinute(provider: string, model: string) {
  const now = Date.now();
  const w = (load().window[k(provider, model)] = (load().window[k(provider, model)] ?? []).filter((x) => now - x.t < 60_000));
  return { used: w.reduce((a, x) => a + x.n, 0), oldest: w[0]?.t ?? now };
}

/* ---------- circuit breakers (persisted) ---------- */
export function markDown(key: string, d: Omit<Down, "at">) {
  load().state.down[key] = { ...d, at: Date.now(), until: Math.min(d.until, Date.now() + 24 * 3600_000) };
  if (d.kind === "no_credits" && d.model !== "*") entry(d.provider, d.model).askAnyway = undefined;
  persist(true);
}
export function downFor(key: string): Down | undefined {
  const d = load().state.down[key];
  if (!d) return undefined;
  if (d.until <= Date.now()) {
    delete load().state.down[key];
    persist();
    return undefined;
  }
  return d;
}
export function clearDown(prefix = "") {
  const s = load().state;
  for (const key of Object.keys(s.down)) if (key.startsWith(prefix)) delete s.down[key];
  persist(true);
}
/** "Try now": resting models are asked again, and a used-up count is checked with the provider once more. */
export function tryAgainNow() {
  for (const e of Object.values(load().state.entries)) e.askAnyway = true;
  clearDown();
}
export function activeDowns(): Down[] {
  return Object.keys(load().state.down).map(downFor).filter((d): d is Down => !!d);
}
export function quotaSnapshot() {
  const s = load().state;
  return Object.entries(s.entries).map(([key, e]) => {
    const [provider, ...rest] = key.split("|");
    const model = rest.join("|");
    const cur = entry(provider, model);
    const rpd = dailyLimit(provider, model);
    const about = rpd ? undefined : MODELS[provider as ProviderId]?.find((m) => m.id === model)?.rpdAbout;
    return { provider, model, ...cur, rpd, rpdAbout: about, rpdSource: cur.limits?.rpd ? "provider" : rpd ? "registry" : undefined, remainingToday: rpd ? Math.max(0, rpd - cur.requests) : cur.remaining?.requests, resetAt: new Date(nextReset(provider)).toISOString(), resetEstimated: PROVIDER_META[provider as ProviderId]?.dailyReset !== "midnight-pacific" };
  });
}
/** Test hook. */
export function resetQuotaForTests() {
  G.__smleQuota = { state: { entries: {}, down: {} }, window: {} };
}
