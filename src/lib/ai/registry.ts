/**
 * Capability registry for every provider/model the router may use. Facts come from the providers' official pages
 * (checked 2026-12-21) or from responses observed by this app; "observed" limits were read from real 429 errors.
 * Google no longer prints free daily limits on a public page (they are in AI Studio), so limits marked "about" come
 * from other published lists: they are shown to the owner but never used to stop a call.
 * Free-tier eligibility is fail-closed: a model is only used when its row says it is free AND the provider's own
 * condition below holds (see eligibility in config.ts).
 */
export type ProviderId = "gemini" | "groq" | "openrouter" | "xai" | "explabs" | "ollama";
export type ModelInfo = {
  id: string;
  vision: boolean;
  /** structured JSON output support */
  json: "schema" | "json-mode" | "none";
  context: number;
  maxOutput: number;
  reasoning: boolean;
  speed: "fast" | "medium" | "slow";
  /** free-tier: free on the provider's free plan; free-route: zero-priced route; local: on this Mac; paid; unknown */
  free: "free-tier" | "free-route" | "local" | "paid" | "unknown";
  rpm?: number;
  rpd?: number;
  tpm?: number;
  tpd?: number;
  /**
   * Place on the free-model ladder. Every model has its own daily allowance, so when one is used up the router moves
   * to the next: "fast" for everyday work, "quality" for MCQs and clinical cases, "backup" when the others are used up.
   * A model without a role is only used when the owner picks it.
   */
  role?: "fast" | "quality" | "backup";
  /** reported daily limit that this app has not confirmed (display only) */
  rpdAbout?: number;
  /** the tokens-per-minute limit counts the prompt only, not the answer (Google) */
  tpmInputOnly?: boolean;
  /** smallest thinking setting the model accepts; "none" = do not send one */
  thinking?: "minimal" | "low" | "none";
  /** slower models need more time than the provider default */
  callMs?: number;
  idleMs?: number;
  /** preview models may change; avoid for strict medical tasks unless nothing else is available */
  preview?: boolean;
  notes?: string;
};
export type ProviderMeta = {
  id: ProviderId;
  label: string;
  keyEnv: string[];
  keyUrl: string;
  /** what the provider says about using submitted content (shown before consent) */
  privacy: string;
  privacyUrl: string;
  /** how zero cost is guaranteed for this provider */
  zeroCost: string;
  /** "provider-side": enforced in every request; "confirm": needs the owner's confirmation; "never": no free API */
  zeroCostCheck: "provider-side" | "confirm" | "never" | "local";
  /** when free daily quotas reset */
  dailyReset: "midnight-pacific" | "rolling-24h" | "none";
  enabledByDefault: boolean;
};

