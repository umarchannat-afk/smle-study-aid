/**
 * The single AI provider layer used by every AI feature. Server-only: keys never reach the browser.
 * - Hosted providers (gemini, openai, groq, openrouter): OpenAI-compatible Chat Completions, streamed (SSE).
 * - Ollama (offline fallback): native /api/chat, streamed (NDJSON), so its context size can be set.
 * Every call is streamed through a watchdog (idle timeout) and a hard total timeout, and starts only when its
 * model has a free slot (parallel calls, requests per minute, tokens per minute).
 * Free allowances are per model, so each provider has a ladder of free models (registry.ts): when one is used up,
 * busy or withdrawn the next one answers. Only when every rung is used up does a call fail, with the time to resume.
 */
import "server-only";
import { OPEN_EDITION } from "../edition";
import { aiSpendBlock } from "../spend";
import crypto from "node:crypto";
import { cloudConfig, cloudConfigs, CLOUD_PROVIDERS, eligibility, extraFreeModels, getAIConfig, isFreeModel, providerConfigured, providerKeyUrl, type AIConfig, type CloudProvider, type ProviderName } from "./config";
import { MODELS, modelInfo, PROVIDER_META, type ProviderId } from "./registry";
import { getAISettings } from "./settings";
import { activeDowns, clearDown, dailyLimit, downFor, exhausted, learnLimits, markDown, markFreeTierSeen, nextReset, observeHeaders, quotaSnapshot, recordFailure, recordRetry, recordSuccess, reserveTokens, rpmLimit, struggling, tokensLastMinute, tpmLimit, useKey } from "./quota";

export type Usage = { inputTokens: number; outputTokens: number; cacheReadTokens: number; cacheWriteTokens: number; model: string; /** provider that answered (a local fallback is always free) */ provider?: string };
export type CompleteOpts = {
  system: string;
  content: string | Array<{ type: "text"; text: string } | { type: "image"; source: { type: "base64"; media_type: "image/jpeg" | "image/png" | "image/webp"; data: string } }>;
  maxTokens: number;
  /** JSON Schema for structured output (json_schema where supported, JSON mode otherwise) */
  schema?: Record<string, unknown>;
  effort?: "low" | "medium" | "high";
  purpose: "generation" | "tutor";
  /** use the quality models first (MCQs and clinical cases) */
  quality?: boolean;
  /** model whose last answer to this request was not usable: another free model of the same kind is tried first */
  avoid?: string;
};
export type CompleteResult = { text: string; usage: Usage; stop: string; ms: number };
export interface AIProvider { name: string; model: string; complete(o: CompleteOpts): Promise<CompleteResult> }

