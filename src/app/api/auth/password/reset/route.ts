import { z } from "zod";
import { clientIp, limited } from "@/lib/ratelimit";
import { err, json } from "@/lib/http";
import { hashPassword } from "@/lib/db/store";
import { consumeEmailToken } from "@/lib/auth/email-tokens";

const Body = z.object({ token: z.string().min(20).max(100), password: z.string().min(8, "Password must be at least 8 characters").max(200) });

/** Sets a new password from a single-use reset token and signs out every existing session. */
export async function POST(req: Request) {
  const rl = limited("token", `ip:${clientIp(req)}`);
  if (rl) return rl;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return err(400, parsed.error.issues[0]?.message ?? "Invalid request");
  const hash = hashPassword(parsed.data.password);
  const uid = consumeEmailToken(parsed.data.token, "reset", (u) => {
    u.passwordHash = hash;
    u.sessionVersion = (u.sessionVersion ?? 0) + 1;
    u.emailVerifiedAt ??= new Date().toISOString(); // following the link proves the address
  });
  if (!uid) return err(400, "This reset link is invalid or has expired. Request a new one.");
  return json({ ok: true });
}
