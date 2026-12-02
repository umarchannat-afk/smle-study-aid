import { z } from "zod";
import { clientIp, limited } from "@/lib/ratelimit";
import { err, json } from "@/lib/http";
import { readDB } from "@/lib/db/store";
import { canonicalEmail } from "@/lib/beta";
import { sendResetEmail } from "@/lib/auth/account-email";
import { logEvent } from "@/lib/log";

const Body = z.object({ email: z.string().trim().email().max(160) });
const MESSAGE = "If an account exists for that email, we have sent a link to reset the password. It is valid for 1 hour.";

/** Same response whether or not the account exists (no enumeration); the email is sent in the background. */
export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return err(400, "Enter a valid email address.");
  const email = parsed.data.email.toLowerCase();
  const rl = limited("email", `ip:${clientIp(req)}`, `e:${canonicalEmail(email)}`);
  if (rl) return rl;
  const user = readDB().users.find((u) => u.email.toLowerCase() === email && !u.demo);
  if (user) void sendResetEmail(user, req).catch((e) => logEvent("error", "email.reset_failed", { error: String(e) }));
  return json({ ok: true, message: MESSAGE });
}
