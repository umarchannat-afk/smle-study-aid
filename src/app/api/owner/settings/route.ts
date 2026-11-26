import { cookies } from "next/headers";
import { z } from "zod";
import { getViewer, isOwnerUser } from "@/lib/auth/session";
import { err, json } from "@/lib/api";
import { getAIConfig, PROVIDERS, providerConfigured, saveAIConfig } from "@/lib/ai/config";

async function owner() {
  const v = await getViewer();
  return v && isOwnerUser(v.user) ? v : null;
}
export async function GET() {
  const v = await owner();
  if (!v) return err(403, "Owner only");
  const c = getAIConfig();
  return json({ providers: PROVIDERS.map((id) => ({ id, configured: providerConfigured({ ...c, provider: id }) && (id === c.provider ? providerConfigured(c) : id === "ollama" ? true : false) })), provider: c.provider, model: c.model, baseUrl: c.baseUrl, configured: providerConfigured(c), hasKey: !!c.key, isDevelopment: process.env.NODE_ENV === "development", preview: (await cookies()).get("sa_plan_preview")?.value ?? "advanced" });
}
const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("save"), provider: z.enum(PROVIDERS), key: z.string().max(500).optional(), model: z.string().max(120).optional(), baseUrl: z.string().url().max(500).optional() }),
  z.object({ action: z.literal("preview"), plan: z.enum(["none", "basic", "advanced", "lifetime"]) }),
]);
export async function POST(req: Request) {
  const v = await owner();
  if (!v) return err(403, "Owner only");
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return err(400, "Invalid settings");
  if (parsed.data.action === "preview") {
    if (process.env.NODE_ENV !== "development") return err(403, "Plan preview is only available in development.");
    (await cookies()).set("sa_plan_preview", parsed.data.plan, { httpOnly: true, sameSite: "lax", secure: false, path: "/", maxAge: 60 * 60 * 8 });
    return json({ ok: true, message: `Plan preview set to ${parsed.data.plan}.` });
  }
  try {
    const saved = saveAIConfig(parsed.data);
    return json({ ok: true, ...saved, message: "Provider settings saved securely on this server." });
  } catch (e) {
    return err(400, e instanceof Error ? e.message : "Could not save AI settings.");
  }
}
