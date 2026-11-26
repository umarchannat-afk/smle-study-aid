import "server-only";
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "../paths";
import crypto from "node:crypto";

export const PROVIDERS = ["anthropic", "openai", "gemini", "ollama"] as const;
export type ProviderName = (typeof PROVIDERS)[number];
export type AIConfig = { provider: ProviderName; model: string; baseUrl: string; key: string };
type Saved = { provider: ProviderName; model?: string; baseUrl?: string; encryptedKey?: string };
const FILE = path.join(DATA_DIR, "ai-config.json");

function encryptionKey() {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret === "change-me-to-a-long-random-string" || secret.length < 32) {
    throw new Error("Set a unique SESSION_SECRET with at least 32 characters before saving an API key.");
  }
  return crypto.createHash("sha256").update(secret).digest();
}
function readRaw(): Saved | null {
  try {
    const raw = JSON.parse(fs.readFileSync(FILE, "utf8")) as Saved & { encryptedKey?: string };
    return raw;
  } catch { return null; }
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
/** Read at call time so .env.local changes apply without stale module state. */
const envFor = (): Record<ProviderName, { key: string; model: string; baseUrl: string }> => ({
  anthropic: { key: process.env.ANTHROPIC_API_KEY ?? "", model: process.env.AI_MODEL_GENERATION || "claude-sonnet-4-5", baseUrl: "https://api.anthropic.com" },
  openai: { key: process.env.OPENAI_API_KEY ?? "", model: process.env.OPENAI_MODEL || "gpt-4.1-mini", baseUrl: process.env.OPENAI_BASE_URL || "https://api.openai.com/v1" },
  gemini: { key: process.env.GEMINI_API_KEY ?? "", model: process.env.GEMINI_MODEL || "gemini-2.5-flash", baseUrl: "https://generativelanguage.googleapis.com/v1beta" },
  ollama: { key: "", model: process.env.OLLAMA_MODEL || "qwen2.5:7b", baseUrl: process.env.OLLAMA_BASE_URL || "http://127.0.0.1:11434" },
});
export function getAIConfig(): AIConfig {
  const saved = readRaw();
  const provider = saved?.provider ?? (PROVIDERS.includes(process.env.AI_PROVIDER as ProviderName) ? process.env.AI_PROVIDER as ProviderName : "anthropic");
  const base = envFor()[provider];
  let key = base.key;
  try { if (saved?.encryptedKey) key = decrypt(saved.encryptedKey); } catch { key = ""; }
  return { provider, model: saved?.model || base.model, baseUrl: saved?.baseUrl || base.baseUrl, key };
}
export function saveAIConfig(input: { provider: ProviderName; key?: string; model?: string; baseUrl?: string }) {
  const previous = readRaw();
  const priorKey = previous?.provider === input.provider && previous.encryptedKey ? decrypt(previous.encryptedKey) : "";
  const key = input.key?.trim() || priorKey || envFor()[input.provider].key;
  const baseUrl = input.baseUrl?.trim() || envFor()[input.provider].baseUrl;
  const parsedUrl = new URL(baseUrl);
  if (parsedUrl.username || parsedUrl.password || parsedUrl.search || parsedUrl.hash) throw new Error("Provider URL must not contain credentials, query parameters or fragments.");
  const data: Saved = { provider: input.provider, model: input.model?.trim() || envFor()[input.provider].model, baseUrl, encryptedKey: encrypt(key) };
  fs.mkdirSync(path.dirname(FILE), { recursive: true, mode: 0o700 });
  const tmp = FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(data), { mode: 0o600 });
  fs.renameSync(tmp, FILE);
  try { fs.chmodSync(FILE, 0o600); } catch { /* best-effort file permissions */ }
  return { provider: data.provider, model: data.model, hasKey: !!key };
}
export function providerConfigured(config = getAIConfig()) {
  return config.provider === "ollama" || !!config.key;
}