export type AIErrorKind = "missing_key" | "invalid_key" | "forbidden" | "payment_required" | "account_unavailable" | "no_credits" | "too_large" | "model_unavailable" | "rate_limited" | "server" | "timeout" | "stalled" | "network" | "bad_request";
/** Errors that mean the whole key/account cannot be used right now (skip the provider, never retry). */
const PROVIDER_WIDE: AIErrorKind[] = ["missing_key", "invalid_key", "forbidden", "payment_required", "account_unavailable"];
export class AIError extends Error {
  /** when the free allowance is used up: the time (ms epoch) at which work can continue */
  resumeAt?: number;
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

/* ------------------------------ start slots: parallel calls, requests/minute, tokens/minute ------------------------------ */
const G = globalThis as unknown as { __smleAi3?: { active: Record<string, number>; starts: Record<string, number[]>; caps: Record<string, Set<string>> } };
const P = (G.__smleAi3 ??= { active: {}, starts: {}, caps: {} });
type Slot = { ok: true; tokens: { n: number } | null; free: () => void } | { ok: false; waitMs: number };
/**
 * Takes a start slot for one model, or says how long to wait. Everything is checked and taken in one step, so
 * parallel sections can never overshoot a limit. The tutor never waits behind study-guide generation: it is not
 * counted against the parallel limit, and generation leaves it 2 requests a minute.
 */
function takeSlot(cfg: AIConfig, model: string, o: CompleteOpts): Slot {
  const id = `${cfg.provider}|${model}`;
  const now = Date.now();
  const generation = o.purpose === "generation";
  if (generation && (P.active[id] ?? 0) >= cfg.concurrency) return { ok: false, waitMs: 400 };
  const own = rpmLimit(cfg.provider, model);
  const rpm = cfg.maxRpm ? Math.min(cfg.maxRpm, own ?? cfg.maxRpm) : 0;
  const starts = (P.starts[id] = (P.starts[id] ?? []).filter((t) => now - t < 60_000));
  const limit = generation && rpm >= 10 ? rpm - 2 : rpm;
  if (limit && starts.length >= limit) return { ok: false, waitMs: 60_000 - (now - starts[starts.length - limit]) + 50 };
  const tpm = tpmLimit(cfg.provider, model);
  let tokens: { n: number } | null = null;
  if (tpm) {
    const need = Math.min(tpm, promptTokens(o) + (modelInfo(cfg.provider as ProviderId, model)?.tpmInputOnly ? 0 : o.maxTokens));
    const w = tokensLastMinute(cfg.provider, model);
    if (w.used && w.used + need > tpm) return { ok: false, waitMs: Math.max(500, 60_000 - (now - w.oldest) + 50) };
    tokens = reserveTokens(cfg.provider, model, need);
  }
  if (limit) starts.push(now);
  if (generation) P.active[id] = (P.active[id] ?? 0) + 1;
  return { ok: true, tokens, free: () => { if (generation) P.active[id] = Math.max(0, (P.active[id] ?? 1) - 1); } };
}
const promptTokens = (o: CompleteOpts) => Math.ceil((o.system.length + (typeof o.content === "string" ? o.content.length : o.content.reduce((a, x) => a + (x.type === "text" ? x.text.length : 2000 * 4), 0))) / 3.5);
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
  if (status === 401 || /API_KEY_INVALID|API key not valid|pass a valid API key|invalid api key|incorrect api key/i.test(all)) return new AIError("invalid_key", `The ${provider} API key was rejected (${status}). ${OPEN_EDITION ? 'Paste it again under "Your free AI key".' : "Check the key in .env.local."}${d ? ` ${d}` : ""}`);
  if (status === 402 || /insufficient.*(quota|credit|balance)|out of credits|requires? more credits|payment required/i.test(all)) return new AIError("payment_required", `${provider} asks for payment or credits (${status}). Nothing is purchased; this provider is skipped. ${d}`);
  if (status === 403) return new AIError("forbidden", `${provider} refused access (403) — the key may lack access to this model or region. ${d}`);
  if (status === 413 || /request too large|reduce the length|maximum context length|too many tokens/i.test(all)) return new AIError("too_large", `Request too large for ${provider}'s limits (${status}). ${d}`);
  if (status === 429) {
    // "limit: 0" = this model is not part of the free tier for this key: skip it instead of waiting for it
    if (/limit:\s*0\b|"quotaValue":\s*"0"/.test(all)) return new AIError("model_unavailable", `This model is not free for this ${provider} key (429). ${d}`);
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

/** Open models (Gemma) write their thinking into the answer between <thought> tags. */
const withoutThoughts = (t: string) => t.replace(/<thought>[\s\S]*?(?:<\/thought>|$)/g, "").trimStart();
async function openAICall(cfg: AIConfig, model: string, o: CompleteOpts): Promise<CompleteResult> {
  const capKey = `${cfg.provider}:${model}`;
  const caps = dropped(capKey);
  const info = modelInfo(cfg.provider as ProviderId, model);
  const callMs = Math.max(cfg.callTimeoutMs, info?.callMs ?? 0);
  const idleMs = Math.max(cfg.idleTimeoutMs, info?.idleMs ?? 0);
  // models that cannot think "minimally" get "low" plus room for that thinking, which counts as output
  const effort = info?.thinking === "none" ? "" : cfg.reasoningEffort === "minimal" && info?.thinking === "low" ? "low" : cfg.reasoningEffort;
  const maxTokens = Math.min(o.maxTokens + (info?.thinking === "low" ? 4096 : 0), cfg.maxOutputTokens, info?.maxOutput ?? Infinity);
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
      [caps.has("max_tokens") ? "max_completion_tokens" : "max_tokens"]: maxTokens,
    };
    if (stream && !caps.has("stream_options")) body.stream_options = { include_usage: true };
    // zero-cost guarantee enforced by OpenRouter itself: refuse any route that is not free (never dropped)
    if (cfg.provider === "openrouter") body.provider = { max_price: { prompt: 0, completion: 0, request: 0, image: 0 }, allow_fallbacks: true };
    if (effort && !caps.has("reasoning_effort")) body.reasoning_effort = caps.has("reasoning_minimal") && effort === "minimal" ? "low" : effort;
    if (info?.json === "none") { /* the prompt itself describes the JSON */ }
    else if (o.schema && !once.has("json_schema")) body.response_format = { type: "json_schema", json_schema: { name: "result", schema: portableSchema(o.schema) } };
    else if (o.schema && !once.has("json_object")) body.response_format = { type: "json_object" };

    const ctl = new AbortController();
    const total = setTimeout(() => ctl.abort(), callMs);
    const started = Date.now();
    let res: Response;
    try {
      res = await fetch(`${cfg.baseUrl}/chat/completions`, { method: "POST", headers: { authorization: `Bearer ${cfg.key}`, "content-type": "application/json" }, body: JSON.stringify(body), signal: ctl.signal });
    } catch (e) {
      clearTimeout(total);
      if (ctl.signal.aborted) throw new AIError("timeout", `No response from ${cfg.provider} within ${Math.round(callMs / 1000)} s.`);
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
        if (ctl.signal.aborted) throw new AIError("timeout", `${cfg.provider} did not finish within ${Math.round(callMs / 1000)} s.`);
        throw new AIError("network", `Connection to ${cfg.provider} dropped (${(e as Error).message}).`);
      } finally {
        clearTimeout(total);
      }
      return { text: withoutThoughts(text), stop, ms: Date.now() - started, usage: { model: usedModel, provider: cfg.provider, inputTokens: usage.prompt_tokens ?? 0, outputTokens: usage.completion_tokens ?? Math.ceil(text.length / 4), cacheReadTokens: usage.prompt_tokens_details?.cached_tokens ?? 0, cacheWriteTokens: 0 } };
    }
    try {
      await streamLines(res, idleMs, ctl, (line) => {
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
      if (ctl.signal.aborted) throw new AIError("timeout", `${cfg.provider} did not finish within ${Math.round(callMs / 1000)} s.`);
      throw new AIError("network", `Connection to ${cfg.provider} dropped (${(e as Error).message}).`);
    } finally {
      clearTimeout(total);
    }
    return { text: withoutThoughts(text), stop, ms: Date.now() - started, usage: { model: usedModel, provider: cfg.provider, inputTokens: usage.prompt_tokens ?? 0, outputTokens: usage.completion_tokens ?? Math.ceil(text.length / 4), cacheReadTokens: usage.prompt_tokens_details?.cached_tokens ?? 0, cacheWriteTokens: 0 } };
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

/** Fits a request into a model's free tokens-per-minute limit (Groq counts prompt + max output, Google the prompt); null if it cannot. */
function fit(cfg: AIConfig, model: string, o: CompleteOpts): CompleteOpts | null {
  const tpm = tpmLimit(cfg.provider, model);
  if (!tpm) return o;
  const room = tpm - promptTokens(o) - 200;
  if (modelInfo(cfg.provider as ProviderId, model)?.tpmInputOnly) return room >= 0 ? o : null;
  if (room < Math.min(1500, o.maxTokens)) return null;
  return room >= o.maxTokens ? o : { ...o, maxTokens: room };
}

/** One request to one model that already holds a slot; counts it and corrects the token estimate afterwards. */
async function callModel(cfg: AIConfig, model: string, o: CompleteOpts, slot: Extract<Slot, { ok: true }>): Promise<CompleteResult> {
  try {
    const r = cfg.provider === "ollama" ? await ollamaCall(cfg, model, o) : await openAICall(cfg, model, o);
    recordSuccess(cfg.provider, model, { inputTokens: r.usage.inputTokens, outputTokens: r.usage.outputTokens, cachedTokens: r.usage.cacheReadTokens });
    if (slot.tokens && r.usage.inputTokens) slot.tokens.n = r.usage.inputTokens + (modelInfo(cfg.provider as ProviderId, model)?.tpmInputOnly ? 0 : r.usage.outputTokens);
    return r;
  } catch (e) {
    throw toAIError(e);
  } finally {
    slot.free();
  }
}

/** The longest a request waits for a free slot before it gives up (the job then continues later). */
const MAX_WAIT_MS = 20 * 60_000;
/**
 * Free models of the same kind, best first. The first one with a free slot answers, so a full minute on one model
 * is filled by the next. A model that fails is retried a bounded number of times, then the others take over.
 */
async function askTier(cfg: AIConfig, models: { model: string; o: CompleteOpts }[], quality: boolean): Promise<CompleteResult> {
  if (cfg.provider !== "ollama" && !cfg.key) throw new AIError("missing_key", `No API key set for ${cfg.provider}. Add it to .env.local (free key: ${providerKeyUrl(cfg.provider)}).`);
  const fp = fingerprint(cfg);
  const open = models.map((m) => ({ ...m, fails: 0, limited: 0, notBefore: 0 }));
  const deadline = Date.now() + MAX_WAIT_MS;
  const lastWords = { err: null as AIError | null };
  const drop = (m: (typeof open)[number], err: AIError) => { open.splice(open.indexOf(m), 1); lastWords.err = err; };
  while (open.length) {
    let pick: { m: (typeof open)[number]; slot: Extract<Slot, { ok: true }> } | null = null;
    let wait = 5000;
    for (const m of open) {
      const pause = m.notBefore - Date.now();
      if (pause > 0) { wait = Math.min(wait, pause); continue; }
      const slot = takeSlot(cfg, m.model, m.o);
      if (slot.ok) { pick = { m, slot }; break; }
      wait = Math.min(wait, slot.waitMs);
    }
    if (!pick) {
      if (Date.now() > deadline) throw lastWords.err ?? new AIError("rate_limited", `The free ${cfg.provider} models were busy for ${MAX_WAIT_MS / 60_000} minutes.`);
      await sleep(wait * (0.85 + Math.random() * 0.3)); // jitter avoids synchronised retries; no slot is held meanwhile
      continue;
    }
    const { m, slot } = pick;
    try {
      return await callModel(cfg, m.model, m.o, slot);
    } catch (e) {
      const err = e as AIError;
      lastWords.err = err;
      recordFailure(cfg.provider, m.model, err.kind, err.message, !["network", "missing_key", "rate_limited", "no_credits", "model_unavailable"].includes(err.kind));
      const down = (until: number, why = "") => markDown(`${fp}|${m.model}`, { reason: (why + err.message).slice(0, 240), kind: err.kind, fp, model: m.model, provider: cfg.provider, until });
      if (PROVIDER_WIDE.includes(err.kind)) throw err;
      if (err.kind === "no_credits") {
        // used up until the provider's own reset (never re-tried call after call)
        down(err.retryAfterMs ? Date.now() + Math.max(DOWN_MS, err.retryAfterMs) : PROVIDER_META[cfg.provider as ProviderId]?.dailyReset === "midnight-pacific" ? nextReset(cfg.provider) : Date.now() + DOWN_MS);
        drop(m, err);
      } else if (err.kind === "model_unavailable") {
        down(Date.now() + 6 * 3600_000);
        drop(m, err);
      } else if (!err.transient) {
        drop(m, err); // e.g. this model refuses the request: another one may accept it
      } else if (quality) {
        // an overloaded quality model (5xx / no answer) is skipped for 10 minutes instead of being retried call after call
        const short = err.kind === "rate_limited" && (err.retryAfterMs ?? 99_999) <= 5000 && m.limited++ < 1;
        if (short) { recordRetry(cfg.provider, m.model); m.notBefore = Date.now() + (err.retryAfterMs ?? 0); }
        else if (err.kind === "network") throw err;
        else { down(Date.now() + (err.kind === "rate_limited" ? 60_000 : DOWN_MS), `Quality model busy (${err.kind}); another free model is used for now. `); drop(m, err); }
      } else {
        // a per-minute rate limit clears within seconds: wait it out; other models of this kind answer meanwhile
        const n = err.kind === "rate_limited" ? ++m.limited : ++m.fails;
        const max = err.kind === "rate_limited" ? 5 : open.length > 1 ? 1 : 2;
        if (n > max) drop(m, err);
        else {
          recordRetry(cfg.provider, m.model);
          const base = err.retryAfterMs ?? (err.kind === "rate_limited" ? Math.min(20_000, 4000 * 2 ** (n - 1)) : 2000 * 3 ** (n - 1));
          m.notBefore = Date.now() + Math.round(base * (0.85 + Math.random() * 0.3));
        }
      }
    }
  }
  throw lastWords.err ?? new AIError("no_credits", `${cfg.provider} has no usable model for this request right now.`);
}

/** Free models of one provider for one request, as tiers tried in order. Each model has its own daily allowance. */
export function ladder(cfg: AIConfig, want: { quality?: boolean; vision?: boolean; avoid?: string } = {}): { quality: boolean; models: string[] }[] {
  const rows = extraFreeModels() ? MODELS[cfg.provider as ProviderId] ?? [] : [];
  const role = (r: "fast" | "quality" | "backup") => rows.filter((m) => m.role === r).map((m) => m.id);
  const seen = new Set<string>();
  const tier = (ids: string[]) => {
    let list = ids.filter((id) => id && !seen.has(id));
    if (want.vision) list = list.filter((id) => modelInfo(cfg.provider as ProviderId, id)?.vision ?? cfg.provider === "gemini");
    list = [...new Set(list)];
    list.forEach((id) => seen.add(id));
    return want.avoid && list.length > 1 ? [...list.filter((id) => id !== want.avoid), ...list.filter((id) => id === want.avoid)] : list;
  };
  const best = () => { const ids = [cfg.modelQuality, ...role("quality")]; return [...ids.filter((id) => !struggling(cfg.provider, id)), ...ids.filter((id) => struggling(cfg.provider, id))]; };
  const twoModels = cfg.modelQuality !== cfg.modelFast;
  const out = want.quality && twoModels
    ? [{ quality: true, models: tier(best()) }, { quality: false, models: tier([cfg.modelFast, ...role("fast")]) }, { quality: false, models: tier(role("backup")) }]
    : [{ quality: false, models: tier([cfg.modelFast, ...role("fast").filter((id) => id !== cfg.modelQuality || !twoModels)]) }, { quality: false, models: tier(role("backup")) }, { quality: true, models: rows.length ? tier(best()) : [] }];
  // a text-only choice still needs a model that can read slide images
  if (want.vision && !out.some((t) => t.models.length)) out.push({ quality: false, models: (MODELS[cfg.provider as ProviderId] ?? []).filter((m) => m.vision && isFreeModel(cfg.provider, m.id)).map((m) => m.id) });
  return out.filter((t) => t.models.length);
}

/** One provider: walks its free models tier by tier; breakers per key and per model. */
async function tryProvider(cfg: AIConfig, o: CompleteOpts): Promise<CompleteResult> {
  const fp = fingerprint(cfg);
  useKey(cfg.provider, fp);
  const kd = downFor(`${fp}|*`);
  if (kd) throw new AIError(kd.kind as AIErrorKind, kd.reason);
  let err: AIError | null = null;
  const used: { reason: string; until: number }[] = []; // models that are used up or cooling down
  const spent = (reason: string, until: number) => used.push({ reason, until });
  for (const tier of ladder(cfg, { quality: o.quality, vision: hasImage(o), avoid: o.avoid })) {
    const ready: { model: string; o: CompleteOpts }[] = [];
    for (const model of tier.models) {
      const md = downFor(`${fp}|${model}`);
      if (md) { if (md.kind === "model_unavailable") err ??= new AIError("model_unavailable", md.reason); else spent(md.reason, md.until); continue; }
      if (exhausted(cfg.provider, model)) { spent(`The free daily allowance for ${model} on ${cfg.provider} is used up (counted by this app).`, nextReset(cfg.provider)); continue; }
      if (cfg.requireFree) {
        const el = eligibility(cfg.provider, model);
        if (!el.ok) { err ??= new AIError("bad_request", `Zero-cost policy: ${el.reason}`); continue; }
      }
      const fitted = fit(cfg, model, o);
      if (!fitted) { err ??= new AIError("too_large", `This request does not fit ${cfg.provider}'s free tokens-per-minute limit for ${model}.`); continue; }
      ready.push({ model, o: fitted });
    }
    if (!ready.length) continue;
    try {
      return await askTier(cfg, ready, tier.quality);
    } catch (e) {
      const x = toAIError(e);
      if (PROVIDER_WIDE.includes(x.kind)) {
        markDown(`${fp}|*`, { reason: x.message.slice(0, 240), kind: x.kind, fp, model: "*", provider: cfg.provider, until: Date.now() + (x.kind === "payment_required" || x.kind === "account_unavailable" ? 6 * 3600_000 : DOWN_MS) });
        throw x;
      }
      if (x.kind === "network" && !tier.quality) throw x; // no connection: the other models are behind the same one
      for (const r of ready) { const md = downFor(`${fp}|${r.model}`); if (md && md.kind !== "model_unavailable") spent(md.reason, md.until); }
      err = x;
    }
  }
  // "used up until …" is what the owner needs to know; a refusal by one small backup model is not
  if (used.length && (!err || ["too_large", "model_unavailable", "no_credits"].includes(err.kind))) err = new AIError("no_credits", used[0].reason);
  const out = err ?? new AIError("no_credits", `${cfg.provider} has no usable model for this request right now.`);
  if (used.length) out.resumeAt = Math.min(...used.map((u) => u.until));
  throw out;
}

type Note = { at: number; kind: AIErrorKind | "switch"; reason: string; fp?: string; model?: string; provider?: string; to?: string; local?: boolean };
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
export type RouteOpts = { allowed?: string[] | (() => string[]); localOnly?: boolean };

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
    const key = crypto.createHash("sha1").update(JSON.stringify([this.purpose, this.allowed(), o.quality, o.avoid, o.system, o.content, o.schema, o.maxTokens])).digest("hex");
    const existing = inflight.get(key);
    if (existing) return existing;
    const p = this.run(o).finally(() => inflight.delete(key));
    inflight.set(key, p);
    return p;
  }
  private localAllowed() {
    return this.opts.localOnly || getAISettings().mode === "local" || ollamaFallbackEnabled();
  }
  private async run(o: CompleteOpts): Promise<CompleteResult> {
    const chain = this.chain();
    if (!chain.length && !this.localAllowed()) {
      throw new AIError("bad_request", "Free cloud AI is not enabled for this account. Turn on a cloud provider in AI settings, then retry. Local fallback is off.");
    }
    let last = null as AIError | null;
    let prev = null as AIConfig | null;
    let resumeAt: number | undefined;
    for (const cfg of chain) {
      if (!this.allowed().includes(cfg.provider)) continue; // consent withdrawn while the job runs
      try {
        const r = await tryProvider(cfg, o);
        if (prev && last) pushNote(routeNotes, { at: Date.now(), kind: "switch", reason: last.message.slice(0, 240), provider: prev.provider, to: cfg.provider, model: r.usage.model });
        this.name = cfg.provider;
        this.model = r.usage.model;
        return r;
      } catch (e) {
        const err = toAIError(e);
        if (err.resumeAt) resumeAt = Math.min(resumeAt ?? Infinity, err.resumeAt);
        // "used up until tomorrow" is the useful message even when a small backup provider failed for another reason
        last = last?.kind === "no_credits" && err.kind !== "no_credits" && resumeAt ? last : err;
        prev = cfg;
      }
    }
    if (last && resumeAt) last.resumeAt = resumeAt;
    if (chain.length && last && !this.localAllowed()) throw last;
    if (chain.length && last) pushNote(fallbackNotes, { at: Date.now(), kind: last.kind, reason: last.message.slice(0, 240), fp: fingerprint(chain[0]), provider: prev?.provider, model: chain[0].modelFast, local: true });
    const local = ollamaConfig(getAIConfig());
    const r = await askTier(local, [{ model: local.modelFast, o }], false);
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
    const r = await askTier(cfg, [{ model, o: { system: "Reply with JSON only.", content: 'Reply only with this JSON: {"ok": true}', maxTokens: 300, purpose: "tutor" } }], false);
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
    return { text, stop: "end_turn", ms: 0, usage: { model: this.model, inputTokens: Math.ceil(JSON.stringify(o.content).length / 4), outputTokens: Math.ceil(text.length / 4), cacheReadTokens: 0, cacheWriteTokens: 0 } };
  }
}

/** Generation is available when any cloud provider has a key, or the local Ollama fallback is enabled. */
export function aiConfigured() {
  return providerConfigured() || cloudConfigs().length > 0 || ollamaFallbackEnabled();
}
/** Every free model on a provider's ladder with today's use and state (for the UI and the job runner). */
export function freePool(cfg: AIConfig) {
  const fp = fingerprint(cfg);
  useKey(cfg.provider, fp);
  const today = quotaSnapshot().filter((q) => q.provider === cfg.provider);
  return [...new Set([...ladder(cfg), ...ladder(cfg, { quality: true })].flatMap((t) => t.models))].map((model) => {
    const info = modelInfo(cfg.provider as ProviderId, model);
    const q = today.find((x) => x.model === model);
    const md = downFor(`${fp}|${model}`);
    const usedUp = exhausted(cfg.provider, model) || md?.kind === "no_credits";
    const limit = q?.rpd ?? info?.rpd ?? null;
    return {
      model, role: info?.role ?? (model === cfg.modelQuality ? "quality" : "fast"), used: q?.requests ?? 0, limit: limit ?? info?.rpdAbout ?? null, about: limit == null,
      state: usedUp ? "used-up" as const : md ? (md.kind === "model_unavailable" ? "unavailable" as const : "resting" as const) : "ready" as const,
      reason: md?.reason, kind: md?.kind ?? (usedUp ? "no_credits" : undefined),
      until: usedUp || md ? new Date(md?.until ?? nextReset(cfg.provider)).toISOString() : null,
    };
  });
}
/** Status for the UI: providers, models, eligibility, breakers and fallback state (never a key). */
export function aiStatus() {
  const c = getAIConfig();
  const cur = fingerprint(c);
  const last = [...fallbackNotes].reverse().find((n) => n.fp === cur); // notes about an old key are not shown
  const fallback = last && Date.now() - last.at < DOWN_MS ? { kind: last.kind, reason: last.reason, at: new Date(last.at).toISOString(), local: last.local === true } : null;
  const route = routeNotes.length && Date.now() - routeNotes[routeNotes.length - 1].at < DOWN_MS ? routeNotes[routeNotes.length - 1] : null;
  const downs = activeDowns();
  const settings = getAISettings();
  const providers = CLOUD_PROVIDERS.map((id) => {
    const cfg = cloudConfig(id);
    const meta = PROVIDER_META[id];
    const fp = cfg ? fingerprint(cfg) : "";
    const pool = cfg ? freePool(cfg) : [];
    // a provider only rests when none of its everyday models can answer
    const everyday = pool.filter((m) => m.role !== "quality" || m.model === cfg?.modelFast);
    const resting = everyday.length && everyday.every((m) => m.state !== "ready") ? [...everyday].filter((m) => m.until).sort((a, b) => a.until!.localeCompare(b.until!))[0] : undefined;
    const hasKey = meta.keyEnv.some((k) => !!process.env[k]?.trim());
    const el = cfg ? eligibility(id, cfg.modelFast) : { ok: false, reason: hasKey ? `Key present, but no model is configured (${id.toUpperCase()}_MODEL_FAST) — kept disabled until you authorise it and confirm it is free` : `No ${meta.keyEnv[0]} in .env.local` };
    return {
      id, label: meta.label, configured: !!cfg, hasKey, enabled: settings.enabled[id] !== false, eligible: el.ok, reason: el.reason,
      modelFast: cfg?.modelFast ?? "", modelQuality: cfg?.modelQuality ?? "", keyEnv: meta.keyEnv[0], keyUrl: meta.keyUrl,
      privacy: meta.privacy, privacyUrl: meta.privacyUrl, zeroCost: meta.zeroCost, zeroCostCheck: meta.zeroCostCheck,
      down: (fp ? downs.find((d) => d.fp === fp && d.model === "*") : undefined) ?? (resting ? { kind: resting.kind ?? "no_credits", reason: resting.reason ?? "All free models are used up for today.", until: Date.parse(resting.until!) } : null),
      limited: pool.filter((m) => m.state === "used-up" || m.state === "resting").map((m) => ({ model: m.model, until: m.until!, usedUp: m.state === "used-up" })),
      pool: pool.map(({ model, role, used, limit, about, state, until }) => ({ model, role, used, limit, about, state, until })),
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
    concurrency: 1, callTimeoutMs: 240_000, idleTimeoutMs: 90_000, maxRpm: 0, reasoningEffort: "", requireFree: false,
  };
}
// Local Ollama is opt-in only. A transient cloud error must never silently move a long job
// onto a slow Mac model; on a headless host there is no local model at all.
export const ollamaFallbackEnabled = () => process.env.AI_FALLBACK === "ollama";
/**
 * Router for one feature. `allowed` = cloud providers the account authorised (a function is re-read before every
 * call); `localOnly` forces Ollama. Always returns a client: without authorised providers it is local-only.
 */
export function getProvider(purpose: "generation" | "tutor", opts: RouteOpts = {}): AIProvider | null {
  // pause + monthly budget apply to every AI entry point; callers fall back to offline behaviour
  if (aiSpendBlock()) return null;
  const c = getAIConfig();
  // legacy single-provider setup with AI_PROVIDER=ollama: everything local
  if (c.provider === "ollama") return new RouterClient(purpose, { localOnly: true });
  return new RouterClient(purpose, opts);
}
