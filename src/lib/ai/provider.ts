/** Server-only AI adapters. Provider credentials never cross the server boundary. */
import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { getAIConfig, providerConfigured } from "./config";

export type Usage = { inputTokens: number; outputTokens: number; cacheReadTokens: number; cacheWriteTokens: number; model: string };
export type CompleteOpts = {
  system: string;
  content: string | Array<{ type: "text"; text: string } | { type: "image"; source: { type: "base64"; media_type: "image/jpeg" | "image/png" | "image/webp"; data: string } }>;
  maxTokens: number;
  /** Optional JSON Schema; providers that support constrained decoding (Ollama) enforce it while generating. */
  schema?: Record<string, unknown>;
  effort?: "low" | "medium" | "high";
  purpose: "generation" | "tutor";
};
export type CompleteResult = { text: string; usage: Usage; stop: string };
export interface AIProvider { name: string; model: string; complete(o: CompleteOpts): Promise<CompleteResult> }

/** Conservative estimate rates per 1M tokens; unknown models use the safer upper estimate. */
export const PRICING: Record<string, { input: number; output: number; cacheRead: number }> = {
  "claude-opus-5-5": { input: 4, output: 20, cacheRead: 0.2 }, "claude-sonnet-5-5": { input: 2, output: 10, cacheRead: 0.1 },
  "claude-sonnet-4-5": { input: 3, output: 15, cacheRead: 0.3 }, "gpt-4.1-mini": { input: 0.4, output: 1.6, cacheRead: 0 },
  "gemini-2.5-flash": { input: 0.3, output: 2.5, cacheRead: 0 }, "mock-model": { input: 0, output: 0, cacheRead: 0 },
};
export function costUsd(u: Usage) {
  const c = getAIConfig();
  if (c.provider === "ollama") return 0;
  const p = PRICING[u.model] ?? { input: 5, output: 25, cacheRead: 1 };
  return (u.inputTokens * p.input + u.outputTokens * p.output + u.cacheReadTokens * p.cacheRead + u.cacheWriteTokens * p.input * 1.25) / 1e6;
}
export function estimateCostUsd(model: string, inputTokens: number, outputTokens: number) {
  const c = getAIConfig();
  if (c.provider === "ollama") return 0;
  const p = PRICING[model] ?? { input: 5, output: 25, cacheRead: 1 };
  return (inputTokens * p.input * 1.5 + outputTokens * p.output) / 1e6;
}

function asBlocks(content: CompleteOpts["content"]) { return typeof content === "string" ? [{ type: "text" as const, text: content }] : content; }
function asText(content: CompleteOpts["content"]) { return typeof content === "string" ? content : content.map((x) => x.type === "text" ? x.text : "[image attached]").join("\n"); }
async function responseJson(res: Response): Promise<any> {
  const body = await res.json().catch(() => ({})) as { error?: { message?: string } | string };
  if (!res.ok) {
    const detail = typeof body.error === "string" ? body.error : body.error?.message;
    const kind = res.status === 401 || res.status === 403 ? "Invalid or unauthorised API key" : res.status === 402 ? "Insufficient credits" : res.status === 404 ? "Model or endpoint not found" : res.status === 429 ? "Rate limited — wait and retry" : res.status >= 500 ? "Provider server error" : "Provider request failed";
    throw new Error(`${kind} (${res.status})${detail ? `: ${detail.slice(0, 300)}` : ""}`);
  }
  return body;
}