export const PROVIDER_META: Record<ProviderId, ProviderMeta> = {
  gemini: {
    id: "gemini", label: "Google Gemini", keyEnv: ["AI_API_KEY", "GEMINI_API_KEY"], keyUrl: "https://aistudio.google.com/apikey",
    privacy: "On the free tier Google uses submitted content to improve its products and human reviewers may read it. Do not send identifiable patient information.",
    privacyUrl: "https://ai.google.dev/gemini-api/terms",
    zeroCost: "Free while the Google Cloud project has no billing account. This app confirmed the project is on the Free Tier from Google's own quota errors (FreeTier quota IDs).",
    zeroCostCheck: "confirm", dailyReset: "midnight-pacific", enabledByDefault: true,
  },
  groq: {
    id: "groq", label: "Groq", keyEnv: ["GROQ_API_KEY"], keyUrl: "https://console.groq.com/keys",
    privacy: "Groq does not retain inference requests by default; inputs/outputs may be logged up to 30 days for reliability or abuse investigation (opt-out in Data Controls). Data is stored in the US.",
    privacyUrl: "https://console.groq.com/docs/your-data",
    zeroCost: "The Free plan needs no payment method; charges start only after upgrading to the Developer plan with a card. Groq does not state this in a machine-checkable way, so confirm your account is on the Free plan.",
    zeroCostCheck: "confirm", dailyReset: "rolling-24h", enabledByDefault: true,
  },
  openrouter: {
    id: "openrouter", label: "OpenRouter (free routes only)", keyEnv: ["OPENROUTER_API_KEY"], keyUrl: "https://openrouter.ai/keys",
    privacy: "Prompts and completions are not logged by OpenRouter by default; the free model's own provider may log or train on data depending on your OpenRouter privacy settings.",
    privacyUrl: "https://openrouter.ai/docs/features/privacy-and-logging",
    zeroCost: "Only ':free' models or the openrouter/free router are used, never with paid fallbacks, and every request carries max_price 0 so OpenRouter refuses anything that is not free.",
    zeroCostCheck: "provider-side", dailyReset: "rolling-24h", enabledByDefault: true,
  },
  xai: {
    id: "xai", label: "xAI Grok", keyEnv: ["XAI_API_KEY"], keyUrl: "https://console.x.ai",
    privacy: "See xAI's API terms.", privacyUrl: "https://x.ai/legal",
    zeroCost: "xAI's developer API is priced per token (e.g. grok-4.7 $2/$6 per million) and no free API tier is stated. Free access to the Grok website does not include the API. Kept disabled.",
    zeroCostCheck: "never", dailyReset: "none", enabledByDefault: false,
  },
  explabs: {
    id: "explabs", label: "Experiential Labs", keyEnv: ["EXPLABS_API_KEY"], keyUrl: "",
    privacy: "Not verified.", privacyUrl: "",
    zeroCost: "Free access has not been verified. Kept disabled until you authorise it and confirm it is free.",
    zeroCostCheck: "confirm", dailyReset: "none", enabledByDefault: false,
  },
  ollama: {
    id: "ollama", label: "Ollama (this Mac)", keyEnv: [], keyUrl: "https://ollama.com",
    privacy: "Runs entirely on this Mac. Lecture text never leaves the computer.", privacyUrl: "",
    zeroCost: "Local inference: no external cost.", zeroCostCheck: "local", dailyReset: "none", enabledByDefault: true,
  },
};

