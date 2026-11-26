import { getViewer, isOwnerUser } from "@/lib/auth/session";
import { err, json } from "@/lib/api";
import { getAIConfig, isFreeModel, providerConfigured } from "@/lib/ai/config";
import { getProvider } from "@/lib/ai/provider";
import { z } from "zod";

export async function POST(req: Request) {
  const v = await getViewer();
  if (!v || !isOwnerUser(v.user)) return err(403, "Owner only");
  const body = z.object({ confirmPaid: z.boolean().default(false) }).safeParse(await req.json().catch(() => null));
  if (!body.success) return err(400, "Invalid request");
  const config = getAIConfig();
  if (!providerConfigured(config)) return err(400, "This provider is not configured yet.");
  if (!isFreeModel(config.provider, config.modelFast) && !body.data.confirmPaid) return err(428, "This test sends a small request to a paid API and may incur a small charge. Confirm before testing.");
  try {
    const result = await getProvider("tutor")!.complete({ system: "Reply only with this JSON: {\"ok\": true}", content: "Connection test.", maxTokens: 24, effort: "low", purpose: "tutor" });
    return json({ ok: true, provider: config.provider, model: result.usage.model, message: `Connection successful (${config.provider}, ${result.usage.model}).` });
  } catch (e) {
    let message = e instanceof Error ? e.message : "Connection test failed.";
    if (config.key) message = message.split(config.key).join("[hidden]");
    return err(502, message.slice(0, 240));
  }
}
