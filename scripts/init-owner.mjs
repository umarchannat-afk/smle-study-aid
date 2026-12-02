#!/usr/bin/env node
/**
 * One-time owner initialisation. Needs shell access to the server (e.g. `railway ssh`), so it cannot be
 * triggered over HTTP. Creates or promotes ONE owner account with permanent Advanced access.
 *   printf '%s' 'a-long-password' | node scripts/init-owner.mjs you@example.com
 *   node scripts/init-owner.mjs you@example.com     (promote an existing account; password unchanged)
 *   add --replace to move ownership to a different email.
 * The password is read from stdin (not argv) so it stays out of process lists.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const args = process.argv.slice(2);
const email = (args.find((a) => !a.startsWith("--")) ?? "").trim().toLowerCase();
const replace = args.includes("--replace");
if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
  console.error("Usage: node scripts/init-owner.mjs <email> [--replace]  (password via stdin)");
  process.exit(2);
}
const DATA = process.env.SMLE_DATA_DIR ? path.resolve(process.env.SMLE_DATA_DIR) : path.join(process.cwd(), ".data");
const FILE = path.join(DATA, "db.json");
if (!fs.existsSync(FILE)) {
  console.error(`No database at ${FILE}. Start the server once (it creates an empty database), then rerun.`);
  process.exit(1);
}

const password = process.stdin.isTTY ? "" : fs.readFileSync(0, "utf8").replace(/\r?\n$/, "");
const db = JSON.parse(fs.readFileSync(FILE, "utf8"));
const others = db.users.filter((u) => u.owner && u.email.toLowerCase() !== email);
if (others.length && !replace) {
  console.error("An owner already exists. Use --replace to move ownership.");
  process.exit(1);
}
for (const u of others) u.owner = false;

const now = new Date().toISOString();
let user = db.users.find((u) => u.email.toLowerCase() === email && !u.demo);
if (password && password.length < 12) {
  console.error("Password must be at least 12 characters.");
  process.exit(1);
}
if (!user) {
  if (!password) {
    console.error("New owner account: pipe a password of at least 12 characters on stdin.");
    process.exit(1);
  }
  user = { id: `u-${crypto.randomBytes(6).toString("hex")}`, email, name: "Owner", role: "admin", createdAt: now, profile: { onboarded: false } };
  db.users.push(user);
}
if (password) {
  const salt = crypto.randomBytes(16).toString("hex");
  user.passwordHash = `scrypt$${salt}$${crypto.scryptSync(password, salt, 32).toString("hex")}`;
}
user.owner = true;
user.role = "admin";
db.subscriptions = db.subscriptions.filter((s) => s.userId !== user.id);
db.subscriptions.push({ userId: user.id, plan: "advanced", status: "active", provider: "none", updatedAt: now });

fs.copyFileSync(FILE, path.join(DATA, `db.before-owner-${Date.now()}.json`));
const tmp = FILE + ".owner.tmp";
fs.writeFileSync(tmp, JSON.stringify(db, null, 1));
fs.renameSync(tmp, FILE);
console.log(`Owner set: ${email} (permanent Advanced; global AI budget caps still apply). The running server reloads it automatically.`);
