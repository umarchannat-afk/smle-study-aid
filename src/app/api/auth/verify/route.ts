import { NextResponse } from "next/server";
import { clientIp, limited } from "@/lib/ratelimit";
import { consumeEmailToken } from "@/lib/auth/email-tokens";

/** Email link target: marks the address verified (single use), then shows the result page. */
export async function GET(req: Request) {
  const rl = limited("token", `ip:${clientIp(req)}`);
  if (rl) return rl;
  const token = new URL(req.url).searchParams.get("token") ?? "";
  const uid = consumeEmailToken(token, "verify", (u) => { u.emailVerifiedAt ??= new Date().toISOString(); });
  const to = new URL(`/verify-email?status=${uid ? "ok" : "invalid"}`, req.url);
  return NextResponse.redirect(to, { status: 303, headers: { "cache-control": "no-store", "referrer-policy": "no-referrer" } });
}
