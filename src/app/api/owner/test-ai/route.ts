import { getViewer, isOwnerUser } from "@/lib/auth/session";
import { err, json } from "@/lib/api";
import { getAIConfig, isFreeModel, providerConfigured } from "@/lib/ai/config";
import { testProvider } from "@/lib/ai/provider";
import { z } from "zod";

export async function POST(req: Request) {
  const v = await getViewer();
  if (!v || !isOwnerUser(v.user)) return err(403, "Owner only");
  const body = z.object({ confirmPaid: z.boolean().default(false) }).safeParse(await req.json().catch(() => null));
  if (!body.success) return err(400, "Invalid request");
  const config = getAIConfig();
  if (!providerConfigured(config)) return err(400, "This provider is not configured yet.");
  if (!isFreeModel(config.provider, config.modelFast) && !body.data.confirmPaid) return err(428, "This test sends a small request to a paid API and may incur a small charge. Confirm before testing.");
  // tests the configured hosted provider only: no local fallback, no breaker skip
  const r = await testProvider(config.provider);
  if (r.ok) return json({ ok: true, provider: r.provider, model: r.model, message: `Connection successful (${r.provider}, ${r.model}, ${r.ms} ms).` });
  let message = r.error ?? "Connection test failed.";
  if (config.key) message = message.split(config.key).join("[hidden]");
  return err(502, message.slice(0, 240));
}
