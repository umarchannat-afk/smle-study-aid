/**
 * The single AI provider layer used by every AI feature. Server-only: keys never reach the browser.
 * - Hosted providers (gemini, openai, groq, openrouter): OpenAI-compatible Chat Completions, streamed (SSE).
 * - Ollama (offline fallback): native /api/chat, streamed (NDJSON), so its context size can be set.
 * Every call is streamed through a watchdog (idle timeout), a hard total timeout, a shared concurrency
 * pool (AI_CONCURRENCY) and a requests-per-minute limiter (AI_MAX_RPM); transient failures are retried
 * at most twice with backoff, permanent ones (bad key, no credits, unknown model) fail immediately.
 */
import "server-only";
import { aiSpendBlock, generationPaused } from "../beta";
import crypto from "node:crypto";
import { cloudConfig, cloudConfigs, CLOUD_PROVIDERS, eligibility, getAIConfig, isFreeModel, providerConfigured, providerKeyUrl, type AIConfig, type CloudProvider, type ProviderName } from "./config";
import { MODELS, modelInfo, PROVIDER_META, type ProviderId } from "./registry";
import { getAISettings } from "./settings";
import { activeDowns, clearDown, dailyLimit, downFor, exhausted, learnLimits, markDown, markFreeTierSeen, observeHeaders, quotaSnapshot, recordFailure, recordRetry, recordSuccess, tokensLastMinute, tpmLimit } from "./quota";

export type Usage = { inputTokens: number; outputTokens: number; cacheReadTokens: number; cacheWriteTokens: number; model: string; /** provider that answered (a local fallback is always free) */ provider?: string; /** true when both token counts came from the provider's usage report (false = estimated from text length) */ reported?: boolean };
export type CompleteOpts = {
  system: string;
  content: string | Array<{ type: "text"; text: string } | { type: "image"; source: { type: "base64"; media_type: "image/jpeg" | "image/png" | "image/webp"; data: string } }>;
  maxTokens: number;
  /** JSON Schema for structured output (json_schema where supported, JSON mode otherwise) */
  schema?: Record<string, unknown>;
  effort?: "low" | "medium" | "high";
  purpose: "generation" | "tutor";
  /** use the quality model (escalation after a failed validation) */
  quality?: boolean;
};
export type CompleteResult = { text: string; usage: Usage; stop: string; ms: number };
export interface AIProvider { name: string; model: string; complete(o: CompleteOpts): Promise<CompleteResult> }

export type AIErrorKind = "missing_key" | "invalid_key" | "forbidden" | "payment_required" | "account_unavailable" | "no_credits" | "too_large" | "model_unavailable" | "rate_limited" | "server" | "timeout" | "stalled" | "network" | "bad_request";
/** Errors that mean the whole key/account cannot be used right now (skip the provider, never retry). */
const PROVIDER_WIDE: AIErrorKind[] = ["missing_key", "invalid_key", "forbidden", "payment_required", "account_unavailable"];
export class AIError extends Error {
  constructor(public kind: AIErrorKind, message: string, public retryAfterMs?: number) {
    super(message);
  }
  get transient() {
    return this.kind === "rate_limited" || this.kind === "server" || this.kind === "timeout" || this.kind === "stalled" || this.kind === "network";
  }
}

/* ------------------------------ cost (estimates) ------------------------------ */
const PRICING: Record<string, { input: number; output: number }> = { "gpt-4.1-mini": { input: 0.4, output: 1.6 }, "gpt-4.1": { input: 2, output: 8 } };
const localModel = (m: string) => m === (process.env.OLLAMA_MODEL || "qwen2.5:7b") || m === (process.env.OLLAMA_VISION_MODEL || "qwen2.5vl:7b");
export function costUsd(u: Usage) {
  const c = getAIConfig();
  if (u.provider === "ollama" || localModel(u.model) || isFreeModel((u.provider as ProviderName) ?? c.provider, u.model) || u.model === "mock-model") return 0;
  const p = PRICING[u.model] ?? { input: 5, output: 25 };
  return (u.inputTokens * p.input + u.outputTokens * p.output) / 1e6;
}
/** How a cost figure was obtained. Every figure is an estimate (tokens x price table); none is read from provider billing. */
export function costBasis(u: Pick<Usage, "model" | "provider">): "free" | "price-table" | "default-price" {
  const c = getAIConfig();
  if (u.provider === "ollama" || localModel(u.model) || isFreeModel((u.provider as ProviderName) ?? c.provider, u.model) || u.model === "mock-model") return "free";
  return PRICING[u.model] ? "price-table" : "default-price";
}
export function estimateCostUsd(model: string, inputTokens: number, outputTokens: number) {
  const c = getAIConfig();
  if (localModel(model) || isFreeModel(c.provider, model) || model === "mock-model") return 0;
  const p = PRICING[model] ?? { input: 5, output: 25 };
  return (inputTokens * p.input * 1.5 + outputTokens * p.output) / 1e6;
}

