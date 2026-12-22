import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

// temporary storage only: never the real database
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "smle-sec-"));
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

test("fresh production database has no accounts, and a claimed owner address needs a confirmed email", async () => {
  const prev = { n: env.NODE_ENV, o: env.OWNER_EMAIL, g: env.OWNER_GRANT };
  Object.assign(env, { NODE_ENV: "production", OWNER_EMAIL: "owner@x.io", OWNER_GRANT: "true", EMAIL_PROVIDER: "resend", RESEND_API_KEY: "test-not-used", EMAIL_FROM: "a@example.test" });
  const { readDB, mutate } = await import("../../src/lib/db/store");
  const { isOwnerUser } = await import("../../src/lib/auth/owner");
  try {
    assert.equal(readDB().users.length, 0, "no default or demo credentials in production");
    mutate((db) => { db.users.push({ id: "u-o", email: "owner@x.io", name: "O", role: "student", createdAt: "" }); });
    const u = () => readDB().users.find((x) => x.id === "u-o")!;
    assert.equal(isOwnerUser(u()), false, "typing the owner's address at sign-up is not enough");
    mutate((db) => { db.users.find((x) => x.id === "u-o")!.emailVerifiedAt = new Date().toISOString(); });
    assert.equal(isOwnerUser(u()), true);
  } finally {
    env.NODE_ENV = prev.n;
    for (const [k, v] of [["OWNER_EMAIL", prev.o], ["OWNER_GRANT", prev.g], ["EMAIL_PROVIDER", undefined], ["RESEND_API_KEY", undefined], ["EMAIL_FROM", undefined]] as const) { if (v === undefined) delete env[k]; else env[k] = v; }
  }
});

test("the monthly budget and the pause switch stop every AI entry point", async () => {
  const { mutate } = await import("../../src/lib/db/store");
  const { aiSpendBlock } = await import("../../src/lib/spend");
  const { getProvider } = await import("../../src/lib/ai/provider");
  assert.equal(aiSpendBlock(), null);
  env.AI_PAUSED = "true";
  assert.match(aiSpendBlock() ?? "", /paused/);
  assert.equal(getProvider("tutor"), null);
  delete env.AI_PAUSED;
  env.AI_MONTHLY_BUDGET_USD = "1";
  mutate((db) => { db.usage.push({ id: "use-1", userId: "u-o", kind: "tutor", inputTokens: 1, outputTokens: 1, costUsd: 1.2, model: "m", ok: true, createdAt: new Date().toISOString() } as never); });
  assert.match(aiSpendBlock() ?? "", /budget/);
  assert.equal(getProvider("generation"), null);
  delete env.AI_MONTHLY_BUDGET_USD;
  assert.notEqual(getProvider("generation"), null);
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
