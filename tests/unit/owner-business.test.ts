import test, { before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "smle-biz-"));
process.env.SMLE_DATA_DIR = TMP;
delete process.env.TURNSTILE_SECRET;
delete process.env.EMAIL_PROVIDER;

type Store = typeof import("../../src/lib/db/store");
let mutate: Store["mutate"], readDB: Store["readDB"], hashPassword: Store["hashPassword"];
let beta: typeof import("../../src/lib/beta");
let exp: typeof import("../../src/lib/admin/export");
let entitlementsFor: typeof import("../../src/lib/auth/entitlements")["entitlementsFor"];
let generationCheck: typeof import("../../src/lib/generation-access")["generationCheck"];
before(async () => {
  ({ mutate, readDB, hashPassword } = await import("../../src/lib/db/store"));
  beta = await import("../../src/lib/beta");
  exp = await import("../../src/lib/admin/export");
  ({ entitlementsFor } = await import("../../src/lib/auth/entitlements"));
  ({ generationCheck } = await import("../../src/lib/generation-access"));
  mutate((db) => {
    db.users.push({ id: "u-s1", email: "sara.k@gmail.com", name: "Sara Khan", role: "student", createdAt: "2026-11-01T00:00:00Z", passwordHash: hashPassword("secret-password-1"), emailVerifiedAt: "2026-11-02T00:00:00Z" });
    db.subscriptions.push({ userId: "u-s1", plan: "basic", status: "active", provider: "mock", updatedAt: "", currentPeriodEnd: "2026-12-30T00:00:00Z" });
    db.usage.push({ id: "x1", userId: "u-s1", kind: "generation", lectureId: "u-lec-secret-title", inputTokens: 10, outputTokens: 5, costUsd: 0.12, model: "m", ok: true, createdAt: new Date().toISOString() });
    db.feedback = [{ id: "f1", userId: "u-s1", category: "suggestion", message: "private feedback text", status: "open", createdAt: "" }];
  });
});

test("invitations match canonical emails (Gmail dots and +tags)", () => {
  mutate((db) => { db.invites = [{ email: "new.student+beta@gmail.com", createdAt: "", by: "owner" }]; });
  assert.equal(beta.isInvited("newstudent@googlemail.com"), true);
  assert.equal(beta.isInvited("other@gmail.com"), false);
});

test("per-student allowance overrides the plan limit and the trial pack count, never the budgets", () => {
  const v = () => entitlementsFor(readDB().users.find((u) => u.id === "u-s1")!);
  mutate((db) => { db.users.find((u) => u.id === "u-s1")!.genAllowance = 0; });
  const r = generationCheck(v(), "u-lec-1", 5, "1.1.1.1", "start");
  assert.equal(r.ok, false);
  assert.equal((r as { status: number }).status, 429);
  assert.match((r as { error: string }).error, /for this account/);
  mutate((db) => { db.users.find((u) => u.id === "u-s1")!.genAllowance = 3; });
  assert.equal(generationCheck(v(), "u-lec-1", 5, "1.1.1.1", "start").ok, true);
  mutate((db) => { db.beta = { generationPaused: true }; });
  assert.equal(generationCheck(v(), "u-lec-1", 5, "1.1.1.1", "start").ok, false, "pause still wins");
  mutate((db) => {
    db.beta = { trialEnabled: true };
    db.users.push({ id: "u-f", email: "free@uni.edu", name: "F", role: "student", createdAt: "", genAllowance: 3 });
    db.subscriptions.push({ userId: "u-f", plan: "none", status: "none", provider: "none", updatedAt: "" });
  });
  assert.equal(beta.trialInfo(readDB().users.find((u) => u.id === "u-f")!).remaining, 3);
});

test("CSV exports contain no emails, names, hashes, lecture ids or feedback text", () => {
  const db = readDB();
  const opts = { monthlyBudgetUsd: 25, jobBudgetUsd: 5, betaRemainingUsd: 10 };
  const job = { id: "j1", userId: "u-s1", lectureId: "u-lec-secret-title", status: "done" as const, stages: [], costUsd: 0.12, inputTokens: 10, outputTokens: 5, createdAt: new Date().toISOString(), includePremium: true, model: "=HYPERLINK(\"x\")" };
  const all = exp.EXPORT_KINDS.map((k) => exp.exportCsv(k, db, [job], opts)).join("\n");
  for (const secret of ["sara", "Sara", "Khan", "gmail", "scrypt", "u-lec-secret-title", "private feedback", "u-s1"]) assert.ok(!all.includes(secret), `export leaked ${secret}`);
  assert.match(all, /s-[0-9a-f]{10}/, "students appear as pseudonymous references");
  assert.match(all, /'=HYPERLINK/, "spreadsheet formulas are neutralised");
  assert.match(exp.exportCsv("summary", db, [job], opts), /estimates/);
});