/* ------------------------------ shared pool + rate limiter ------------------------------ */
type Pool = { active: number; waiters: (() => void)[] };
const G = globalThis as unknown as { __smleAi2?: { pools: Record<string, Pool>; starts: Record<string, number[]>; caps: Record<string, Set<string>> } };
const P = (G.__smleAi2 ??= { pools: {}, starts: {}, caps: {} });
/** Shared pool per provider: hosted calls share AI_CONCURRENCY slots, Ollama runs one call at a time. */
async function acquire(name: string, limit: number) {
  const pool = (P.pools[name] ??= { active: 0, waiters: [] });
  while (pool.active >= limit) await new Promise<void>((r) => pool.waiters.push(r));
  pool.active++;
}
function release(name: string) {
  const pool = P.pools[name];
  if (!pool) return;
  pool.active = Math.max(0, pool.active - 1);
  pool.waiters.shift()?.();
}
/** Requests-per-minute limiter per provider+model; generation leaves 2 requests/minute free for the interactive tutor. */
async function rateLimit(model: string, rpm: number, purpose: "generation" | "tutor" = "generation") {
  if (!rpm) return;
  const limit = purpose === "generation" && rpm >= 10 ? rpm - 2 : rpm;
  for (;;) {
    const now = Date.now();
    const starts = (P.starts[model] = (P.starts[model] ?? []).filter((t) => now - t < 60_000));
    if (starts.length < limit) {
      starts.push(now);
      return;
    }
    await new Promise((r) => setTimeout(r, 60_000 - (now - starts[0]) + 50));
  }
}
/** Unsupported optional parameters discovered at runtime per provider+model (e.g. json_schema, reasoning_effort). */
const dropped = (k: string) => (P.caps[k] ??= new Set());

/* ------------------------------ streaming with watchdog ------------------------------ */
async function streamLines(res: Response, idleMs: number, ctl: AbortController, onLine: (line: string) => void) {
  const reader = res.body!.getReader();
  const dec = new TextDecoder();
  let buf = "";
  let idle: ReturnType<typeof setTimeout> | undefined;
  let stalled = false;
  const arm = () => {
    clearTimeout(idle);
    idle = setTimeout(() => { stalled = true; ctl.abort(); }, idleMs);
  };
  arm();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      arm();
      buf += dec.decode(value, { stream: true });
      const lines = buf.split("\n");
      buf = lines.pop() ?? "";
      for (const l of lines) if (l.trim()) onLine(l.trim());
    }
    if (buf.trim()) onLine(buf.trim());
  } catch (e) {
    if (stalled) throw new AIError("stalled", `No output from the model for ${Math.round(idleMs / 1000)} s — aborted.`);
    throw e;
  } finally {
    clearTimeout(idle);
  }
}

function classify(status: number, detail: string, retryAfter: string | null, provider: string, raw = detail): AIError {
  const all = `${detail} ${raw}`;
  const hinted = /retry in ([\d.]+)\s*s/i.exec(all)?.[1] ?? /"retryDelay":\s*"([\d.]+)s"/.exec(all)?.[1] ?? /try again in ([\d.]+)s/i.exec(all)?.[1];
  const secs = retryAfter ? Number(retryAfter) : hinted ? Number(hinted) : NaN;
  const ra = Number.isFinite(secs) ? Math.min(30_000, Math.ceil(secs * 1000) + 250) : undefined;
  const d = detail.slice(0, 300);
  if (status === 401 || /API_KEY_INVALID|API key not valid|invalid api key|incorrect api key/i.test(all)) return new AIError("invalid_key", `The ${provider} API key was rejected (${status}). Check the key in .env.local.${d ? ` ${d}` : ""}`);
  if (status === 402 || /insufficient.*(quota|credit|balance)|out of credits|requires? more credits|payment required/i.test(all)) return new AIError("payment_required", `${provider} asks for payment or credits (${status}). Nothing is purchased; this provider is skipped. ${d}`);
  if (status === 403) return new AIError("forbidden", `${provider} refused access (403) — the key may lack access to this model or region. ${d}`);
  if (status === 413 || /request too large|reduce the length|maximum context length|too many tokens/i.test(all)) return new AIError("too_large", `Request too large for ${provider}'s limits (${status}). ${d}`);
  if (status === 429) {
    // free-tier quotas: per-minute limits clear within seconds; a per-day limit is used up until it resets
    if (/PerDay|per day|daily|tokens per day|\(TPD\)|\(RPD\)/i.test(all)) return new AIError("no_credits", `The daily free ${provider} allowance for this model is used up (429). ${d}`, Number.isFinite(secs) ? secs * 1000 : undefined);
    return new AIError("rate_limited", `Rate limited by ${provider} (429): ${d}`, ra);
  }
  if (status === 400 && /FAILED_PRECONDITION|enable billing|location is not supported|free tier is not available|not available in your (country|region)/i.test(all)) return new AIError("account_unavailable", `${provider} cannot serve this account or region on the free tier (400). ${d}`);
  if (status === 404) return new AIError("model_unavailable", `Model or endpoint not available on ${provider} (404): ${d}`);
  if (status >= 500) return new AIError("server", `${provider} server error (${status}): ${d}`, ra);
  return new AIError("bad_request", `${provider} rejected the request (${status}): ${d}`);
}
/** Learn provider-reported free-tier limits from a 429 body (e.g. Gemini quotaId ...PerDay...-FreeTier, quotaValue 20). */
function learnFromBody(provider: string, model: string, raw: string) {
  if (/FreeTier/.test(raw)) markFreeTierSeen(provider, model);
  for (const m of raw.matchAll(/"quotaId":\s*"([^"]+)"[^}]*?"quotaValue":\s*"(\d+)"/g)) {
    if (/PerDay/.test(m[1])) learnLimits(provider, model, { rpd: Number(m[2]) });
    else if (/PerMinute/.test(m[1]) && /Request/.test(m[1])) learnLimits(provider, model, { rpm: Number(m[2]) });
  }
}
/** Identifies the key/endpoint in use, so a fixed key immediately re-enables the hosted provider. */
const fingerprint = (c: AIConfig) => crypto.createHash("sha256").update(`${c.provider}|${c.baseUrl}|${c.key}`).digest("hex").slice(0, 12);
function toOpenAIContent(content: CompleteOpts["content"]) {
  if (typeof content === "string") return content;
  return content.map((b) => (b.type === "text" ? { type: "text", text: b.text } : { type: "image_url", image_url: { url: `data:${b.source.media_type};base64,${b.source.data}` } }));
}
/** Remove JSON-Schema keywords that OpenAI-compatible gateways commonly reject. */
function portableSchema(s: unknown): unknown {
  if (Array.isArray(s)) return s.map(portableSchema);
  if (!s || typeof s !== "object") return s;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(s as Record<string, unknown>)) {
    if (k === "$schema" || k === "default" || k === "additionalProperties" || k === "pattern" || k === "format") continue;
    out[k] = portableSchema(v);
  }
  return out;
}

