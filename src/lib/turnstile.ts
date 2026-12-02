/**
 * Optional Cloudflare Turnstile check for registration. Active when TURNSTILE_SECRET is set (free).
 * In production without it, sign-up still works (rate limits apply) and a warning is logged once.
 */
import { logEvent } from "./log";
const G = globalThis as unknown as { __smleTsWarned?: boolean };
export const turnstileEnabled = () => !!process.env.TURNSTILE_SECRET;
export async function verifyTurnstile(token: string | undefined, ip: string): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === "production" && !G.__smleTsWarned) { G.__smleTsWarned = true; logEvent("warn", "turnstile.disabled", { note: "TURNSTILE_SECRET not set; registration relies on rate limits only" }); }
    return true;
  }
  if (!token || token.length > 2048) return false;
  try {
    const body = new URLSearchParams({ secret, response: token });
    if (ip && ip !== "local") body.set("remoteip", ip);
    const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body, signal: AbortSignal.timeout(8000) });
    const d = (await r.json()) as { success?: boolean };
    return d.success === true;
  } catch {
    logEvent("warn", "turnstile.unreachable");
    return false;
  }
}
