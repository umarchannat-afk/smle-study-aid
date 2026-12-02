import test, { before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "smle-email-"));
process.env.SMLE_DATA_DIR = TMP;
process.env.EMAIL_PROVIDER = "memory"; // mocked delivery: nothing leaves the process
delete process.env.TURNSTILE_SECRET;
const env = process.env as Record<string, string | undefined>;

type Store = typeof import("../../src/lib/db/store");
let mutate: Store["mutate"], readDB: Store["readDB"], verifyPassword: Store["verifyPassword"];
let tokens: typeof import("../../src/lib/auth/email-tokens");
let email: typeof import("../../src/lib/email");
let forgot: typeof import("../../src/app/api/auth/password/forgot/route");
let reset: typeof import("../../src/app/api/auth/password/reset/route");
let verify: typeof import("../../src/app/api/auth/verify/route");
let beta: typeof import("../../src/lib/beta");
let tok: typeof import("../../src/lib/auth/token");
before(async () => {
  ({ mutate, readDB, verifyPassword } = await import("../../src/lib/db/store"));
  tokens = await import("../../src/lib/auth/email-tokens");
  email = await import("../../src/lib/email");
  forgot = await import("../../src/app/api/auth/password/forgot/route");
  reset = await import("../../src/app/api/auth/password/reset/route");
  verify = await import("../../src/app/api/auth/verify/route");
  beta = await import("../../src/lib/beta");
  tok = await import("../../src/lib/auth/token");
  mutate((db) => {
    db.users.push({ id: "u-e1", email: "eve@uni.edu", name: "Eve Student", role: "student", createdAt: "" });
    db.subscriptions.push({ userId: "u-e1", plan: "none", status: "none", provider: "none", updatedAt: "" });
  });
});
const post = (url: string, body: unknown, ip = "9.9.9.9") => new Request(`http://localhost${url}`, { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": ip }, body: JSON.stringify(body) });
const linkToken = (text: string) => /token=([\w-]+)/.exec(text)?.[1] ?? "";

test("tokens are single-use, expire, and only their hash is stored", () => {
  const raw = tokens.issueEmailToken("u-e1", "verify");
  assert.ok(!JSON.stringify(readDB().emailTokens).includes(raw), "raw token never stored");
  const newer = tokens.issueEmailToken("u-e1", "verify");
  assert.equal(tokens.consumeEmailToken(raw, "verify", () => {}), null, "issuing a new token invalidates the old one");
  assert.equal(tokens.consumeEmailToken(newer, "reset", () => {}), null, "kinds are not interchangeable");
  assert.equal(tokens.consumeEmailToken(newer, "verify", () => {}), "u-e1");
  assert.equal(tokens.consumeEmailToken(newer, "verify", () => {}), null, "second use refused");
  const old = tokens.issueEmailToken("u-e1", "reset", Date.now() - 2 * 3600e3);
  assert.equal(tokens.consumeEmailToken(old, "reset", () => {}), null, "expired after 1 hour");
});

test("forgot-password answers identically for unknown emails and sends only to real accounts", async () => {
  email.outbox().length = 0;
  const a = await (await forgot.POST(post("/api/auth/password/forgot", { email: "nobody@uni.edu" }, "1.0.0.1"))).json();
  const b = await (await forgot.POST(post("/api/auth/password/forgot", { email: "EVE@uni.edu" }, "1.0.0.2"))).json();
  assert.deepEqual(a, b);
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(email.outbox().length, 1);
  assert.equal(email.outbox()[0].to, "eve@uni.edu");
});

test("reset changes the password once, signs out old sessions and verifies the email", async () => {
  const raw = linkToken(email.outbox()[0].text);
  const r1 = await reset.POST(post("/api/auth/password/reset", { token: raw, password: "a-new-long-password" }));
  assert.equal(r1.status, 200);
  const u = readDB().users.find((x) => x.id === "u-e1")!;
  assert.ok(verifyPassword("a-new-long-password", u.passwordHash));
  assert.equal(u.sessionVersion, 1);
  assert.ok(u.emailVerifiedAt);
  const r2 = await reset.POST(post("/api/auth/password/reset", { token: raw, password: "another-password" }));
  assert.equal(r2.status, 400, "reset link is single-use");
  // sessions signed before the reset carry v=0 and are rejected by getViewer (version mismatch)
  const oldSession = await tok.verifySession(await tok.signSession("u-e1"));
  assert.notEqual(oldSession!.v ?? 0, u.sessionVersion);
});

test("verification link marks the email verified once; a used link shows the invalid page", async () => {
  mutate((db) => { db.users.push({ id: "u-e2", email: "zed@uni.edu", name: "Zed", role: "student", createdAt: "" }); });
  const raw = tokens.issueEmailToken("u-e2", "verify");
  const r = await verify.GET(new Request(`http://localhost/api/auth/verify?token=${raw}`));
  assert.match(r.headers.get("location")!, /status=ok/);
  assert.ok(readDB().users.find((x) => x.id === "u-e2")!.emailVerifiedAt);
  const again = await verify.GET(new Request(`http://localhost/api/auth/verify?token=${raw}`));
  assert.match(again.headers.get("location")!, /status=invalid/);
});

test("a live trial needs a verified email once an email provider is configured", () => {
  Object.assign(env, { EMAIL_PROVIDER: "resend", RESEND_API_KEY: "test-not-used", EMAIL_FROM: "Med Nexus <no-reply@example.test>" });
  try {
    mutate((db) => {
      db.beta = { trialEnabled: true };
      db.users.push({ id: "u-e3", email: "new@uni.edu", name: "New", role: "student", createdAt: "" });
    });
    const unverified = beta.trialInfo(readDB().users.find((x) => x.id === "u-e3")!);
    assert.equal(unverified.canGenerate, false);
    assert.match(unverified.reason!, /Verify your email/);
    mutate((db) => { db.users.find((x) => x.id === "u-e3")!.emailVerifiedAt = new Date().toISOString(); });
    assert.equal(beta.trialInfo(readDB().users.find((x) => x.id === "u-e3")!).canGenerate, true);
  } finally {
    Object.assign(env, { EMAIL_PROVIDER: "memory", RESEND_API_KEY: undefined, EMAIL_FROM: undefined });
    delete env.RESEND_API_KEY; delete env.EMAIL_FROM;
  }
});

test("production never builds links from the request host and never prints emails", () => {
  const prev = env.NODE_ENV;
  env.NODE_ENV = "production";
  try {
    delete env.NEXT_PUBLIC_SITE_URL;
    assert.equal(email.siteOrigin(new Request("https://evil.example/x")), null);
    env.EMAIL_PROVIDER = "log";
    assert.equal(email.emailProvider(), "none");
  } finally {
    env.NODE_ENV = prev; env.EMAIL_PROVIDER = "memory";
  }
});
