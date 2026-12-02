import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

// temporary storage only: never the real database
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "smle-beta-"));
const DATA = path.join(TMP, "smle");
process.env.SMLE_DATA_DIR = DATA;
const env = process.env as Record<string, string | undefined>;
const ROOT = path.resolve(__dirname, "../..");

test("rate limiter blocks after the bucket is empty and reports retry-after", async () => {
  const { take, limited, resetRateLimits } = await import("../../src/lib/ratelimit");
  resetRateLimits();
  env.RATE_LIMIT_SIGNUP = "3/3600";
  for (let i = 0; i < 3; i++) assert.equal(take("signup", "ip:1").ok, true);
  const r = take("signup", "ip:1");
  assert.equal(r.ok, false);
  assert.ok(!r.ok && r.retryAfter > 0);
  assert.equal(take("signup", "ip:2").ok, true, "buckets are per client");
  const res = limited("signup", "ip:1");
  assert.equal(res?.status, 429);
  assert.ok(res?.headers.get("retry-after"));
  delete env.RATE_LIMIT_SIGNUP;
});

test("production refuses missing, short or placeholder session secrets", async () => {
  const { secret } = await import("../../src/lib/auth/token");
  const prev = { n: env.NODE_ENV, s: env.SESSION_SECRET };
  try {
    env.NODE_ENV = "production";
    for (const bad of [undefined, "short", "change-me-change-me-change-me-change-me", "dev-only-insecure-secret-change-me"]) {
      if (bad === undefined) delete env.SESSION_SECRET; else env.SESSION_SECRET = bad;
      assert.throws(() => secret(), /SESSION_SECRET/);
    }
    env.SESSION_SECRET = "a3f9c2e17b4d8a6f0e5c9b1d7a2e4f6c8b0d3e5f7a9c1e3b";
    assert.equal(secret(), env.SESSION_SECRET);
  } finally {
    env.NODE_ENV = prev.n; if (prev.s === undefined) delete env.SESSION_SECRET; else env.SESSION_SECRET = prev.s;
  }
});

test("upload validation rejects unsupported files and non-image data", async () => {
  const { uploadProblem } = await import("../../src/lib/upload-validation");
  assert.equal(uploadProblem({ sourceFile: "lecture.pdf", images: { "1": "data:image/jpeg;base64,AAAA" } }), null);
  assert.match(uploadProblem({ sourceFile: "payload.exe" }) ?? "", /Unsupported/);
  assert.match(uploadProblem({ sourceFile: "a.pptx", images: { "1": "data:text/html;base64,AAAA" } }) ?? "", /PNG, JPEG or WebP/);
  assert.match(uploadProblem({ sourceFile: "a.pptx", images: { "../x": "data:image/png;base64,AAAA" } }) ?? "", /PNG, JPEG or WebP/);
});

test("Turnstile: skipped without a secret; verified with one (mocked network)", async () => {
  const { verifyTurnstile } = await import("../../src/lib/turnstile");
  delete env.TURNSTILE_SECRET;
  assert.equal(await verifyTurnstile(undefined, "1.2.3.4"), true);
  env.TURNSTILE_SECRET = "test-secret";
  const real = globalThis.fetch;
  try {
    assert.equal(await verifyTurnstile(undefined, "1.2.3.4"), false, "token required when enabled");
    globalThis.fetch = (async () => new Response(JSON.stringify({ success: true }))) as typeof fetch;
    assert.equal(await verifyTurnstile("tok", "1.2.3.4"), true);
    globalThis.fetch = (async () => new Response(JSON.stringify({ success: false }))) as typeof fetch;
    assert.equal(await verifyTurnstile("tok", "1.2.3.4"), false);
  } finally {
    globalThis.fetch = real; delete env.TURNSTILE_SECRET;
  }
});

test("fresh production database has no accounts; owner only via the init command; server reloads it", async () => {
  const prev = env.NODE_ENV;
  env.NODE_ENV = "production";
  const { readDB, mutate } = await import("../../src/lib/db/store");
  const { isOwnerUser, entitlementsFor } = await import("../../src/lib/auth/entitlements");
  try {
    assert.equal(readDB().users.length, 0, "no default or demo credentials in production");
    // an ordinary user claiming owner fields through data it controls is not an owner unless the flag is set by the command
    mutate((db) => { db.users.push({ id: "u-a", email: "a@x.io", name: "A", role: "student", createdAt: "", profile: {} } as never); });
    assert.equal(isOwnerUser(readDB().users.find((u) => u.id === "u-a")!), false);
    execFileSync(process.execPath, [path.join(ROOT, "scripts/init-owner.mjs"), "owner@x.io"], { input: "a-very-long-pass-123", env: { ...process.env, SMLE_DATA_DIR: DATA } });
    const owner = readDB().users.find((u) => u.email === "owner@x.io");
    assert.ok(owner, "the running process reloads db.json changed by the command");
    assert.equal(isOwnerUser(owner!), true);
    assert.equal(entitlementsFor(owner!).plan.id, "advanced", "permanent Advanced access");
    assert.throws(() => execFileSync(process.execPath, [path.join(ROOT, "scripts/init-owner.mjs"), "other@x.io"], { input: "another-long-pass-1", env: { ...process.env, SMLE_DATA_DIR: DATA }, stdio: "pipe" }), "a second owner needs --replace");
    assert.throws(() => execFileSync(process.execPath, [path.join(ROOT, "scripts/init-owner.mjs"), "weak@x.io"], { input: "short", env: { ...process.env, SMLE_DATA_DIR: DATA }, stdio: "pipe" }));
  } finally {
    env.NODE_ENV = prev;
  }
});

test("database snapshot + full backup restore correctly (temporary data)", async () => {
  const { readDB, mutate } = await import("../../src/lib/db/store");
  mutate((db) => { db.reports.push({ id: "rep-1" } as never); });
  const snaps = fs.readdirSync(path.join(DATA, "backups")).filter((f) => /^db-\d{10}\.json$/.test(f));
  assert.ok(snaps.length >= 1, "hourly snapshot written on the data volume");
  // full backup -> wipe -> restore
  const out = path.join(TMP, "smle-backups");
  execFileSync("sh", [path.join(ROOT, "scripts/backup-data.sh")], { env: { ...process.env, SMLE_DATA_DIR: DATA, SMLE_BACKUP_DIR: out } });
  const archive = path.join(out, fs.readdirSync(out)[0]);
  const before = fs.readFileSync(path.join(DATA, "db.json"), "utf8");
  fs.writeFileSync(path.join(DATA, "db.json"), "{corrupt");
  assert.throws(() => { (globalThis as { __smleDb?: { cache: unknown } }).__smleDb!.cache = null; readDB(); }, /not replaced/, "corrupt database is never overwritten");
  assert.equal(fs.readFileSync(path.join(DATA, "db.json"), "utf8"), "{corrupt");
  execFileSync("tar", ["-xzf", archive, "-C", TMP]);
  assert.equal(fs.readFileSync(path.join(DATA, "db.json"), "utf8"), before);
  assert.ok(readDB().reports.some((r) => r.id === "rep-1"));
});
