/**
 * The single AI provider layer used by every AI feature. Server-only: keys never reach the browser.
 * - Hosted providers (gemini, openai, groq, openrouter): OpenAI-compatible Chat Completions, streamed (SSE).
 * - Ollama (offline fallback): native /api/chat, streamed (NDJSON), so its context size can be set.
 * Every call is streamed through a watchdog (idle timeout), a hard total timeout, a shared concurrency
 * pool (AI_CONCURRENCY) and a requests-per-minute limiter (AI_MAX_RPM); transient failures are retried
 * at most twice with backoff, permanent ones (bad key, no credits, unknown model) fail immediately.
 */
import "server-only";
import crypto from "node:crypto";
import { getAIConfig, isFreeModel, providerConfigured, providerKeyUrl, type AIConfig, type ProviderName } from "./config";

export type Usage = { inputTokens: number; outputTokens: number; cacheReadTokens: number; cacheWriteTokens: number; model: string; /** provider that answered (a local fallback is always free) */ provider?: string };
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

export type AIErrorKind = "missing_key" | "invalid_key" | "no_credits" | "model_unavailable" | "rate_limited" | "server" | "timeout" | "stalled" | "network" | "bad_request";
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
/** Requests-per-minute limiter per model (provider free-tier limits apply per model). */
async function rateLimit(model: string, rpm: number) {
  if (!rpm) return;
  for (;;) {
    const now = Date.now();
    const starts = (P.starts[model] = (P.starts[model] ?? []).filter((t) => now - t < 60_000));
    if (starts.length < rpm) {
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
  const hinted = /retry in ([\d.]+)\s*s/i.exec(all)?.[1] ?? /"retryDelay":\s*"([\d.]+)s"/.exec(all)?.[1];
  const secs = retryAfter ? Number(retryAfter) : hinted ? Number(hinted) : NaN;
  const ra = Number.isFinite(secs) ? Math.min(30_000, Math.ceil(secs * 1000) + 250) : undefined;
  const d = detail.slice(0, 300);
  if (status === 401 || status === 403 || /API_KEY_INVALID|API key not valid/i.test(all)) return new AIError("invalid_key", `The ${provider} API key was rejected (${status}). Check AI_API_KEY in .env.local.${d ? ` ${d}` : ""}`);
  if (status === 429) {
    // free-tier quotas: per-minute limits clear within seconds; a per-day limit is used up until tomorrow
    if (/PerDay|per day|daily/i.test(all)) return new AIError("no_credits", `The daily free ${provider} quota for this model is used up (429). It resets within 24 hours. ${d}`, Number.isFinite(secs) ? secs * 1000 : undefined);
    return new AIError("rate_limited", `Rate limited by ${provider} (429): ${d}`, ra);
  }
  if (status === 402 || /insufficient.*(quota|credit|balance)|billing (is )?(required|disabled|not enabled)|out of credits/i.test(all)) return new AIError("no_credits", `The ${provider} account has no remaining free quota or credits (${status}): ${d}`);
  if (status === 404) return new AIError("model_unavailable", `Model or endpoint not available on ${provider} (404): ${d}`);
  if (status >= 500) return new AIError("server", `${provider} server error (${status}): ${d}`, ra);
  return new AIError("bad_request", `${provider} rejected the request (${status}): ${d}`);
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
  for (let variant = 0; variant < 5; variant++) {
    const body: Record<string, unknown> = {
      model,
      messages: [{ role: "system", content: o.system }, { role: "user", content: toOpenAIContent(o.content) }],
      stream: true,
      temperature: 0.2,
      [caps.has("max_tokens") ? "max_completion_tokens" : "max_tokens"]: Math.min(o.maxTokens, cfg.maxOutputTokens),
    };
    if (!caps.has("stream_options")) body.stream_options = { include_usage: true };
    if (cfg.reasoningEffort && !caps.has("reasoning_effort")) body.reasoning_effort = caps.has("reasoning_minimal") && cfg.reasoningEffort === "minimal" ? "low" : cfg.reasoningEffort;
    if (o.schema && !caps.has("json_schema")) body.response_format = { type: "json_schema", json_schema: { name: "result", schema: portableSchema(o.schema) } };
    else if (o.schema && !caps.has("json_object")) body.response_format = { type: "json_object" };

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
    if (!res.ok) {
      clearTimeout(total);
      const raw = await res.text().catch(() => "");
      let detail = raw;
      try {
        const j = JSON.parse(raw);
        detail = (Array.isArray(j) ? j[0] : j)?.error?.message ?? raw;
      } catch { /* not JSON */ }
      // discover unsupported optional parameters once, then retry without them (not counted as a retry)
      if (res.status === 400) {
        const d = detail.toLowerCase();
        const unsupported = body.response_format && /response_format|json_schema|schema/.test(d) ? (caps.has("json_schema") ? "json_object" : "json_schema")
          : body.reasoning_effort && /reasoning|thinking/.test(d) ? (body.reasoning_effort === "minimal" && !caps.has("reasoning_minimal") ? "reasoning_minimal" : "reasoning_effort")
          : body.stream_options && /stream_options/.test(d) ? "stream_options"
          : /max_tokens/.test(d) ? "max_tokens" : null;
        if (unsupported && !caps.has(unsupported)) { caps.add(unsupported); continue; }
      }
      throw classify(res.status, detail, res.headers.get("retry-after"), cfg.provider, raw);
    }
    let text = "";
    let stop = "unknown";
    let usage = { prompt_tokens: 0, completion_tokens: 0 };
    let usedModel = model;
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
    return { text, stop, ms: Date.now() - started, usage: { model: usedModel, provider: cfg.provider, inputTokens: usage.prompt_tokens ?? 0, outputTokens: usage.completion_tokens ?? Math.ceil(text.length / 4), cacheReadTokens: 0, cacheWriteTokens: 0 } };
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

class ProviderClient implements AIProvider {
  name: string;
  model: string;
  /** `live`: re-read the hosted config before each call, so a key or model changed in .env.local applies to running jobs. */
  constructor(private cfg: AIConfig, private fallback: AIConfig | null = null, private live = false) {
    this.name = cfg.provider;
    this.model = cfg.modelFast;
  }
  /** Last provider/model that actually answered (shown in the UI). */
  lastModel = "";
  /** One model call: pooled, rate-limited, streamed with watchdog; bounded retries for transient errors. */
  private async callWith(cfg: AIConfig, o: CompleteOpts): Promise<CompleteResult> {
    if (cfg.provider !== "ollama" && !cfg.key) throw new AIError("missing_key", `No API key set for ${cfg.provider}. Add AI_API_KEY to .env.local (get a free key at ${providerKeyUrl(cfg.provider)}).`);
    const model = o.quality ? cfg.modelQuality : cfg.modelFast;
    if (cfg.requireFree && !isFreeModel(cfg.provider, model)) throw new AIError("bad_request", `Blocked by AI_REQUIRE_FREE: "${model}" is not a free model on ${cfg.provider}. Choose a free model (e.g. gemini-3.5-flash-lite) or set AI_REQUIRE_FREE=false to allow paid models.`);
    const pooled = o.purpose === "generation"; // the tutor never waits behind study-guide generation
    for (let attempt = 0; ; attempt++) {
      let wait = 0;
      if (pooled) await acquire(cfg.provider, cfg.concurrency);
      try {
        await rateLimit(model, cfg.maxRpm);
        const r = cfg.provider === "ollama" ? await ollamaCall(cfg, model, o) : await openAICall(cfg, model, o);
        this.lastModel = `${cfg.provider}:${r.usage.model}`;
        return r;
      } catch (e) {
        const err = e instanceof AIError ? e : new AIError("network", (e as Error).message);
        // a per-minute rate limit clears within seconds: wait it out rather than dropping to the slow local model
        const max = err.kind === "rate_limited" ? 5 : 2;
        if (!err.transient || attempt >= max) throw err;
        wait = err.retryAfterMs ?? (err.kind === "rate_limited" ? Math.min(20_000, 4000 * 2 ** attempt) : 2000 * 3 ** attempt);
      } finally {
        if (pooled) release(cfg.provider); // never hold a pool slot while backing off
      }
      await new Promise((r) => setTimeout(r, wait));
    }
  }
  /** Primary provider first; if it fails for a provider-side reason, the same call runs on the local Ollama fallback. */
  async complete(o: CompleteOpts): Promise<CompleteResult> {
    if (this.live) {
      const now = getAIConfig();
      if (now.provider === this.cfg.provider) {
        this.cfg = now;
        this.model = now.modelFast;
      }
    }
    const cfg = this.cfg;
    const fp = fingerprint(cfg);
    // a rejected or missing key will not fix itself: skip the hosted provider entirely (and stop sending it lecture text)
    if (this.fallback && isDown(`${fp}|*`)) return await this.callWith(this.fallback, o);
    // free-tier quotas are per model: when the quality model's daily quota is used up, the fast model does the work
    let quality = !!o.quality && cfg.modelQuality !== cfg.modelFast && !isDown(`${fp}|${cfg.modelQuality}`);
    let err: AIError | null = null;
    for (;;) {
      const model = quality ? cfg.modelQuality : cfg.modelFast;
      if (isDown(`${fp}|${model}`)) break;
      try {
        return await this.callWith(cfg, { ...o, quality });
      } catch (e) {
        err = e instanceof AIError ? e : new AIError("network", (e as Error).message);
        if (err.kind === "bad_request") throw err; // our request is wrong: another model or provider will not help
        const note = { at: Date.now(), kind: err.kind, reason: err.message.slice(0, 240), fp, model };
        if (err.kind === "invalid_key" || err.kind === "missing_key") markDown(`${fp}|*`, note, DOWN_MS);
        else if (err.kind === "no_credits" || err.kind === "model_unavailable") markDown(`${fp}|${model}`, note, Math.max(DOWN_MS, err.retryAfterMs ?? 0));
        if (quality && err.kind !== "invalid_key" && err.kind !== "missing_key") {
          quality = false; // same request on the fast hosted model before the slow local fallback
          continue;
        }
        break;
      }
    }
    if (!this.fallback) throw err ?? new AIError("no_credits", `The free ${cfg.provider} quota for ${cfg.modelFast} is used up for now.`);
    const reason = err?.message ?? downNote(`${fp}|${cfg.modelFast}`)?.reason ?? "hosted model unavailable";
    fallbackNotes.push({ at: Date.now(), kind: err?.kind ?? "no_credits", reason: reason.slice(0, 240), fp, model: cfg.modelFast });
    if (fallbackNotes.length > 20) fallbackNotes.shift();
    return await this.callWith(this.fallback, o);
  }
}
type Note = { at: number; kind: AIErrorKind; reason: string; fp?: string; model?: string };
/** Recent automatic fallbacks to the local model (for the UI and the acceptance test). */
export const fallbackNotes: Note[] = ((globalThis as unknown as { __smleFallback?: Note[] }).__smleFallback ??= []);
const DOWN_MS = 10 * 60_000;
/** `${keyFingerprint}|*` = key rejected (whole provider); `${keyFingerprint}|${model}` = that model's quota used up. */
const down: Record<string, (Note & { until: number }) | undefined> = ((globalThis as unknown as { __smleDown2?: Record<string, Note & { until: number }> }).__smleDown2 ??= {});
const isDown = (k: string) => (down[k]?.until ?? 0) > Date.now();
const downNote = (k: string) => (isDown(k) ? down[k] : undefined);
const markDown = (k: string, note: Note, ms: number) => void (down[k] = { ...note, until: Date.now() + Math.min(ms, 24 * 3600_000) });
/** Re-enable the hosted provider and all its models at once (after the key is fixed or for tests). */
export function resetPrimaryDown() {
  for (const k of Object.keys(down)) delete down[k];
  fallbackNotes.length = 0;
}
/** Models of the current key whose free quota is used up (shown in the UI). */
function limitedModels(fp: string) {
  return Object.entries(down).filter(([k, v]) => k.startsWith(`${fp}|`) && !k.endsWith("|*") && v && v.until > Date.now()).map(([k, v]) => ({ model: k.split("|")[1], until: new Date(v!.until).toISOString() }));
}

/** Deterministic provider for automated tests. */
export class MockProvider implements AIProvider {
  name = "mock";
  model = "mock-model";
  constructor(private responder: (o: CompleteOpts) => string) {}
  async complete(o: CompleteOpts): Promise<CompleteResult> {
    const text = this.responder(o);
    return { text, stop: "end_turn", ms: 0, usage: { model: this.model, inputTokens: Math.ceil(JSON.stringify(o.content).length / 4), outputTokens: Math.ceil(text.length / 4), cacheReadTokens: 0, cacheWriteTokens: 0 } };
  }
}

/** Generation is available when the hosted provider has a key, or the local Ollama fallback is enabled. */
export function aiConfigured() {
  return providerConfigured() || ollamaFallbackEnabled();
}
/** Status for the UI: provider, models in use and whether a key is missing (never the key itself). */
export function aiStatus() {
  const c = getAIConfig();
  const cur = fingerprint(c);
  const last = [...fallbackNotes].reverse().find((n) => n.fp === cur); // notes about an old key are not shown
  const fallback = last && Date.now() - last.at < DOWN_MS ? { kind: last.kind, reason: last.reason, at: new Date(last.at).toISOString() } : null;
  return { provider: c.provider, modelFast: c.modelFast, modelQuality: c.modelQuality, keyMissing: c.provider !== "ollama" && !c.key, keyUrl: providerKeyUrl(c.provider), free: isFreeModel(c.provider, c.modelFast) && isFreeModel(c.provider, c.modelQuality), concurrency: c.concurrency, fallback, localModel: process.env.OLLAMA_MODEL || "qwen2.5:7b", limited: limitedModels(cur) };
}
/** Ollama config used as the automatic local fallback (and when cloud processing is not authorised). */
function ollamaConfig(base: AIConfig): AIConfig {
  return {
    ...base, provider: "ollama", key: "", baseUrl: (process.env.OLLAMA_BASE_URL || "http://127.0.0.1:11434").replace(/\/+$/, ""),
    modelFast: process.env.OLLAMA_MODEL || "qwen2.5:7b", modelQuality: process.env.OLLAMA_MODEL || "qwen2.5:7b", model: process.env.OLLAMA_MODEL || "qwen2.5:7b",
    concurrency: 1, callTimeoutMs: 900_000, idleTimeoutMs: 600_000, maxRpm: 0, reasoningEffort: "",
  };
}
export const ollamaFallbackEnabled = () => (process.env.AI_FALLBACK ?? "ollama") === "ollama";
/**
 * Provider for one feature call. `localOnly` forces Ollama (used when the user has not authorised sending
 * lecture text to a cloud provider). Hosted providers fall back to Ollama automatically when enabled.
 */
export function getProvider(purpose: "generation" | "tutor", opts: { localOnly?: boolean } = {}): AIProvider | null {
  void purpose;
  const c = getAIConfig();
  if (opts.localOnly || c.provider === "ollama") return new ProviderClient(c.provider === "ollama" ? c : ollamaConfig(c));
  if (!providerConfigured(c)) return ollamaFallbackEnabled() ? new ProviderClient(ollamaConfig(c)) : null;
  return new ProviderClient(c, ollamaFallbackEnabled() ? ollamaConfig(c) : null, true);
}