async function openAICall(cfg: AIConfig, model: string, o: CompleteOpts): Promise<CompleteResult> {
  const capKey = `${cfg.provider}:${model}`;
  const caps = dropped(capKey);
  // a rejected schema falls back to JSON mode for THIS request only — later requests still get schema enforcement
  const once = new Set<string>();
  for (let variant = 0; variant < 5; variant++) {
    // Groq does not support streaming together with structured outputs
    const stream = !(cfg.provider === "groq" && o.schema);
    const body: Record<string, unknown> = {
      model,
      messages: [{ role: "system", content: o.system }, { role: "user", content: toOpenAIContent(o.content) }],
      stream,
      temperature: 0.2,
      [caps.has("max_tokens") ? "max_completion_tokens" : "max_tokens"]: Math.min(o.maxTokens, cfg.maxOutputTokens),
    };
    if (stream && !caps.has("stream_options")) body.stream_options = { include_usage: true };
    // zero-cost guarantee enforced by OpenRouter itself: refuse any route that is not free (never dropped)
    if (cfg.provider === "openrouter") body.provider = { max_price: { prompt: 0, completion: 0, request: 0, image: 0 }, allow_fallbacks: true };
    if (cfg.reasoningEffort && !caps.has("reasoning_effort")) body.reasoning_effort = caps.has("reasoning_minimal") && cfg.reasoningEffort === "minimal" ? "low" : cfg.reasoningEffort;
    if (o.schema && !once.has("json_schema")) body.response_format = { type: "json_schema", json_schema: { name: "result", schema: portableSchema(o.schema) } };
    else if (o.schema && !once.has("json_object")) body.response_format = { type: "json_object" };

    const ctl = new AbortController();
    const total = setTimeout(() => ctl.abort(), cfg.callTimeoutMs);
    const started = Date.now();
    let res: Response;
    try {
      res = await fetch(`${cfg.baseUrl}/chat/completions`, { method: "POST", headers: { authorization: `Bearer ${cfg.key}`, "content-type": "application/json" }, body: JSON.stringify(body), signal: ctl.signal });
    } catch (e) {
      clearTimeout(total);
      if (ctl.signal.aborted) throw new AIError("timeout", `No response from ${cfg.provider} within ${Math.round(cfg.callTimeoutMs / 1000)} s.`);
      throw new AIError("network", `Cannot reach ${cfg.provider} (${(e as Error).message}).`);
    }
    observeHeaders(cfg.provider, model, res.headers);
    if (!res.ok) {
      clearTimeout(total);
      const raw = await res.text().catch(() => "");
      learnFromBody(cfg.provider, model, raw);
      let detail = raw;
      try {
        const j = JSON.parse(raw);
        detail = (Array.isArray(j) ? j[0] : j)?.error?.message ?? raw;
      } catch { /* not JSON */ }
      // discover unsupported optional parameters once, then retry without them (not counted as a retry)
      if (res.status === 400) {
        const d = detail.toLowerCase();
        const schemaErr = body.response_format && /response_format|json_schema|schema/.test(d);
        if (schemaErr) {
          const drop = once.has("json_schema") ? "json_object" : "json_schema";
          if (!once.has(drop)) {
            once.add(drop);
            console.warn(`[ai] ${cfg.provider}/${model} rejected the ${drop === "json_schema" ? "JSON schema" : "JSON mode"} for one request (${d.slice(0, 140)}); retrying this request without it.`);
            continue;
          }
        }
        const unsupported = schemaErr ? null
          : body.reasoning_effort && /reasoning|thinking/.test(d) ? (body.reasoning_effort === "minimal" && !caps.has("reasoning_minimal") ? "reasoning_minimal" : "reasoning_effort")
          : body.stream_options && /stream_options/.test(d) ? "stream_options"
          : /max_tokens/.test(d) ? "max_tokens" : null;
        if (unsupported && !caps.has(unsupported)) { caps.add(unsupported); continue; }
      }
      throw classify(res.status, detail, res.headers.get("retry-after"), cfg.provider, raw);
    }
    let text = "";
    let stop = "unknown";
    let usage: { prompt_tokens?: number; completion_tokens?: number; prompt_tokens_details?: { cached_tokens?: number } } = { prompt_tokens: 0, completion_tokens: 0 };
    let usedModel = model;
    if (!stream) {
      try {
        const j = (await res.json()) as { model?: string; usage?: typeof usage; choices?: { message?: { content?: string }; finish_reason?: string }[] };
        text = j.choices?.[0]?.message?.content ?? "";
        stop = j.choices?.[0]?.finish_reason ?? "unknown";
        usage = j.usage ?? usage;
        usedModel = j.model ?? model;
      } catch (e) {
        if (ctl.signal.aborted) throw new AIError("timeout", `${cfg.provider} did not finish within ${Math.round(cfg.callTimeoutMs / 1000)} s.`);
        throw new AIError("network", `Connection to ${cfg.provider} dropped (${(e as Error).message}).`);
      } finally {
        clearTimeout(total);
      }
      return { text, stop, ms: Date.now() - started, usage: { model: usedModel, provider: cfg.provider, inputTokens: usage.prompt_tokens ?? 0, outputTokens: usage.completion_tokens ?? Math.ceil(text.length / 4), cacheReadTokens: usage.prompt_tokens_details?.cached_tokens ?? 0, cacheWriteTokens: 0, reported: usage.prompt_tokens != null && usage.completion_tokens != null } };
    }
    try {
      await streamLines(res, cfg.idleTimeoutMs, ctl, (line) => {
        if (!line.startsWith("data:")) return;
        const data = line.slice(5).trim();
        if (data === "[DONE]") return;
        try {
          const j = JSON.parse(data);
          if (j.error) throw classify(Number(j.error.code) || 500, String(j.error.message ?? ""), null, cfg.provider);
          const c = j.choices?.[0];
          if (c?.delta?.content) text += c.delta.content;
          if (c?.finish_reason) stop = c.finish_reason;
          if (j.usage) usage = j.usage;
          if (j.model) usedModel = j.model;
        } catch (e) {
          if (e instanceof AIError) throw e;
        }
      });
    } catch (e) {
      if (e instanceof AIError) throw e;
      if (ctl.signal.aborted) throw new AIError("timeout", `${cfg.provider} did not finish within ${Math.round(cfg.callTimeoutMs / 1000)} s.`);
      throw new AIError("network", `Connection to ${cfg.provider} dropped (${(e as Error).message}).`);
    } finally {
      clearTimeout(total);
    }
    return { text, stop, ms: Date.now() - started, usage: { model: usedModel, provider: cfg.provider, inputTokens: usage.prompt_tokens ?? 0, outputTokens: usage.completion_tokens ?? Math.ceil(text.length / 4), cacheReadTokens: usage.prompt_tokens_details?.cached_tokens ?? 0, cacheWriteTokens: 0, reported: usage.prompt_tokens != null && usage.completion_tokens != null } };
  }
  throw new AIError("bad_request", `${cfg.provider} rejected every request variant for model ${model}.`);
}

