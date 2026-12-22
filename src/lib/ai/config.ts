import "server-only";
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "../paths";
import crypto from "node:crypto";
import { isOpenRouterFreeRoute, modelInfo, PROVIDER_META, type ProviderId } from "./registry";
import { freeConfirmed, getAISettings } from "./settings";

/**
 * One AI configuration for every AI feature (study guide sections, tutor, flashcards, MCQs, clinical cases, games).
 * Hosted providers speak the OpenAI-compatible Chat Completions API; Ollama is the offline fallback.
 * Env vars (see .env.example): AI_PROVIDER, AI_BASE_URL, AI_API_KEY, AI_MODEL_FAST, AI_MODEL_QUALITY,
 * AI_CONCURRENCY, AI_CALL_TIMEOUT_MS, AI_IDLE_TIMEOUT_MS, AI_MAX_RPM, AI_MAX_OUTPUT_TOKENS, AI_MAX_PROMPT_CHARS.
 */
export const PROVIDERS = ["gemini", "groq", "openrouter", "xai", "explabs", "openai", "ollama"] as const;
/** Cloud providers the router can use (in default priority order). */
export const CLOUD_PROVIDERS = ["gemini", "groq", "openrouter", "xai", "explabs"] as const;
export type CloudProvider = (typeof CLOUD_PROVIDERS)[number];
export type ProviderName = (typeof PROVIDERS)[number];
export type AIConfig = {
  provider: ProviderName;
  baseUrl: string;
  key: string;
  /** model used for every section/tutor call */
  modelFast: string;
  /** model used for MCQs and clinical cases */
  modelQuality: string;
  /** kept for older call sites: the fast model */
  model: string;
  concurrency: number;
  callTimeoutMs: number;
  idleTimeoutMs: number;
  maxRpm: number;
  maxOutputTokens: number;
  maxPromptChars: number;
  reasoningEffort: string;
  /** zero-cost guard: refuse any model that is not on the free list */
  requireFree: boolean;
};
type Saved = { provider: ProviderName; model?: string; baseUrl?: string; encryptedKey?: string };
const FILE = path.join(DATA_DIR, "ai-config.json");

