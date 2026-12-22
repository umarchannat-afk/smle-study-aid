import { z } from "zod";
import { getViewer } from "@/lib/auth/session";
import { cancelAtPeriodEnd, changePlan, mockBillingAllowed, resume, provider } from "@/lib/billing";
import { err, json } from "@/lib/api";

const Body = z.object({ action: z.enum(["downgrade", "upgrade", "cancel", "resume"]), plan: z.enum(["basic", "advanced"]).optional() });

/** Upgrade / downgrade / cancel / resume. Progress data is never deleted on downgrade. */
export async function POST(req: Request) {
  const v = await getViewer();
  if (!v) return err(401, "Sign in required");
  const b = Body.safeParse(await req.json().catch(() => null));
  if (!b.success) return err(400, "Invalid request");
  const { action, plan } = b.data;
  if (provider().chargesRealMoney) return err(503, "Plan changes are handled by the payment provider portal");
  // demo plan changes grant paid features for free: never on a production server unless explicitly allowed
  if (!mockBillingAllowed() && action !== "cancel") return err(503, "Plan changes are not available yet on this server.");
  if ((action === "upgrade" || action === "downgrade") && !plan) return err(400, "Plan required");
  if (action === "upgrade" || action === "downgrade") {
    if (v.sub.status === "none" || v.plan.id === "none") return err(409, "No active subscription — start one from the pricing page");
    changePlan(v.user.id, plan!);
  } else if (action === "cancel") cancelAtPeriodEnd(v.user.id);
  else resume(v.user.id);
  return json({ ok: true, demo: true });
}
