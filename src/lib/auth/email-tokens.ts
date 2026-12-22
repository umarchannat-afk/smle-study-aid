import "server-only";
import crypto from "node:crypto";
import { mutate, newId, type DB, type User } from "../db/store";

/** Single-use, expiring email tokens. Only a SHA-256 hash is stored; the raw token exists only in the email link. */
export const TOKEN_TTL_MS = { verify: 24 * 3600e3, reset: 3600e3 } as const;
type Kind = keyof typeof TOKEN_TTL_MS;
const sha = (s: string) => crypto.createHash("sha256").update(s).digest("hex");

/** Issues a new token (any older token of the same kind for this user stops working). */
export function issueEmailToken(userId: string, kind: Kind, now = Date.now()): string {
  const raw = crypto.randomBytes(32).toString("base64url");
  mutate((db) => {
    const live = (db.emailTokens ?? []).filter((t) => !t.usedAt && Date.parse(t.expiresAt) > now && !(t.userId === userId && t.kind === kind));
    live.push({ id: newId("et"), userId, kind, hash: sha(raw), createdAt: new Date(now).toISOString(), expiresAt: new Date(now + TOKEN_TTL_MS[kind]).toISOString() });
    db.emailTokens = live.slice(-5000);
  });
  return raw;
}

/** Consumes a token atomically: applies `apply` to its user and deletes the token. Returns the user id, or null if invalid/expired/used. */
export function consumeEmailToken(raw: string, kind: Kind, apply: (u: User, db: DB) => void, now = Date.now()): string | null {
  if (!/^[\w-]{20,100}$/.test(raw)) return null;
  const h = sha(raw);
  return mutate((db) => {
    const t = (db.emailTokens ?? []).find((x) => x.hash === h && x.kind === kind);
    if (!t || t.usedAt || Date.parse(t.expiresAt) <= now) return null;
    const user = db.users.find((u) => u.id === t.userId && !u.demo);
    db.emailTokens = (db.emailTokens ?? []).filter((x) => !(x.userId === t.userId && x.kind === kind));
    if (!user) return null;
    apply(user, db);
    return user.id;
  });
}