/** Provider defaults. Free-tier friendly: Gemini models below are free on Google AI Studio's free tier. */
const DEFAULTS: Record<ProviderName, { baseUrl: string; fast: string; quality: string; keyEnv: string; rpm: number; concurrency: number; callMs: number; idleMs: number; reasoning: string; keyUrl: string }> = {
  gemini: { baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai", fast: "gemini-3.5-flash-lite", quality: "gemini-3.8-flash", keyEnv: "GEMINI_API_KEY", rpm: 15, concurrency: 4, callMs: 120_000, idleMs: 45_000, reasoning: "minimal", keyUrl: "https://aistudio.google.com/apikey" },
  openai: { baseUrl: "https://api.openai.com/v1", fast: "gpt-4.1-mini", quality: "gpt-4.1", keyEnv: "OPENAI_API_KEY", rpm: 0, concurrency: 4, callMs: 60_000, idleMs: 30_000, reasoning: "", keyUrl: "https://platform.openai.com/api-keys" },
  groq: { baseUrl: "https://api.groq.com/openai/v1", fast: "openai/gpt-oss-20b", quality: "openai/gpt-oss-120b", keyEnv: "GROQ_API_KEY", rpm: 28, concurrency: 2, callMs: 60_000, idleMs: 30_000, reasoning: "low", keyUrl: "https://console.groq.com/keys" },
  openrouter: { baseUrl: "https://openrouter.ai/api/v1", fast: "openrouter/free", quality: "openrouter/free", keyEnv: "OPENROUTER_API_KEY", rpm: 18, concurrency: 2, callMs: 90_000, idleMs: 45_000, reasoning: "", keyUrl: "https://openrouter.ai/keys" },
  xai: { baseUrl: "https://api.x.ai/v1", fast: "grok-4.7", quality: "grok-4.7", keyEnv: "XAI_API_KEY", rpm: 0, concurrency: 2, callMs: 60_000, idleMs: 30_000, reasoning: "", keyUrl: "https://console.x.ai" },
  explabs: { baseUrl: "", fast: "", quality: "", keyEnv: "EXPLABS_API_KEY", rpm: 0, concurrency: 2, callMs: 60_000, idleMs: 30_000, reasoning: "", keyUrl: "" },
  // local model: one request at a time on the GPU, long first-token waits while other requests run
  ollama: { baseUrl: "http://127.0.0.1:11434", fast: "qwen2.5:7b", quality: "qwen2.5:7b", keyEnv: "", rpm: 0, concurrency: 1, callMs: 900_000, idleMs: 600_000, reasoning: "", keyUrl: "" },
};
export const providerKeyUrl = (p: ProviderName) => DEFAULTS[p].keyUrl;
/** Longest answer asked for. Google's free limits count only the prompt, so a long answer costs nothing extra there. */
const defaultMaxOutput = (p: ProviderName) => (p === "gemini" ? 20_480 : 8192);
/** The other free models of a provider take over when the chosen one is used up. AI_EXTRA_FREE_MODELS=false pins the chosen two. */
export const extraFreeModels = () => (process.env.AI_EXTRA_FREE_MODELS ?? "true") !== "false";

/**
 * Fail-closed zero-cost rule per provider (see registry.ts for the sources):
 * gemini — free-tier models only (the project must have no billing; verified from Google's FreeTier quota errors);
 * groq — free-plan models only, and only after the owner confirms the account is on the Free plan;
 * openrouter — ':free' routes / openrouter/free only, each request capped at max_price 0 by OpenRouter itself;
 * xai — never (no free API); explabs — only when the owner confirms it is free; ollama — local, always free.
 */
export function isFreeModel(provider: ProviderName, model: string) {
  if (provider === "ollama") return true;
  if (provider === "openrouter") return isOpenRouterFreeRoute(model);
  if (provider === "gemini") return modelInfo("gemini", model)?.free === "free-tier" || GEMINI_FREE_EXTRA.has(model);
  if (provider === "groq") return modelInfo("groq", model)?.free === "free-tier" && freeConfirmed("groq");
  if (provider === "explabs") return freeConfirmed("explabs");
  return false;
}
const GEMINI_FREE_EXTRA = new Set(["gemini-2.5-flash-lite", "gemini-2.5-flash", "gemini-3.7-flash", "gemini-3.5-flash"]);
/** Why a provider/model may or may not be used right now (for the router and the Control Centre). */
export function eligibility(provider: ProviderName, model: string): { ok: boolean; reason: string } {
  const meta = PROVIDER_META[provider as ProviderId];
  if (provider !== "ollama" && getAISettings().enabled[provider as ProviderId] === false) return { ok: false, reason: "Disabled in AI Control Centre" };
  if (meta?.zeroCostCheck === "never" && (process.env.AI_REQUIRE_FREE ?? "true") !== "false") return { ok: false, reason: meta.zeroCost };
  if ((process.env.AI_REQUIRE_FREE ?? "true") !== "false" && !isFreeModel(provider, model)) {
    if (provider === "groq" && modelInfo("groq", model)?.free === "free-tier") return { ok: false, reason: "Confirm in AI Control Centre that your Groq account is on the Free plan (no payment method)" };
    if (provider === "explabs") return { ok: false, reason: "Not verified as free — disabled until you authorise and confirm it" };
    return { ok: false, reason: `"${model}" is not a verified free model on ${meta?.label ?? provider}` };
  }
  return { ok: true, reason: "Eligible (zero cost)" };
}

function encryptionKey() {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret === "change-me-to-a-long-random-string" || secret.length < 32) {
    throw new Error("Set a unique SESSION_SECRET with at least 32 characters before saving an API key.");
  }
  return crypto.createHash("sha256").update(secret).digest();
}
function readRaw(): Saved | null {
  try {
    const raw = JSON.parse(fs.readFileSync(FILE, "utf8")) as Saved;
    return PROVIDERS.includes(raw.provider) ? raw : null;
  } catch {
    return null;
  }
}
function decrypt(value?: string) {
  if (!value) return "";
  const [ivHex, tagHex, body] = value.split(":");
  const decipher = crypto.createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(ivHex, "hex"));
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  return Buffer.concat([decipher.update(Buffer.from(body, "hex")), decipher.final()]).toString("utf8");
}
function encrypt(value: string) {
  if (!value) return undefined;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const body = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return `${iv.toString("hex")}:${cipher.getAuthTag().toString("hex")}:${body.toString("hex")}`;
}
const num = (v: string | undefined, d: number) => (v && Number.isFinite(Number(v)) ? Number(v) : d);

