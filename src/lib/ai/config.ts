import "server-only";
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "../paths";
import crypto from "node:crypto";

/**
 * One AI configuration for every AI feature (study guide sections, tutor, flashcards, MCQs, clinical cases, games).
 * Hosted providers speak the OpenAI-compatible Chat Completions API; Ollama is the offline fallback.
 * Env vars (see .env.example): AI_PROVIDER, AI_BASE_URL, AI_API_KEY, AI_MODEL_FAST, AI_MODEL_QUALITY,
 * AI_CONCURRENCY, AI_CALL_TIMEOUT_MS, AI_IDLE_TIMEOUT_MS, AI_MAX_RPM, AI_MAX_OUTPUT_TOKENS, AI_MAX_PROMPT_CHARS.
 */
export const PROVIDERS = ["gemini", "openai", "groq", "openrouter", "ollama"] as const;
export type ProviderName = (typeof PROVIDERS)[number];
export type AIConfig = {
  provider: ProviderName;
  baseUrl: string;
  key: string;
  /** model used for every section/tutor call */
  modelFast: string;
  /** model used only when a fast-model answer fails validation */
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
  gemini: { baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai", fast: "gemini-3.5-flash-lite", quality: "gemini-3.8-flash", keyEnv: "GEMINI_API_KEY", rpm: 10, concurrency: 4, callMs: 60_000, idleMs: 30_000, reasoning: "minimal", keyUrl: "https://aistudio.google.com/apikey" },
  openai: { baseUrl: "https://api.openai.com/v1", fast: "gpt-4.1-mini", quality: "gpt-4.1", keyEnv: "OPENAI_API_KEY", rpm: 0, concurrency: 4, callMs: 60_000, idleMs: 30_000, reasoning: "", keyUrl: "https://platform.openai.com/api-keys" },
  groq: { baseUrl: "https://api.groq.com/openai/v1", fast: "llama-3.1-8b-instant", quality: "llama-3.3-70b-versatile", keyEnv: "GROQ_API_KEY", rpm: 30, concurrency: 4, callMs: 60_000, idleMs: 30_000, reasoning: "", keyUrl: "https://console.groq.com/keys" },
  openrouter: { baseUrl: "https://openrouter.ai/api/v1", fast: "meta-llama/llama-3.3-70b-instruct:free", quality: "meta-llama/llama-3.3-70b-instruct:free", keyEnv: "OPENROUTER_API_KEY", rpm: 20, concurrency: 4, callMs: 60_000, idleMs: 30_000, reasoning: "", keyUrl: "https://openrouter.ai/keys" },
  // local model: one request at a time on the GPU, long first-token waits while other requests run
  ollama: { baseUrl: "http://127.0.0.1:11434", fast: "qwen2.5:7b", quality: "qwen2.5:7b", keyEnv: "", rpm: 0, concurrency: 1, callMs: 900_000, idleMs: 600_000, reasoning: "", keyUrl: "" },
};
export const providerKeyUrl = (p: ProviderName) => DEFAULTS[p].keyUrl;

/** Models that cost nothing on the provider's free tier (used for the $0 cost estimate and auto-start). */
const FREE_MODELS = new Set(["gemini-3.5-flash-lite", "gemini-3.6-flash", "gemini-3.8-flash", "gemini-4-hydrogen", "gemini-2.5-flash-lite", "gemini-2.5-flash"]);
export function isFreeModel(provider: ProviderName, model: string) {
  return provider === "ollama" || FREE_MODELS.has(model) || (provider === "openrouter" && model.endsWith(":free"));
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
  let key = (sameAsEnv ? process.env.AI_API_KEY : "") || (d.keyEnv ? process.env[d.keyEnv] ?? "" : "");
  try {
    if (saved?.encryptedKey) key = decrypt(saved.encryptedKey);
  } catch {
    key = "";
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
    maxOutputTokens: num(process.env.AI_MAX_OUTPUT_TOKENS, 8192),
    maxPromptChars: num(process.env.AI_MAX_PROMPT_CHARS, 30_000),
    reasoningEffort: process.env.AI_REASONING_EFFORT ?? d.reasoning,
    requireFree: (process.env.AI_REQUIRE_FREE ?? "true") !== "false",
  };
}

export function saveAIConfig(input: { provider: ProviderName; key?: string; model?: string; baseUrl?: string }) {
  const previous = readRaw();
  const priorKey = previous?.provider === input.provider && previous.encryptedKey ? decrypt(previous.encryptedKey) : "";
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

/** Cloud processing needs the user's explicit authorisation; otherwise the local model is used. */
export function cloudAllowed(profile: { cloudConsent?: boolean } | undefined, cfg: Pick<AIConfig, "provider"> = getAIConfig()) {
  return cfg.provider === "ollama" || !!profile?.cloudConsent;
}
