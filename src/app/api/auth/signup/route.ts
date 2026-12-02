import { clientIp, limited } from "@/lib/ratelimit";
import { turnstileEnabled, verifyTurnstile } from "@/lib/turnstile";
import { cookies } from "next/headers";
import { z } from "zod";
import { hashPassword, mutate, newId } from "@/lib/db/store";
import { SESSION_COOKIE, signSession } from "@/lib/auth/token";
import { err, json } from "@/lib/api";
import { sendVerificationEmail } from "@/lib/auth/account-email";
import { isInvited } from "@/lib/beta";
import { logEvent } from "@/lib/log";

const Body = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(160),
  password: z.string().min(8, "Password must be at least 8 characters").max(200),
  acceptTerms: z.literal(true),
  turnstileToken: z.string().max(2048).optional(),
});

export async function POST(req: Request) {
  const ip = clientIp(req);
  const rl = limited("signup", `ip:${ip}`);
  if (rl) return rl;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return err(400, parsed.error.issues[0]?.message ?? "Invalid request");
  const { name, email, password, turnstileToken } = parsed.data;
  if (!(await verifyTurnstile(turnstileToken, ip))) return err(403, "Please complete the human check and try again.");
  // recorded only when a real Turnstile check ran (free-trial eligibility needs it in production)
  const humanVerifiedAt = turnstileEnabled() ? new Date().toISOString() : undefined;
  const res = mutate((db) => {
    if (db.users.some((u) => u.email.toLowerCase() === email.toLowerCase())) return null;
    const id = newId("u");
    const invited = isInvited(email, db); // owner beta invitation: exempt from the participant cap and invitation-only mode
    db.users.push({ id, email: email.toLowerCase(), name, passwordHash: hashPassword(password), role: "student" /* never from the request */, createdAt: new Date().toISOString(), profile: { onboarded: false }, ...(humanVerifiedAt ? { humanVerifiedAt } : {}), ...(invited ? { betaAccess: "granted" as const } : {}) });
    db.subscriptions.push({ userId: id, plan: "none", status: "none", provider: "none", updatedAt: new Date().toISOString() });
    return id;
  });
  if (!res) return err(409, "An account with this email already exists");
  void sendVerificationEmail({ id: res, email: email.toLowerCase(), name }, req).catch((e) => logEvent("error", "email.verify_failed", { error: String(e) }));
  (await cookies()).set(SESSION_COOKIE, await signSession(res), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 14 * 86400 });
  return json({ ok: true, next: "/onboarding" });
}