async function ollamaCall(cfg: AIConfig, model: string, o: CompleteOpts): Promise<CompleteResult> {
  const numCtx = Number(process.env.OLLAMA_NUM_CTX || 16384);
  const hasImage = typeof o.content !== "string" && o.content.some((x) => x.type === "image");
  const useModel = hasImage && process.env.OLLAMA_VISION_MODEL ? process.env.OLLAMA_VISION_MODEL : model;
  const ctl = new AbortController();
  const total = setTimeout(() => ctl.abort(), cfg.callTimeoutMs);
  const started = Date.now();
  let res: Response;
  try {
    res = await fetch(`${cfg.baseUrl}/api/chat`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      signal: ctl.signal,
      body: JSON.stringify({
        model: useModel, stream: true, format: o.schema ?? "json", keep_alive: "30m",
        messages: [{ role: "system", content: o.system }, { role: "user", content: typeof o.content === "string" ? o.content : o.content.map((x) => (x.type === "text" ? x.text : "")).join("\n"), images: typeof o.content === "string" ? undefined : o.content.flatMap((x) => (x.type === "image" ? [x.source.data] : [])) }],
        options: { num_predict: Math.min(o.maxTokens, numCtx - 2048), num_ctx: numCtx, temperature: 0.2 },
      }),
    });
  } catch {
    clearTimeout(total);
    throw new AIError("network", `Cannot reach Ollama at ${cfg.baseUrl}. Open the Ollama app or switch AI_PROVIDER to a hosted provider.`);
  }
  if (res.status === 404) { clearTimeout(total); throw new AIError("model_unavailable", `Ollama model "${useModel}" is not installed. Run: ollama pull ${useModel}`); }
  if (!res.ok) { clearTimeout(total); throw classify(res.status, await res.text().catch(() => ""), null, "ollama"); }
  let text = "", stop = "unknown", inTok = 0, outTok = 0;
  try {
    await streamLines(res, cfg.idleTimeoutMs, ctl, (line) => {
      const j = JSON.parse(line);
      if (j.error) throw new AIError("server", `Ollama error: ${j.error}`);
      text += j.message?.content ?? "";
      if (j.done) { stop = j.done_reason ?? "stop"; inTok = j.prompt_eval_count ?? 0; outTok = j.eval_count ?? 0; }
    });
  } catch (e) {
    if (e instanceof AIError) throw e;
    if (ctl.signal.aborted) throw new AIError("timeout", `Ollama did not finish within ${Math.round(cfg.callTimeoutMs / 1000)} s.`);
    throw new AIError("network", `Connection to Ollama dropped (${(e as Error).message}).`);
  } finally {
    clearTimeout(total);
  }
  return { text, stop, ms: Date.now() - started, usage: { model: useModel, provider: "ollama", inputTokens: inTok, outputTokens: outTok, cacheReadTokens: 0, cacheWriteTokens: 0 } };
}