/** Read at call time so .env.local changes apply without stale module state. */
export function getAIConfig(): AIConfig {
  const saved = readRaw();
  const envProvider = PROVIDERS.includes(process.env.AI_PROVIDER as ProviderName) ? (process.env.AI_PROVIDER as ProviderName) : "gemini";
  const provider = saved?.provider ?? envProvider;
  const d = DEFAULTS[provider];
  const sameAsEnv = provider === envProvider;
  const envKey = (sameAsEnv ? process.env.AI_API_KEY : "") || (d.keyEnv ? process.env[d.keyEnv] ?? "" : "");
  let key = envKey;
  // a key in .env.local wins; a saved key is used only when there is none and it still decrypts (SESSION_SECRET rotation)
  if (!envKey && saved?.encryptedKey) {
    try {
      key = decrypt(saved.encryptedKey);
    } catch {
      key = "";
    }
  }
  const legacyOllama = provider === "ollama" ? process.env.OLLAMA_MODEL : undefined;
  const modelFast = saved?.model || (sameAsEnv && process.env.AI_MODEL_FAST) || legacyOllama || d.fast;
  const modelQuality = (sameAsEnv && process.env.AI_MODEL_QUALITY) || (provider === "ollama" ? modelFast : d.quality);
  const baseUrl = (saved?.baseUrl || (sameAsEnv && process.env.AI_BASE_URL) || (provider === "ollama" && process.env.OLLAMA_BASE_URL) || d.baseUrl).replace(/\/+$/, "");
  return {
    provider, baseUrl, key: key.trim(), modelFast, modelQuality, model: modelFast,
    concurrency: Math.max(1, num(process.env.AI_CONCURRENCY, d.concurrency)),
    callTimeoutMs: num(process.env.AI_CALL_TIMEOUT_MS, d.callMs),
    idleTimeoutMs: num(process.env.AI_IDLE_TIMEOUT_MS, d.idleMs),
    maxRpm: num(process.env.AI_MAX_RPM, d.rpm),
    maxOutputTokens: num(process.env.AI_MAX_OUTPUT_TOKENS, defaultMaxOutput(provider)),
    maxPromptChars: num(process.env.AI_MAX_PROMPT_CHARS, 30_000),
    reasoningEffort: process.env.AI_REASONING_EFFORT ?? d.reasoning,
    requireFree: (process.env.AI_REQUIRE_FREE ?? "true") !== "false",
  };
}

export function saveAIConfig(input: { provider: ProviderName; key?: string; model?: string; baseUrl?: string }) {
  const previous = readRaw();
  let priorKey = "";
  if (!input.key?.trim() && previous?.provider === input.provider && previous.encryptedKey) {
    try {
      priorKey = decrypt(previous.encryptedKey);
    } catch {
      priorKey = ""; // saved with an older SESSION_SECRET
    }
  }
  const d = DEFAULTS[input.provider];
  const key = input.key?.trim() || priorKey || (d.keyEnv ? process.env[d.keyEnv] ?? "" : "") || (process.env.AI_PROVIDER === input.provider ? process.env.AI_API_KEY ?? "" : "");
  const baseUrl = input.baseUrl?.trim() || d.baseUrl;
  const parsedUrl = new URL(baseUrl);
  if (parsedUrl.username || parsedUrl.password || parsedUrl.search || parsedUrl.hash) throw new Error("Provider URL must not contain credentials, query parameters or fragments.");
  const data: Saved = { provider: input.provider, model: input.model?.trim() || d.fast, baseUrl, encryptedKey: encrypt(key) };
  fs.mkdirSync(path.dirname(FILE), { recursive: true, mode: 0o700 });
  const tmp = FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(data), { mode: 0o600 });
  fs.renameSync(tmp, FILE);
  try {
    fs.chmodSync(FILE, 0o600);
  } catch {
    /* best-effort file permissions */
  }
  return { provider: data.provider, model: data.model, hasKey: !!key };
}

