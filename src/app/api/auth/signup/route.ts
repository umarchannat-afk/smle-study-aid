import { cookies } from "next/headers";
import { z } from "zod";
import { hashPassword, mutate, newId } from "@/lib/db/store";
import { SESSION_COOKIE, signSession } from "@/lib/auth/token";
import { err, json } from "@/lib/api";

const Body = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(160),
  password: z.string().min(8, "Password must be at least 8 characters").max(200),
  acceptTerms: z.literal(true),
});

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return err(400, parsed.error.issues[0]?.message ?? "Invalid request");
  const { name, email, password } = parsed.data;
  const res = mutate((db) => {
    if (db.users.some((u) => u.email.toLowerCase() === email.toLowerCase())) return null;
    const id = newId("u");
    db.users.push({ id, email: email.toLowerCase(), name, passwordHash: hashPassword(password), role: "student", createdAt: new Date().toISOString(), profile: { onboarded: false } });
    db.subscriptions.push({ userId: id, plan: "none", status: "none", provider: "none", updatedAt: new Date().toISOString() });
    return id;
  });
  if (!res) return err(409, "An account with this email already exists");
  (await cookies()).set(SESSION_COOKIE, await signSession(res), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 14 * 86400 });
  return json({ ok: true, next: "/onboarding" });
}