const hasImage = (o: CompleteOpts) => typeof o.content !== "string" && o.content.some((x) => x.type === "image");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const toAIError = (e: unknown) => (e instanceof AIError ? e : new AIError("network", (e as Error).message));

/** Fits a request into a provider's free tokens-per-minute limit (Groq counts prompt + max output); null if it cannot. */
function fit(cfg: AIConfig, model: string, o: CompleteOpts): CompleteOpts | null {
  const tpm = tpmLimit(cfg.provider, model);
  if (!tpm) return o;
  const promptChars = o.system.length + (typeof o.content === "string" ? o.content.length : o.content.reduce((a, x) => a + (x.type === "text" ? x.text.length : 2000 * 4), 0));
  const promptTokens = Math.ceil(promptChars / 3.5);
  const room = tpm - promptTokens - 200;
  if (room < Math.min(1500, o.maxTokens)) return null;
  return room >= o.maxTokens ? o : { ...o, maxTokens: room };
}
async function tpmPace(cfg: AIConfig, model: string, o: CompleteOpts) {
  const tpm = tpmLimit(cfg.provider, model);
  if (!tpm) return;
  const need = Math.ceil((o.system.length + JSON.stringify(o.content).length) / 3.5) + o.maxTokens;
  for (let i = 0; i < 30 && tokensLastMinute(cfg.provider, model) + need > tpm; i++) await sleep(2000);
}

/** One model on one provider: pooled, rate-limited, TPM-paced, streamed with watchdog; bounded retries with jittered backoff. */
async function callModel(cfg: AIConfig, model: string, o: CompleteOpts, optional = false): Promise<CompleteResult> {
  if (cfg.provider !== "ollama" && !cfg.key) throw new AIError("missing_key", `No API key set for ${cfg.provider}. Add it to .env.local (free key: ${providerKeyUrl(cfg.provider)}).`);
  if (cfg.requireFree && !isFreeModel(cfg.provider, model)) throw new AIError("bad_request", `Blocked by the zero-cost policy: "${model}" on ${cfg.provider} is not verified free (${eligibility(cfg.provider, model).reason}).`);
  const pooled = o.purpose === "generation"; // the tutor never waits behind study-guide generation
  for (let attempt = 0; ; attempt++) {
    let wait = 0;
    if (pooled) await acquire(cfg.provider, cfg.concurrency);
    try {
      await rateLimit(`${cfg.provider}|${model}`, cfg.maxRpm, o.purpose);
      await tpmPace(cfg, model, o);
      const r = cfg.provider === "ollama" ? await ollamaCall(cfg, model, o) : await openAICall(cfg, model, o);
      recordSuccess(cfg.provider, model, { inputTokens: r.usage.inputTokens, outputTokens: r.usage.outputTokens, cachedTokens: r.usage.cacheReadTokens });
      return r;
    } catch (e) {
      const err = toAIError(e);
      // a per-minute rate limit clears within seconds: wait it out rather than dropping to another provider
      // an optional (quality) attempt never burns quota on retries: its work moves to the fast model instead
      const max = optional ? (err.kind === "rate_limited" && (err.retryAfterMs ?? 99_999) <= 5000 ? 1 : 0) : err.kind === "rate_limited" ? 5 : 2;
      if (!err.transient || attempt >= max) {
        recordFailure(cfg.provider, model, err.kind, err.message, err.kind !== "network" && err.kind !== "missing_key");
        throw err;
      }
      recordRetry(cfg.provider, model);
      const base = err.retryAfterMs ?? (err.kind === "rate_limited" ? Math.min(20_000, 4000 * 2 ** attempt) : 2000 * 3 ** attempt);
      wait = Math.round(base * (0.85 + Math.random() * 0.3)); // jitter avoids synchronised retries
    } finally {
      if (pooled) release(cfg.provider); // never hold a pool slot while backing off
    }
    await sleep(wait);
  }
}

/** Vision-capable model on this provider (registry), preferring the requested tier. */
function visionModel(cfg: AIConfig, quality: boolean): string | null {
  const want = quality ? cfg.modelQuality : cfg.modelFast;
  const info = modelInfo(cfg.provider as ProviderId, want);
  if (info ? info.vision : cfg.provider === "gemini") return want;
  return MODELS[cfg.provider as ProviderId]?.find((m) => m.vision && isFreeModel(cfg.provider, m.id))?.id ?? null;
}

