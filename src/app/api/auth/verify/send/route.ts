import { clientIp, limited } from "@/lib/ratelimit";
import { err, gate, json } from "@/lib/api";
import { sendVerificationEmail } from "@/lib/auth/account-email";

/** Re-sends the verification email to the signed-in user's own address. */
export async function POST(req: Request) {
  const g = await gate();
  if ("res" in g) return g.res;
  const u = g.v.user;
  if (u.demo) return err(403, "Demo accounts cannot verify an email address.");
  if (u.emailVerifiedAt) return json({ ok: true, already: true });
  const rl = limited("email", `u:${u.id}`, `ip:${clientIp(req)}`);
  if (rl) return rl;
  const sent = await sendVerificationEmail(u, req);
  if (!sent) return err(503, "Email delivery is not available right now. Please try again later or contact support.");
  return json({ ok: true });
}