export const MODELS: Record<ProviderId, ModelInfo[]> = {
  gemini: [
    { id: "gemini-3.5-flash-lite", role: "fast", vision: true, json: "schema", context: 1_000_000, maxOutput: 65_536, reasoning: true, thinking: "minimal", speed: "fast", free: "free-tier", rpm: 15, rpd: 500, tpm: 250_000, tpmInputOnly: true, notes: "Default fast model. 15 requests a minute and 500 a day, both read from Google's FreeTier quota errors." },
    { id: "gemini-3.1-flash-lite", role: "fast", vision: true, json: "schema", context: 1_000_000, maxOutput: 65_536, reasoning: true, thinking: "minimal", speed: "fast", free: "free-tier", rpm: 15, rpdAbout: 500, tpm: 250_000, tpmInputOnly: true, notes: "Separate free allowance from 3.5 Flash-Lite. Google plans to retire it on 7 May 2027." },
    { id: "gemini-helium", role: "quality", vision: true, json: "schema", context: 1_000_000, maxOutput: 65_536, reasoning: true, thinking: "low", speed: "medium", free: "free-tier", rpm: 5, rpdAbout: 20, tpm: 250_000, tpmInputOnly: true, callMs: 150_000, idleMs: 90_000, notes: "Newest free Google model (December 2026). Small daily allowance, so it is kept for MCQs and clinical cases." },
    { id: "gemini-4-hydrogen", role: "quality", vision: true, json: "schema", context: 1_000_000, maxOutput: 65_536, reasoning: true, thinking: "low", speed: "medium", free: "free-tier", rpm: 5, rpdAbout: 20, tpm: 250_000, tpmInputOnly: true, callMs: 150_000, idleMs: 90_000, notes: "Small daily allowance, kept for MCQs and clinical cases." },
    { id: "gemini-3.8-flash", role: "quality", vision: true, json: "schema", context: 1_000_000, maxOutput: 65_536, reasoning: true, thinking: "low", speed: "medium", free: "free-tier", rpm: 5, rpd: 20, tpm: 250_000, tpmInputOnly: true, callMs: 150_000, idleMs: 90_000, notes: "Higher quality, but only 20 free requests per day (observed)." },
    { id: "gemini-3.6-flash", role: "quality", vision: true, json: "schema", context: 1_000_000, maxOutput: 65_536, reasoning: true, thinking: "low", speed: "medium", free: "free-tier", rpm: 5, rpd: 20, tpm: 250_000, tpmInputOnly: true, callMs: 150_000, idleMs: 90_000, notes: "20 free requests per day (observed)." },
    { id: "gemma-4-26b-a4b-it", role: "backup", vision: false, json: "none", context: 256_000, maxOutput: 8_192, reasoning: true, thinking: "minimal", speed: "slow", free: "free-tier", rpm: 30, rpdAbout: 14_400, tpm: 16_000, tpmInputOnly: true, callMs: 300_000, idleMs: 120_000, notes: "Google's open model on the same free key. Very large daily allowance but slow; it has no paid version, so it can never cost anything." },
    { id: "gemma-4-31b-it", role: "backup", vision: false, json: "none", context: 256_000, maxOutput: 8_192, reasoning: true, thinking: "minimal", speed: "slow", free: "free-tier", rpm: 30, rpdAbout: 14_400, tpm: 16_000, tpmInputOnly: true, callMs: 300_000, idleMs: 120_000, notes: "Larger open model with the same large allowance." },
    { id: "gemini-3-flash-preview", vision: true, json: "schema", context: 1_000_000, maxOutput: 65_536, reasoning: true, speed: "medium", free: "free-tier", preview: true },
  ],
  groq: [
    { id: "openai/gpt-oss-120b", role: "quality", vision: false, json: "schema", context: 131_072, maxOutput: 65_536, reasoning: true, speed: "fast", free: "free-tier", rpm: 30, rpd: 1000, tpm: 8000, tpd: 200_000, notes: "Strongest reasoning on Groq's free plan. 8K tokens/minute limits it to short prompts." },
    { id: "openai/gpt-oss-20b", role: "fast", vision: false, json: "schema", context: 131_072, maxOutput: 65_536, reasoning: true, speed: "fast", free: "free-tier", rpm: 30, rpd: 1000, tpm: 8000, tpd: 200_000 },
    { id: "qwen/qwen3.8-27b", role: "backup", vision: true, json: "schema", context: 131_072, maxOutput: 16_384, reasoning: true, speed: "fast", free: "free-tier", rpm: 30, rpd: 1000, tpm: 8000, tpd: 200_000, preview: true, notes: "Preview model; supports up to 3 images per request." },
  ],
  openrouter: [
    { id: "openrouter/free", role: "fast", vision: true, json: "schema", context: 32_000, maxOutput: 8_000, reasoning: false, speed: "medium", free: "free-route", rpm: 20, rpd: 50, notes: "Picks a random free model per request — not consistent enough for MCQs or clinical reasoning; used only as a last cloud backup." },
  ],
  xai: [{ id: "grok-4.7", vision: true, json: "schema", context: 500_000, maxOutput: 32_000, reasoning: true, speed: "medium", free: "paid", notes: "$2/$6 per million tokens." }],
  explabs: [],
  ollama: [
    { id: "qwen2.5:7b", vision: false, json: "schema", context: 32_768, maxOutput: 8_192, reasoning: false, speed: "slow", free: "local", notes: "Default local model." },
    { id: "qwen2.5:3b", vision: false, json: "schema", context: 32_768, maxOutput: 8_192, reasoning: false, speed: "medium", free: "local", notes: "Smaller local model for light tasks." },
    { id: "qwen2.5vl:7b", vision: true, json: "schema", context: 32_768, maxOutput: 8_192, reasoning: false, speed: "slow", free: "local", notes: "Local vision model for image-only slides." },
  ],
};

export const modelInfo = (provider: ProviderId, id: string): ModelInfo | undefined => MODELS[provider]?.find((m) => m.id === id);
/** OpenRouter free routes: ':free' variants or the free router. Anything else is never used. */
export const isOpenRouterFreeRoute = (id: string) => id === "openrouter/free" || id.endsWith(":free");