/** One provider: quality model first when asked, its work moves to the fast model when unavailable; breakers per key and per model. */
async function tryProvider(cfg: AIConfig, o: CompleteOpts): Promise<CompleteResult> {
  const fp = fingerprint(cfg);
  const kd = downFor(`${fp}|*`);
  if (kd) throw new AIError(kd.kind as AIErrorKind, kd.reason);
  const vision = hasImage(o);
  let quality = !!o.quality && cfg.modelQuality !== cfg.modelFast;
  let err: AIError | null = null;
  const tried = new Set<string>();
  for (;;) {
    const model = vision ? visionModel(cfg, quality) : quality ? cfg.modelQuality : cfg.modelFast;
    const next = () => { if (quality) { quality = false; return true; } return false; };
    if (!model || tried.has(model)) { if (next()) continue; break; }
    tried.add(model);
    const md = downFor(`${fp}|${model}`);
    if (md || exhausted(cfg.provider, model)) { err = new AIError("no_credits", md?.reason ?? `The free daily allowance for ${model} on ${cfg.provider} is used up (counted by this app).`); if (next()) continue; break; }
    const el = eligibility(cfg.provider, model);
    if (!el.ok) { err = new AIError("bad_request", `Zero-cost policy: ${el.reason}`); if (next()) continue; break; }
    const fitted = fit(cfg, model, o);
    if (!fitted) { err = new AIError("too_large", `This request does not fit ${cfg.provider}'s free tokens-per-minute limit for ${model}.`); if (next()) continue; break; }
    try {
      return await callModel(cfg, model, fitted, quality);
    } catch (e) {
      err = toAIError(e);
      const base = { reason: err.message.slice(0, 240), kind: err.kind, fp, model, provider: cfg.provider };
      // an overloaded quality model (5xx / no answer) is skipped for 10 minutes instead of being retried call after call
      if (quality && (err.kind === "server" || err.kind === "timeout" || err.kind === "stalled")) markDown(`${fp}|${model}`, { ...base, reason: `Quality model busy (${err.kind}); the fast model is used for 10 minutes. ${base.reason}`, until: Date.now() + DOWN_MS });
      if (PROVIDER_WIDE.includes(err.kind)) {
        markDown(`${fp}|*`, { ...base, until: Date.now() + (err.kind === "payment_required" || err.kind === "account_unavailable" ? 6 * 3600_000 : DOWN_MS) });
        throw err;
      }
      if (err.kind === "no_credits" || err.kind === "model_unavailable") markDown(`${fp}|${model}`, { ...base, until: Date.now() + Math.max(DOWN_MS, err.retryAfterMs ?? 0) });
      if (next()) continue; // same request on the fast model of this provider
      break;
    }
  }
  throw err ?? new AIError("no_credits", `${cfg.provider} has no usable model for this request right now.`);
}

type Note = { at: number; kind: AIErrorKind | "switch"; reason: string; fp?: string; model?: string; provider?: string; to?: string };
/** Recent automatic fallbacks to the local model (for the UI and the acceptance test). */
export const fallbackNotes: Note[] = ((globalThis as unknown as { __smleFallback?: Note[] }).__smleFallback ??= []);
/** Recent switches from one authorised cloud provider to another. */
export const routeNotes: Note[] = ((globalThis as unknown as { __smleRoute?: Note[] }).__smleRoute ??= []);
const DOWN_MS = 10 * 60_000;
const pushNote = (list: Note[], n: Note) => { list.push(n); if (list.length > 20) list.shift(); };
/** Re-enable every provider and model at once (after a key is fixed, from the Control Centre, or for tests). */
export function resetPrimaryDown() {
  clearDown();
  fallbackNotes.length = 0;
  routeNotes.length = 0;
}
const inflight: Map<string, Promise<CompleteResult>> = ((globalThis as unknown as { __smleInflight?: Map<string, Promise<CompleteResult>> }).__smleInflight ??= new Map());
const idx = (ids: string[], p: string) => { const i = ids.indexOf(p); return i < 0 ? 99 : i; };
function remainingFraction(cfg: AIConfig) {
  const rpd = dailyLimit(cfg.provider, cfg.modelFast);
  const used = quotaSnapshot().find((q) => q.provider === cfg.provider && q.model === cfg.modelFast)?.requests ?? 0;
  return rpd ? Math.max(0, rpd - used) / rpd : 0.5;
}
/** userId: the account the call is for (its trial limits apply); every route also honours pause + monthly budget */
export type RouteOpts = { allowed?: string[] | (() => string[]); localOnly?: boolean; userId?: string };

/**
 * The AI router: for every call it walks the authorised, enabled, zero-cost providers in the order chosen by the
 * routing mode, then the local Ollama model. Consent is re-checked before each provider, so withdrawing it stops
 * cloud use immediately. Private text is only ever sent to providers the account authorised.
 */
