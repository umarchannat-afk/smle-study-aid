import { z } from "zod";
import { getViewer } from "@/lib/auth/session";
import { provider } from "@/lib/billing";
import { err, json } from "@/lib/api";

const Body = z.object({ plan: z.enum(["basic", "advanced", "lifetime"]), discountCode: z.string().max(40).optional() });

export async function POST(req: Request) {
  const v = await getViewer();
  if (!v) return err(401, "Sign in required");
  const b = Body.safeParse(await req.json().catch(() => null));
  if (!b.success) return err(400, "Invalid plan");
  const r = await provider().checkout(v.user.id, b.data.plan, b.data.discountCode);
  if (!r.ok) return err(r.status, r.error);
  return json(r);
}
