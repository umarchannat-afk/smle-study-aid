import { clientIp, limited } from "@/lib/ratelimit";
import { cookies } from "next/headers";
import { z } from "zod";
import { readDB, verifyPassword } from "@/lib/db/store";
import { SESSION_COOKIE, signSession } from "@/lib/auth/token";
import { demoMode, err, json } from "@/lib/api";

const Body = z.union([
  z.object({ demo: z.enum(["basic", "advanced", "admin", "free"]) }),
  z.object({ email: z.string().email(), password: z.string().min(1).max(200) }),
]);

// naive in-memory rate limit per email (prototype)
const attempts = new Map<string, { n: number; at: number }>();

export async function POST(req: Request) {
  const rl = limited("login", `ip:${clientIp(req)}`);
  if (rl) return rl;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return err(400, "Invalid request");
  const db = readDB();
  let uid: string | undefined;
  let ver = 0;
  if ("demo" in parsed.data) {
    if (!demoMode()) return err(403, "Demo accounts are disabled");
    uid = { basic: "u-basic", advanced: "u-advanced", admin: "u-admin", free: "u-free" }[parsed.data.demo];
  } else {
    const email = parsed.data.email.toLowerCase();
    const a = attempts.get(email);
    if (a && a.n >= 8 && Date.now() - a.at < 10 * 60e3) return err(429, "Too many attempts. Try again in a few minutes.");
    const u = db.users.find((x) => x.email.toLowerCase() === email && !x.demo);
    if (!u || !verifyPassword(parsed.data.password, u.passwordHash)) {
      attempts.set(email, { n: (a?.n ?? 0) + 1, at: Date.now() });
      return err(401, "Email or password is incorrect");
    }
    attempts.delete(email);
    uid = u.id;
    ver = u.sessionVersion ?? 0;
  }
  const token = await signSession(uid!, 14, ver);
  (await cookies()).set(SESSION_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 14 * 86400 });
  return json({ ok: true });
}