class ConfiguredProvider implements AIProvider {
  name: string;
  constructor(private config: ReturnType<typeof getAIConfig>, private purpose: "generation" | "tutor") { this.name = config.provider; this.model = config.model; }
  model: string;
  /** Controlled retries: only transient server/network errors, at most 2 retries with exponential backoff. */
  async complete(o: CompleteOpts): Promise<CompleteResult> {
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.once(o);
      } catch (e) {
        const msg = (e as Error).message;
        const transient = /\(5\d\d\)|Rate limited|Cannot reach|fetch failed|ECONNRESET/.test(msg);
        if (!transient || attempt >= 2) throw e;
        await new Promise((r) => setTimeout(r, 3000 * 3 ** attempt));
      }
    }
  }
  private async once(o: CompleteOpts): Promise<CompleteResult> {
    const model = this.purpose === "tutor" && process.env.AI_MODEL_TUTOR ? process.env.AI_MODEL_TUTOR : this.config.model;
    if (this.name === "anthropic") {
      const client = new Anthropic({ apiKey: this.config.key, maxRetries: 1 });
      const msg = await client.messages.create({ model, max_tokens: o.maxTokens, system: o.system, messages: [{ role: "user", content: asBlocks(o.content) as never }] });
      return { text: msg.content.map((b) => b.type === "text" ? b.text : "").join(""), stop: msg.stop_reason ?? "unknown", usage: { model: msg.model, inputTokens: msg.usage.input_tokens, outputTokens: msg.usage.output_tokens, cacheReadTokens: 0, cacheWriteTokens: 0 } };
    }
    if (this.name === "openai") {
      const parts = asBlocks(o.content).map((b) => b.type === "text" ? { type: "text", text: b.text } : ({ type: "image_url", image_url: { url: `data:${b.source.media_type};base64,${b.source.data}` } }));
      const body = await responseJson(await fetch(`${this.config.baseUrl.replace(/\/$/, "")}/chat/completions`, { method: "POST", headers: { authorization: `Bearer ${this.config.key}`, "content-type": "application/json" }, body: JSON.stringify({ model, max_tokens: o.maxTokens, messages: [{ role: "system", content: o.system }, { role: "user", content: parts.length === 1 && parts[0].type === "text" ? parts[0].text : parts }] }) }));
      const c = body.choices?.[0]; const u = body.usage ?? {};
      return { text: c?.message?.content ?? "", stop: c?.finish_reason ?? "unknown", usage: { model: body.model ?? model, inputTokens: u.prompt_tokens ?? 0, outputTokens: u.completion_tokens ?? 0, cacheReadTokens: 0, cacheWriteTokens: 0 } };
    }
    if (this.name === "gemini") {
      const parts = asBlocks(o.content).map((b) => b.type === "text" ? { text: b.text } : ({ inline_data: { mime_type: b.source.media_type, data: b.source.data } }));
      const body = await responseJson(await fetch(`${this.config.baseUrl.replace(/\/$/, "")}/models/${encodeURIComponent(model)}:generateContent`, { method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": this.config.key }, body: JSON.stringify({ system_instruction: { parts: [{ text: o.system }] }, contents: [{ role: "user", parts }], generationConfig: { maxOutputTokens: o.maxTokens } }) }));
      const u = body.usageMetadata ?? {};
      return { text: (body.candidates?.[0]?.content?.parts ?? []).map((x: { text?: string }) => x.text ?? "").join(""), stop: body.candidates?.[0]?.finishReason ?? "unknown", usage: { model, inputTokens: u.promptTokenCount ?? 0, outputTokens: u.candidatesTokenCount ?? 0, cacheReadTokens: 0, cacheWriteTokens: 0 } };
    }
    // Ollama: JSON mode, a context window large enough for lecture chunks, and a hard timeout per request.
    const numCtx = Number(process.env.OLLAMA_NUM_CTX || 16384);
    let res: Response;
    try {
      res = await fetch(`${this.config.baseUrl.replace(/\/$/, "")}/api/chat`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        signal: AbortSignal.timeout(Number(process.env.OLLAMA_TIMEOUT_MS || 900_000)),
        body: JSON.stringify({ model: typeof o.content !== "string" && o.content.some((x) => x.type === "image") && process.env.OLLAMA_VISION_MODEL ? process.env.OLLAMA_VISION_MODEL : model, stream: false, format: o.schema ?? "json", keep_alive: "30m", messages: [{ role: "system", content: o.system }, { role: "user", content: asText(o.content), images: typeof o.content === "string" ? undefined : o.content.filter((x) => x.type === "image").map((x) => x.type === "image" ? x.source.data : "") }], options: { num_predict: Math.min(o.maxTokens, numCtx - 2048), num_ctx: numCtx, temperature: 0.4 } }),
      });
    } catch (e) {
      const n = (e as Error).name;
      throw new Error(n === "TimeoutError" ? "The local Ollama model took too long to answer (timeout). Try a smaller model or retry." : `Cannot reach Ollama at ${this.config.baseUrl}. Open the Ollama app (or run "ollama serve") and try again.`);
    }
    if (res.status === 404) throw new Error(`Ollama model "${model}" is not installed. Run: ollama pull ${model}`);
    const body = await responseJson(res);
    const u = body.prompt_eval_count ?? 0;
    return { text: body.message?.content ?? "", stop: body.done_reason ?? "unknown", usage: { model: body.model ?? model, inputTokens: u, outputTokens: body.eval_count ?? 0, cacheReadTokens: 0, cacheWriteTokens: 0 } };
  }
}

export class MockProvider implements AIProvider {
  name = "mock"; model = "mock-model";
  constructor(private responder: (o: CompleteOpts) => string) {}
  async complete(o: CompleteOpts): Promise<CompleteResult> { const text = this.responder(o); return { text, stop: "end_turn", usage: { model: this.model, inputTokens: Math.ceil(JSON.stringify(o.content).length / 4), outputTokens: Math.ceil(text.length / 4), cacheReadTokens: 0, cacheWriteTokens: 0 } }; }
}
export function aiConfigured() { return providerConfigured(); }
export function getProvider(purpose: "generation" | "tutor"): AIProvider | null {
  const config = getAIConfig();
  return providerConfigured(config) ? new ConfiguredProvider(config, purpose) : null;
}
