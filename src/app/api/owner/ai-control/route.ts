/**
 * AI Control Centre API (owner or administrator only). Returns provider status, quota and usage — never keys.
 * POST actions change routing settings (stored in .data/ai-settings.json), test one provider, or reset breakers.
 */
import { z } from "zod";
import { getViewer, isOwnerUser } from "@/lib/auth/session";
import { err, json } from "@/lib/api";
import { readDB } from "@/lib/db/store";
import { CLOUD_PROVIDERS, eligibility, isFreeModel, PROVIDERS, type ProviderName } from "@/lib/ai/config";
import { aiStatus, resetPrimaryDown, testProvider } from "@/lib/ai/provider";
import { activeDowns, quotaSnapshot } from "@/lib/ai/quota";
import { MODELS, PROVIDER_META, type ProviderId } from "@/lib/ai/registry";
import { getAISettings, ROUTE_MODES, saveAISettings } from "@/lib/ai/settings";
import { listAllJobs } from "@/lib/ai/jobs";

async function admin() {
  const v = await getViewer();
  return v && (isOwnerUser(v.user) || v.user.role === "admin") ? v : null;
}

async function ollamaInfo() {
  const base = (process.env.OLLAMA_BASE_URL || "http://127.0.0.1:11434").replace(/\/+$/, "");
  try {
    const ctl = AbortSignal.timeout(1500);
    const [tags, ps] = await Promise.all([fetch(`${base}/api/tags`, { signal: ctl }).then((r) => r.json()), fetch(`${base}/api/ps`, { signal: ctl }).then((r) => r.json()).catch(() => ({ models: [] }))]);
    return { reachable: true, installed: (tags.models ?? []).map((m: { name: string; size?: number }) => ({ name: m.name, sizeGb: m.size ? Math.round((m.size / 1e9) * 10) / 10 : null })), loaded: (ps.models ?? []).map((m: { name: string }) => m.name) };
  } catch {
    return { reachable: false, installed: [], loaded: [] };
  }
}

export async function GET() {
  if (!(await admin())) return err(403, "Administrator only");
  const today = new Date().toISOString().slice(0, 10);
  const rows = readDB().usage.filter((u) => u.createdAt.startsWith(today) && u.ok);
  const byModel: Record<string, { provider: string; model: string; requests: number; inputTokens: number; outputTokens: number; costUsd: number }> = {};
  for (const u of rows) {
    const prov = u.provider ?? (/^(qwen|llama|mistral|gemma|phi)/i.test(u.model) ? "ollama" : "gemini");
    const k = `${prov}|${u.model}`;
    const e = (byModel[k] ??= { provider: prov, model: u.model, requests: 0, inputTokens: 0, outputTokens: 0, costUsd: 0 });
    e.requests++;
    e.inputTokens += u.inputTokens;
    e.outputTokens += u.outputTokens;
    e.costUsd += u.costUsd;
  }
  const jobs = listAllJobs().filter((j) => j.status === "running" || j.status === "queued" || j.status === "waiting").map((j) => ({ id: j.id.slice(-6), status: j.status, mode: j.mode, model: j.model, startedAt: j.startedAt }));
  return json({
    status: aiStatus(),
    settings: getAISettings(),
    modes: ROUTE_MODES,
    meta: PROVIDER_META,
    models: MODELS,
    quota: quotaSnapshot(),
    downs: activeDowns().map((d) => ({ provider: d.provider, model: d.model, kind: d.kind, reason: d.reason, until: new Date(d.until).toISOString() })),
    usageToday: Object.values(byModel),
    activeJobs: jobs,
    ollama: await ollamaInfo(),
    requireFree: (process.env.AI_REQUIRE_FREE ?? "true") !== "false",
  });
}

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("mode"), mode: z.enum(["auto", "fastest", "quality", "economy", "local", "manual"]), manual: z.enum(CLOUD_PROVIDERS).optional() }),
  z.object({ action: z.literal("enable"), provider: z.enum(CLOUD_PROVIDERS), enabled: z.boolean() }),
  z.object({ action: z.literal("confirmFree"), provider: z.enum(CLOUD_PROVIDERS), confirmed: z.boolean() }),
  z.object({ action: z.literal("models"), provider: z.enum(CLOUD_PROVIDERS), fast: z.string().max(120).optional(), quality: z.string().max(120).optional() }),
  z.object({ action: z.literal("test"), provider: z.enum(PROVIDERS) }),
  z.object({ action: z.literal("reset") }),
]);

export async function POST(req: Request) {
  if (!(await admin())) return err(403, "Administrator only");
  const b = Body.safeParse(await req.json().catch(() => null));
  if (!b.success) return err(400, "Invalid request");
  const d = b.data;
  switch (d.action) {
    case "mode":
      saveAISettings({ mode: d.mode, manual: d.manual });
      return json({ ok: true, message: `Routing mode: ${d.mode}` });
    case "enable":
      if (d.enabled && PROVIDER_META[d.provider as ProviderId].zeroCostCheck === "never") return err(400, PROVIDER_META[d.provider as ProviderId].zeroCost);
      saveAISettings({ enabled: { [d.provider]: d.enabled } });
      return json({ ok: true });
    case "confirmFree":
      if (PROVIDER_META[d.provider as ProviderId].zeroCostCheck === "never") return err(400, "This provider has no free API; it cannot be confirmed as free.");
      saveAISettings({ freeConfirmed: { [d.provider]: d.confirmed ? new Date().toISOString() : "" } });
      return json({ ok: true });
    case "models": {
      for (const m of [d.fast, d.quality].filter(Boolean) as string[]) {
        if (!isFreeModel(d.provider as ProviderName, m)) return err(400, `"${m}" is not a verified free model for ${d.provider}: ${eligibility(d.provider as ProviderName, m).reason}`);
      }
      saveAISettings({ models: { [d.provider]: { fast: d.fast || undefined, quality: d.quality || undefined } } });
      return json({ ok: true });
    }
    case "test": {
      const r = await testProvider(d.provider);
      return json(r, r.ok ? 200 : 502);
    }
    case "reset":
      resetPrimaryDown();
      return json({ ok: true, message: "Cooldowns cleared." });
  }
}