export function providerConfigured(config: Pick<AIConfig, "provider" | "key"> = getAIConfig()) {
  return config.provider === "ollama" || !!config.key;
}

type ConsentProfile = { cloudConsent?: boolean; cloudProviders?: string[] } | undefined;
/** Cloud providers this account authorised (per provider). The older single consent meant Google Gemini. */
export function allowedProviders(profile: ConsentProfile): CloudProvider[] {
  const list = profile?.cloudProviders ?? (profile?.cloudConsent ? ["gemini"] : []);
  return list.filter((p): p is CloudProvider => (CLOUD_PROVIDERS as readonly string[]).includes(p));
}
/** Cloud processing needs the user's explicit authorisation per provider; otherwise the local model is used. */
export function cloudAllowed(profile: ConsentProfile, cfg: Pick<AIConfig, "provider"> = getAIConfig()) {
  return cfg.provider === "ollama" || allowedProviders(profile).includes(cfg.provider as CloudProvider);
}

const num2 = (v: string | undefined) => (v && Number.isFinite(Number(v)) ? Number(v) : undefined);
/** Config for one cloud provider from .env.local (AI_* applies to AI_PROVIDER; others use <PROVIDER>_*), or null without a key. */
export function cloudConfig(provider: CloudProvider): AIConfig | null {
  const primary = getAIConfig();
  if (primary.provider === provider) {
    const m = getAISettings().models[provider];
    return primary.key ? { ...primary, modelFast: m?.fast || primary.modelFast, modelQuality: m?.quality || primary.modelQuality, model: m?.fast || primary.modelFast } : null;
  }
  const d = DEFAULTS[provider];
  const P = provider.toUpperCase();
  const key = (process.env[d.keyEnv] ?? "").trim();
  if (!key) return null;
  const m = getAISettings().models[provider];
  const fast = m?.fast || process.env[`${P}_MODEL_FAST`] || d.fast;
  const baseUrl = (process.env[`${P}_BASE_URL`] || d.baseUrl).replace(/\/+$/, "");
  if (!fast || !baseUrl) return null;
  return {
    provider, baseUrl, key, modelFast: fast, modelQuality: m?.quality || process.env[`${P}_MODEL_QUALITY`] || d.quality || fast, model: fast,
    concurrency: Math.max(1, num2(process.env[`${P}_CONCURRENCY`]) ?? d.concurrency),
    callTimeoutMs: num2(process.env[`${P}_CALL_TIMEOUT_MS`]) ?? d.callMs,
    idleTimeoutMs: num2(process.env[`${P}_IDLE_TIMEOUT_MS`]) ?? d.idleMs,
    maxRpm: num2(process.env[`${P}_MAX_RPM`]) ?? d.rpm,
    maxOutputTokens: num(process.env.AI_MAX_OUTPUT_TOKENS, defaultMaxOutput(provider)),
    maxPromptChars: num(process.env.AI_MAX_PROMPT_CHARS, 30_000),
    reasoningEffort: process.env[`${P}_REASONING_EFFORT`] ?? d.reasoning,
    requireFree: (process.env.AI_REQUIRE_FREE ?? "true") !== "false",
  };
}
/** Every cloud provider that has a key in .env.local. */
export function cloudConfigs(): AIConfig[] {
  return CLOUD_PROVIDERS.map(cloudConfig).filter((c): c is AIConfig => !!c);
}