class RouterClient implements AIProvider {
  name: string;
  model: string;
  constructor(private purpose: "generation" | "tutor", private opts: RouteOpts) {
    const first = this.chain()[0];
    this.name = first?.provider ?? "ollama";
    this.model = first?.modelFast ?? (process.env.OLLAMA_MODEL || "qwen2.5:7b");
  }
  private allowed(): string[] {
    if (this.opts.localOnly) return [];
    const a = this.opts.allowed;
    return typeof a === "function" ? a() : a ?? [];
  }
  chain(): AIConfig[] {
    const s = getAISettings();
    if (s.mode === "local") return [];
    const allowed = this.allowed();
    let list = cloudConfigs().filter((c) => allowed.includes(c.provider) && s.enabled[c.provider as ProviderId] !== false && PROVIDER_META[c.provider as ProviderId]?.zeroCostCheck !== "never");
    if (s.mode === "manual" && s.manual) list = list.filter((c) => c.provider === s.manual);
    if (s.mode === "economy") return list.sort((a, b) => remainingFraction(b) - remainingFraction(a));
    // the tutor prefers Groq (fast, small requests) so Gemini's per-minute capacity stays with generation
    let order = s.mode === "fastest" || (s.mode === "auto" && this.purpose === "tutor") ? ["groq", "gemini", "openrouter", "explabs"] : ["gemini", "groq", "openrouter", "explabs"];
    // Daily-quota cooldown on the quality model: prefer fast cloud (gemini lite, then groq) before Ollama.
    if (this.purpose === "tutor") {
      const base = getAIConfig();
      if (base.provider !== "ollama" && exhausted(base.provider, base.modelQuality)) {
        order = ["gemini", "groq", "openrouter", "explabs"];
      }
    }
    return list.sort((a, b) => idx(order, a.provider) - idx(order, b.provider));
  }
  complete(o: CompleteOpts): Promise<CompleteResult> {
    // identical requests already in flight share one call (no duplicate quota use)
    const key = crypto.createHash("sha1").update(JSON.stringify([this.purpose, this.allowed(), o.quality, o.system, o.content, o.schema, o.maxTokens])).digest("hex");
    const existing = inflight.get(key);
    if (existing) return existing;
    const p = this.run(o).finally(() => inflight.delete(key));
    inflight.set(key, p);
    return p;
  }
  private async run(o: CompleteOpts): Promise<CompleteResult> {
    const chain = this.chain();
    let last: AIError | null = null;
    let prev: AIConfig | null = null;
    for (const cfg of chain) {
      if (!this.allowed().includes(cfg.provider)) continue; // consent withdrawn while the job runs
      try {
        const r = await tryProvider(cfg, o);
        if (prev && last) pushNote(routeNotes, { at: Date.now(), kind: "switch", reason: last.message.slice(0, 240), provider: prev.provider, to: cfg.provider, model: r.usage.model });
        this.name = cfg.provider;
        this.model = r.usage.model;
        return r;
      } catch (e) {
        last = toAIError(e);
        prev = cfg;
      }
    }
    if (chain.length && last && !ollamaFallbackEnabled()) throw last;
    // Daily-quota cooldown: try fast cloud models before falling to slow local Ollama.
    const quotaCooldown = !!last && (last.kind === "no_credits" || last.kind === "rate_limited");
    if (quotaCooldown) {
      // only models the chain has not already tried (and retried) in this request: never re-hit a limited model
      const tried = new Set(chain.flatMap((c) => [`${c.provider}|${c.modelFast}`, `${c.provider}|${c.modelQuality}`]));
      const preferred: Array<{ provider: CloudProvider; model: string }> = [
        { provider: "gemini", model: "gemini-3.5-flash-lite" },
        { provider: "groq", model: "openai/gpt-oss-20b" },
      ];
      for (const fb of preferred) {
        if (!this.allowed().includes(fb.provider) || tried.has(`${fb.provider}|${fb.model}`)) continue;
        const cfg = cloudConfig(fb.provider);
        if (!cfg) continue;
        const el = eligibility(cfg.provider, fb.model);
        if (!el.ok) continue;
        if (downFor(`${fingerprint(cfg)}|${fb.model}`) || exhausted(cfg.provider, fb.model)) continue;
        try {
          const fitted = fit(cfg, fb.model, o);
          if (!fitted) continue;
          const r = await callModel(cfg, fb.model, fitted, true);
          pushNote(fallbackNotes, { at: Date.now(), kind: "switch", reason: "Fast cloud model (free) — quality limited today", fp: fingerprint(chain[0] ?? cfg), provider: prev?.provider ?? cfg.provider, to: cfg.provider, model: r.usage.model });
          this.name = cfg.provider;
          this.model = r.usage.model;
          return r;
        } catch (e) {
          last = toAIError(e);
          prev = cfg;
        }
      }
    }
    if (chain.length && last) pushNote(fallbackNotes, { at: Date.now(), kind: last.kind, reason: last.message.slice(0, 240), fp: fingerprint(chain[0]), provider: prev?.provider, model: chain[0].modelFast });
    const local = ollamaConfig(getAIConfig());
    const r = await callModel(local, local.modelFast, o);
    this.name = "ollama";
    this.model = r.usage.model;
    return r;
  }
}

/** Connection test for one provider: one tiny request, no fallback and no breaker skip, so it tests that provider only. */
export async function testProvider(provider: ProviderName): Promise<{ ok: boolean; provider: string; model: string; ms?: number; error?: string; kind?: string }> {
  const cfg = provider === "ollama" ? ollamaConfig(getAIConfig()) : cloudConfig(provider as CloudProvider);
  if (!cfg) return { ok: false, provider, model: "", error: `No key for ${provider} in .env.local.`, kind: "missing_key" };
  const model = cfg.modelFast;
  const el = eligibility(cfg.provider, model);
  if (!el.ok) return { ok: false, provider, model, error: el.reason, kind: "bad_request" };
  const t = Date.now();
  try {
    const r = await callModel(cfg, model, { system: "Reply with JSON only.", content: 'Reply only with this JSON: {"ok": true}', maxTokens: 300, purpose: "tutor" });
    clearDown(`${fingerprint(cfg)}|*`);
    return { ok: true, provider, model: r.usage.model, ms: Date.now() - t };
  } catch (e) {
    const err = toAIError(e);
    return { ok: false, provider, model, ms: Date.now() - t, error: err.message, kind: err.kind };
  }
}

