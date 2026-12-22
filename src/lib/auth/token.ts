/**
 * HMAC-SHA256 signed session tokens using Web Crypto (works in middleware + node).
 * Token = base64url(payload).base64url(signature). Payload holds only the user id
 * and expiry; plan/entitlements are always re-read from the server DB so a client
 * cannot grant itself features by editing cookies or local storage.
 */
/** v = the user's sessionVersion when signed; a password reset bumps it and invalidates older sessions */
export type SessionPayload = { uid: string; exp: number; v?: number };
export const SESSION_COOKIE = "sa_session";

const enc = new TextEncoder();

const DEV_SECRET = "dev-only-insecure-secret-change-me";
/** Production requires a strong random SESSION_SECRET (>= 32 chars, not a placeholder). */
export function secret() {
  const s = process.env.SESSION_SECRET;
  if (process.env.NODE_ENV === "production" && (!s || s.length < 32 || s === DEV_SECRET || /change[-_ ]?me|secret|password/i.test(s)))
    throw new Error("SESSION_SECRET must be set to a random value of at least 32 characters in production (openssl rand -hex 32)");
  return s || DEV_SECRET;
}

function b64url(bytes: Uint8Array) {
  let s = "";
  bytes.forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function fromB64url(s: string) {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

async function key() {
  return crypto.subtle.importKey("raw", enc.encode(secret()), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

export async function signSession(uid: string, days = 14, v = 0): Promise<string> {
  const payload: SessionPayload = { uid, exp: Date.now() + days * 864e5, ...(v ? { v } : {}) };
  const body = b64url(enc.encode(JSON.stringify(payload)));
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", await key(), enc.encode(body)));
  return `${body}.${b64url(sig)}`;
}

export async function verifySession(token: string | undefined | null): Promise<SessionPayload | null> {
  if (!token || !token.includes(".")) return null;
  const [body, sig] = token.split(".");
  try {
    const ok = await crypto.subtle.verify("HMAC", await key(), fromB64url(sig), enc.encode(body));
    if (!ok) return null;
    const p = JSON.parse(new TextDecoder().decode(fromB64url(body))) as SessionPayload;
    if (typeof p.uid !== "string" || p.exp < Date.now()) return null;
    return p;
  } catch {
    return null;
  }
}

/** Generic HMAC hex for webhook signature verification. */
export async function hmacHex(secretValue: string, message: string) {
  const k = await crypto.subtle.importKey("raw", enc.encode(secretValue), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", k, enc.encode(message)));
  return Array.from(sig, (b) => b.toString(16).padStart(2, "0")).join("");
}
