import test, { before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "smle-trial-"));
process.env.SMLE_DATA_DIR = TMP;
delete process.env.TURNSTILE_SECRET;

type Store = typeof import("../../src/lib/db/store");
let mutate: Store["mutate"], readDB: Store["readDB"];
let beta: typeof import("../../src/lib/beta");
let entitlementsFor: typeof import("../../src/lib/auth/entitlements")["entitlementsFor"];
let generationCheck: typeof import("../../src/lib/generation-access")["generationCheck"];
before(async () => {
  ({ mutate, readDB } = await import("../../src/lib/db/store"));
  beta = await import("../../src/lib/beta");
  ({ entitlementsFor } = await import("../../src/lib/auth/entitlements"));
  ({ generationCheck } = await import("../../src/lib/generation-access"));
});

const mkUser = (id: string, email: string, plan: "none" | "basic" = "none", extra: Record<string, unknown> = {}) =>
  mutate((db) => {
    db.users.push({ id, email, name: id, role: "student", createdAt: new Date().toISOString(), ...extra });
    db.subscriptions.push({ userId: id, plan, status: plan === "none" ? "none" : "active", provider: "none", updatedAt: "" });
  });
const viewer = (id: string) => entitlementsFor(readDB().users.find((u) => u.id === id)!);
const setBeta = (p: Partial<import("../../src/lib/beta").BetaConfig>) => mutate((db) => (db.beta = { ...(db.beta ?? {}), ...p }));

test("trial is disabled by default and free users cannot generate", () => {
  mkUser("u-a", "alice.smith+x@gmail.com");
  const v = viewer("u-a");
  assert.equal(beta.getBeta().trialEnabled, false);
  assert.equal(v.features.has("lecture.generate"), false);
  const r = generationCheck(v, "u-lec-a1", 10, "1.1.1.1", "start");
  assert.equal(r.ok, false);
});

test("one claim per student; retries never consume another allowance", () => {
  setBeta({ trialEnabled: true, maxParticipants: 2 });
  const v = viewer("u-a");
  assert.ok(v.features.has("lecture.generate") && v.features.has("qbank.access"), "eligible trial = full Advanced study features");
  assert.deepEqual(generationCheck(v, "u-lec-a1", 10, "1.1.1.1", "start"), { ok: true, trial: true });
  const v2 = viewer("u-a");
  assert.equal(v2.trial?.remaining, 0);
  assert.equal(generationCheck(v2, "u-lec-a2", 10, "1.1.1.1", "start").ok, false, "a second lecture is refused");
  assert.equal(generationCheck(v2, "u-lec-a1", 10, "1.1.1.1", "retry").ok, true, "resume of the trial lecture is free");
  assert.equal(readDB().trials!.length, 1);
  assert.deepEqual(readDB().trials![0].lectureIds, ["u-lec-a1"]);
});

test("email aliases, page limits, IP limits and the participant cap are enforced", () => {
  mkUser("u-alias", "alicesmith@googlemail.com");
  assert.equal(generationCheck(viewer("u-alias"), "u-lec-x", 10, "2.2.2.2", "start").ok, false, "gmail alias of an existing claim");
  mkUser("u-b", "bob@uni.edu");
  const big = generationCheck(viewer("u-b"), "u-lec-b", 500, "3.3.3.3", "start");
  assert.equal(big.ok, false);
  assert.equal((big as { status: number }).status, 413);
  setBeta({ maxClaimsPerIp: 1 });
  assert.equal(generationCheck(viewer("u-b"), "u-lec-b", 10, "1.1.1.1", "start").ok, false, "same network as an earlier claim");
  assert.equal(generationCheck(viewer("u-b"), "u-lec-b", 10, "3.3.3.3", "start").ok, true);
  mkUser("u-c", "carol@uni.edu");
  assert.equal(generationCheck(viewer("u-c"), "u-lec-c", 10, "4.4.4.4", "start").ok, false, "participant cap (2) reached");
  mutate((db) => (db.users.find((u) => u.id === "u-c")!.betaAccess = "granted"));
  assert.equal(generationCheck(viewer("u-c"), "u-lec-c", 10, "4.4.4.4", "start").ok, true, "owner-granted access is exempt from the participant cap");
});

test("concurrent claims for two lectures bind only one", () => {
  mkUser("u-d", "dan@uni.edu", "none", { betaAccess: "granted" });
  const user = readDB().users.find((u) => u.id === "u-d")!;
  const results = [beta.claimTrial(user, "u-lec-d1", "5.5.5.5"), beta.claimTrial(user, "u-lec-d2", "5.5.5.5")];
  assert.equal(results.filter((r) => r.ok).length, 1);
});

test("generated trial content stays available after the trial ends", () => {
  beta.markTrialLecture("u-a", "u-lec-a1", true);
  setBeta({ trialEnabled: false });
  const v = viewer("u-a");
  assert.equal(v.features.has("lecture.generate"), false, "no more generation");
  assert.ok(v.features.has("qbank.access") && v.features.has("flashcards.review"), "Advanced study access to the trial pack is kept");
});

test("spending, token and pause guards stop trial jobs; paid plans and revocation behave", () => {
  setBeta({ trialEnabled: true, trialSpendCapUsd: 0.5, betaBudgetUsd: 1, maxTokensPerTrial: 1000 });
  assert.throws(() => beta.trialGuard("u-b", 0, 0.6), /spending limit/);
  assert.throws(() => beta.trialGuard("u-b", 5000, 0.01), /token limit/);
  assert.throws(() => beta.trialGuard("u-b", 0, 2), /beta budget/);
  beta.trialGuard("u-b", 10, 0.01);
  setBeta({ generationPaused: true });
  assert.throws(() => beta.trialGuard("u-b", 0, 0), /paused/);
  mkUser("u-paid", "paid@uni.edu", "basic");
  const paused = generationCheck(viewer("u-paid"), "u-lec-p", 10, "6.6.6.6", "start");
  assert.equal((paused as { status: number }).status, 503, "emergency pause blocks every plan");
  setBeta({ generationPaused: false });
  assert.deepEqual(generationCheck(viewer("u-paid"), "u-lec-p", 10, "6.6.6.6", "start"), { ok: true, trial: false }, "Basic keeps its normal allowance path");
  mutate((db) => (db.users.find((u) => u.id === "u-b")!.betaAccess = "revoked"));
  const vb = viewer("u-b");
  assert.equal(vb.features.has("lecture.generate"), false);
  assert.equal(vb.features.has("tutor"), false, "revoked: no AI tutor");
  assert.ok(vb.features.has("lecture.study"), "revoked: generated content still readable");
});