/** Deterministic provider for automated tests. */
export class MockProvider implements AIProvider {
  name = "mock";
  model = "mock-model";
  constructor(private responder: (o: CompleteOpts) => string) {}
  async complete(o: CompleteOpts): Promise<CompleteResult> {
    const text = this.responder(o);
    return { text, stop: "end_turn", ms: 0, usage: { model: this.model, provider: "mock", inputTokens: Math.ceil(JSON.stringify(o.content).length / 4), outputTokens: Math.ceil(text.length / 4), cacheReadTokens: 0, cacheWriteTokens: 0 } };
  }
}

/** E2E_FAKE_AI=1 (never in production): deterministic zero-cost provider for Playwright runs. */
export const e2eFakeAI = () => process.env.E2E_FAKE_AI === "1" && process.env.NODE_ENV !== "production";

/** Generation is available when any cloud provider has a key, or the local Ollama fallback is enabled. */
export function aiConfigured() {
  return e2eFakeAI() || providerConfigured() || cloudConfigs().length > 0 || ollamaFallbackEnabled();
}
/** Status for the UI: providers, models, eligibility, breakers and fallback state (never a key). */
export function aiStatus() {
  const c = getAIConfig();
  const cur = fingerprint(c);
  const last = [...fallbackNotes].reverse().find((n) => n.fp === cur); // notes about an old key are not shown
  const fallback = last && Date.now() - last.at < DOWN_MS ? { kind: last.kind, reason: last.reason, at: new Date(last.at).toISOString() } : null;
  const route = routeNotes.length && Date.now() - routeNotes[routeNotes.length - 1].at < DOWN_MS ? routeNotes[routeNotes.length - 1] : null;
  const downs = activeDowns();
  const settings = getAISettings();
  const providers = CLOUD_PROVIDERS.map((id) => {
    const cfg = cloudConfig(id);
    const meta = PROVIDER_META[id];
    const fp = cfg ? fingerprint(cfg) : "";
    const hasKey = meta.keyEnv.some((k) => !!process.env[k]?.trim());
    const el = cfg ? eligibility(id, cfg.modelFast) : { ok: false, reason: hasKey ? `Key present, but no model is configured (${id.toUpperCase()}_MODEL_FAST) — kept disabled until you authorise it and confirm it is free` : `No ${meta.keyEnv[0]} in .env.local` };
    return {
      id, label: meta.label, configured: !!cfg, hasKey, enabled: settings.enabled[id] !== false, eligible: el.ok, reason: el.reason,
      modelFast: cfg?.modelFast ?? "", modelQuality: cfg?.modelQuality ?? "", keyEnv: meta.keyEnv[0], keyUrl: meta.keyUrl,
      privacy: meta.privacy, privacyUrl: meta.privacyUrl, zeroCost: meta.zeroCost, zeroCostCheck: meta.zeroCostCheck,
      down: fp ? downs.find((d) => d.fp === fp && d.model === "*" ) ?? downs.find((d) => d.fp === fp && d.model === cfg?.modelFast) ?? null : null,
      limited: fp ? downs.filter((d) => d.fp === fp && d.model !== "*" && d.model !== cfg?.modelFast).map((d) => ({ model: d.model, until: new Date(d.until).toISOString() })) : [],
    };
  });
  const limited = providers.find((p) => p.id === c.provider)?.limited ?? [];
  return { provider: c.provider, modelFast: c.modelFast, modelQuality: c.modelQuality, keyMissing: c.provider !== "ollama" && !c.key, keyUrl: providerKeyUrl(c.provider), free: isFreeModel(c.provider, c.modelFast) && isFreeModel(c.provider, c.modelQuality), concurrency: c.concurrency, fallback, route, localModel: process.env.OLLAMA_MODEL || "qwen2.5:7b", limited, mode: settings.mode, providers };
}
/** Ollama config used as the automatic local fallback (and when cloud processing is not authorised). */
function ollamaConfig(base: AIConfig): AIConfig {
  return {
    ...base, provider: "ollama", key: "", baseUrl: (process.env.OLLAMA_BASE_URL || "http://127.0.0.1:11434").replace(/\/+$/, ""),
    modelFast: process.env.OLLAMA_MODEL || "qwen2.5:7b", modelQuality: process.env.OLLAMA_MODEL || "qwen2.5:7b", model: process.env.OLLAMA_MODEL || "qwen2.5:7b",
    concurrency: 1, callTimeoutMs: 900_000, idleTimeoutMs: 600_000, maxRpm: 0, reasoningEffort: "", requireFree: false,
  };
}
export const ollamaFallbackEnabled = () => (process.env.AI_FALLBACK ?? "ollama") === "ollama";
/**
 * Router for one feature. `allowed` = cloud providers the account authorised (a function is re-read before every
 * call); `localOnly` forces Ollama. Always returns a client: without authorised providers it is local-only.
 */
export function getProvider(purpose: "generation" | "tutor", opts: RouteOpts = {}): AIProvider | null {
  // emergency stop (owner control): no AI calls at all while paused; callers fall back to offline behaviour
  if (generationPaused()) return null;
  // spending safeguards (monthly budget, beta/trial budgets) apply to every AI entry point, not only generation
  if (aiSpendBlock(opts.userId)) return null;
  // browser tests: a zero-cost fake that returns empty JSON (every section fails validation; nothing leaves the machine)
  if (e2eFakeAI()) return new MockProvider(() => "{}");
  const c = getAIConfig();
  // legacy single-provider setup with AI_PROVIDER=ollama: everything local
  if (c.provider === "ollama") return new RouterClient(purpose, { localOnly: true });
  return new RouterClient(purpose, opts);
}
