import { z } from "zod";
import { hmacHex } from "@/lib/auth/token";
import { expire, paymentFailed, renew } from "@/lib/billing";
import { readDB } from "@/lib/db/store";
import { err, json } from "@/lib/api";

const Event = z.object({ type: z.enum(["subscription.renewed", "payment.failed", "subscription.expired"]), userId: z.string() });

/** Subscription status webhooks. Signature = hex HMAC-SHA256(BILLING_WEBHOOK_SECRET, raw body) in x-signature. */
export async function POST(req: Request) {
  const secret = process.env.BILLING_WEBHOOK_SECRET;
  if (!secret || secret === "change-me") return err(503, "Webhook secret not configured");
  const raw = await req.text();
  const sig = req.headers.get("x-signature") ?? "";
  const expected = await hmacHex(secret, raw);
  if (sig.length !== expected.length || !timingSafeEq(sig, expected)) return err(401, "Invalid signature");
  const ev = Event.safeParse(JSON.parse(raw));
  if (!ev.success) return err(400, "Unknown event");
  if (!readDB().users.some((u) => u.id === ev.data.userId)) return err(404, "Unknown user");
  if (ev.data.type === "subscription.renewed") renew(ev.data.userId);
  if (ev.data.type === "payment.failed") paymentFailed(ev.data.userId);
  if (ev.data.type === "subscription.expired") expire(ev.data.userId);
  return json({ ok: true });
}
function timingSafeEq(a: string, b: string) {
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
