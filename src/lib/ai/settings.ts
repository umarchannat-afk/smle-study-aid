import "server-only";
/**
 * Owner-controlled AI routing settings (not secrets): routing mode, which providers are enabled, the owner's
 * free-plan confirmations and per-provider model choices. Stored in .data/ai-settings.json. Keys stay in .env.local.
 */
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "../paths";
import { PROVIDER_META, type ProviderId } from "./registry";

export type RouteMode = "auto" | "fastest" | "quality" | "economy" | "local" | "manual";
export const ROUTE_MODES: { id: RouteMode; label: string; detail: string }[] = [
  { id: "auto", label: "Auto", detail: "Best available authorised free provider for each task" },
  { id: "fastest", label: "Fastest available", detail: "Groq first when it fits, then Gemini" },
  { id: "quality", label: "Highest validated quality", detail: "Quality models first (Gemini 3.8 Flash while its daily quota lasts, then gpt-oss-120b)" },
  { id: "economy", label: "Lowest quota consumption", detail: "Provider with the most remaining free allowance first" },
  { id: "local", label: "Local only", detail: "Ollama on this Mac; nothing is sent to a cloud provider" },
  { id: "manual", label: "Manual provider", detail: "Only the provider you choose (local model as fallback)" },
];
export type AISettings = {
  mode: RouteMode;
  manual?: ProviderId;
  enabled: Partial<Record<ProviderId, boolean>>;
  /** ISO time the owner confirmed the account is on a free plan that cannot be charged */
  freeConfirmed: Partial<Record<ProviderId, string>>;
  models: Partial<Record<ProviderId, { fast?: string; quality?: string }>>;
};
const FILE = path.join(DATA_DIR, "ai-settings.json");
const defaults = (): AISettings => ({
  mode: "auto",
  enabled: Object.fromEntries(Object.values(PROVIDER_META).map((m) => [m.id, m.enabledByDefault])) as AISettings["enabled"],
  freeConfirmed: {},
  models: {},
});
const G = globalThis as unknown as { __smleAiSettings?: { mtime: number; value: AISettings } };

export function getAISettings(): AISettings {
  let mtime = 0;
  try {
    mtime = fs.statSync(FILE).mtimeMs;
  } catch {
    return defaults();
  }
  if (G.__smleAiSettings?.mtime === mtime) return G.__smleAiSettings.value;
  try {
    const raw = JSON.parse(fs.readFileSync(FILE, "utf8")) as Partial<AISettings>;
    const d = defaults();
    const value: AISettings = { ...d, ...raw, enabled: { ...d.enabled, ...raw.enabled }, freeConfirmed: { ...raw.freeConfirmed }, models: { ...raw.models } };
    G.__smleAiSettings = { mtime, value };
    return value;
  } catch {
    return defaults();
  }
}

export function saveAISettings(patch: Partial<AISettings>): AISettings {
  const cur = getAISettings();
  const next: AISettings = { ...cur, ...patch, enabled: { ...cur.enabled, ...patch.enabled }, freeConfirmed: { ...cur.freeConfirmed, ...patch.freeConfirmed }, models: { ...cur.models, ...patch.models } };
  for (const [k, v] of Object.entries(next.freeConfirmed)) if (!v) delete next.freeConfirmed[k as ProviderId];
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  const tmp = FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(next, null, 1));
  fs.renameSync(tmp, FILE);
  G.__smleAiSettings = undefined;
  return next;
}

/** Free-plan confirmation for providers whose zero cost cannot be checked programmatically (also accepted from env). */
export function freeConfirmed(p: ProviderId): boolean {
  const env = process.env[`${p.toUpperCase()}_FREE_TIER_CONFIRMED`];
  return env === "true" || !!getAISettings().freeConfirmed[p];
}
