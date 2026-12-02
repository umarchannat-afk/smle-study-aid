/**
 * Server-side persistence for the local prototype: a JSON file in .data/db.json.
 * The shape mirrors db/schema.sql so it can be swapped for PostgreSQL/Supabase
 * (see docs/DATABASE.md). Server-only — never import from client components.
 */
import "server-only";
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "../paths";
import crypto from "node:crypto";
import { DEFAULT_PLANS, type PlanConfig, type PlanId, type Feature } from "@/config/plans";

export type Role = "student" | "admin" | "educator";
export type SubscriptionStatus = "active" | "canceled" | "past_due" | "expired" | "none";

export type User = {
  id: string;
  email: string;
  name: string;
  passwordHash?: string; // scrypt
  role: Role;
  demo?: boolean; // seeded demonstration account
  owner?: boolean; // set ONLY by scripts/init-owner.mjs (server shell access); never by any API route
  /** owner decision for the free beta (granted = invited / exempt from participant cap; revoked = no trial, no AI) */
  betaAccess?: "granted" | "revoked";
  /** set at sign-up when the Turnstile human check passed */
  humanVerifiedAt?: string;
  /** set when the user follows the emailed verification link (or resets the password by email) */
  emailVerifiedAt?: string;
  /** bumped on password reset; sessions signed with an older version are rejected */
  sessionVersion?: number;
  /** owner override of this user's monthly generation allowance (null/undefined = plan default) */
  genAllowance?: number;
  createdAt: string;
  profile?: {
    country?: string;
    university?: string;
    program?: string;
    year?: number;
    semester?: number;
    subjects?: string[];
    goals?: string[];
    language?: "en" | "ar-en";
    onboarded?: boolean;
    /** user authorised sending lecture text to the configured cloud AI provider (free tier confirmed) */
    cloudConsent?: boolean;
    cloudConsentAt?: string;
    /** cloud providers this account authorised for its lecture text (per provider); empty = local only */
    cloudProviders?: string[];
    /** language and voice preferences (synced from any device) */
    studyPrefs?: Record<string, unknown>;
  };
};

export type Subscription = {
  userId: string;
  plan: PlanId;
  status: SubscriptionStatus;
  provider: "mock" | "none";
  currentPeriodEnd?: string;
  cancelAtPeriodEnd?: boolean;
  updatedAt: string;
};

export type Invoice = {
  id: string;
  userId: string;
  plan: PlanId;
  amountUsd: number;
  status: "paid-demo" | "failed-demo" | "refunded-demo";
  createdAt: string;
  note: string;
};

export type UsageEvent = {
  id: string;
  userId: string;
  kind: "generation" | "tutor";
  lectureId?: string;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  model: string;
  ok: boolean;
  error?: string;
  createdAt: string;
  /** provider that answered */
  provider?: string;
  /** token counts reported by the provider (false = estimated from text length; undefined = recorded before this field existed) */
  tokensReported?: boolean;
  /** free = zero-cost model; price-table = known price; default-price = unknown model priced at the conservative default */
  costBasis?: "free" | "price-table" | "default-price";
  /** set by the cost audit when a record was re-priced (original value kept) */
  costUsdOriginal?: number;
  costCorrection?: string;
};

export type Report = {
  id: string;
  userId: string;
  lectureId: string;
  itemId: string;
  kind: "question" | "flashcard" | "explanation" | "other";
  message: string;
  status: "open" | "resolved";
  createdAt: string;
};

export type FeedbackCategory = "explanation" | "animation" | "mcq" | "missing" | "translation" | "suggestion";
export type Feedback = {
  id: string;
  userId: string;
  category: FeedbackCategory;
  message: string;
  lectureId?: string;
  page?: string;
  status: "open" | "resolved";
  createdAt: string;
};

export type DB = {
  version: 1;
  users: User[];
  subscriptions: Subscription[];
  invoices: Invoice[];
  usage: UsageEvent[];
  reports: Report[];
  waitlist: { email: string; createdAt: string; studentProof?: string }[];
  verifications: { userId: string; status: "pending" | "approved" | "rejected"; note: string; createdAt: string }[];
  discounts: { code: string; percentOff: number; active: boolean; note: string }[];
  announcements: { id: string; text: string; active: boolean; createdAt: string }[];
  planOverrides: Partial<Record<PlanId, Partial<Pick<PlanConfig, "priceUsd" | "name" | "available" | "allowances" | "tagline">>>>;
  featureFlags: Partial<Record<Feature, boolean>>; // false = globally disabled
  progress: Record<string, { updatedAt: number; data: unknown }>;
  edits: { id: string; lectureId: string; itemId: string; field: string; before: string; after: string; by: string; createdAt: string }[];
  /** free trial + beta controls (src/lib/beta.ts); missing = defaults (trial disabled) */
  beta?: Partial<import("../beta").BetaConfig>;
  trials?: import("../beta").TrialClaim[];
  feedback?: Feedback[];
  /** single-use email tokens; only the SHA-256 of each token is stored (src/lib/auth/email-tokens.ts) */
  emailTokens?: EmailToken[];
  /** owner beta invitations by email (src/lib/beta.ts) */
  invites?: { email: string; createdAt: string; by: string }[];
};

export type EmailToken = { id: string; userId: string; kind: "verify" | "reset"; hash: string; createdAt: string; expiresAt: string; usedAt?: string };

// DATA_DIR comes from lib/paths (SMLE_DATA_DIR override)
const DB_FILE = path.join(DATA_DIR, "db.json");

export function hashPassword(pw: string) {
  const salt = crypto.randomBytes(16).toString("hex");
  const h = crypto.scryptSync(pw, salt, 32).toString("hex");
  return `scrypt$${salt}$${h}`;
}
export function verifyPassword(pw: string, stored?: string) {
  if (!stored) return false;
  const [, salt, h] = stored.split("$");
  const calc = crypto.scryptSync(pw, salt, 32);
  return crypto.timingSafeEqual(calc, Buffer.from(h, "hex"));
}

function seed(): DB {
  const now = new Date().toISOString();
  const mk = (id: string, email: string, name: string, role: Role): User => ({
    id, email, name, role, demo: true, createdAt: now,
    profile: { country: "Saudi Arabia", university: "Batterjee Medical College", program: "MBBS", year: 2, semester: 1, language: "en", onboarded: true },
  });
  // demo accounts (including the demo administrator) exist only in local development
  const users = process.env.NODE_ENV !== "development" ? [] : [
    mk("u-basic", "basic@demo.local", "Demo Student (Basic)", "student"),
    mk("u-advanced", "advanced@demo.local", "Demo Student (Advanced)", "student"),
    mk("u-admin", "admin@demo.local", "Demo Administrator", "admin"),
    mk("u-free", "free@demo.local", "Demo Visitor (no plan)", "student"),
  ];
  const sub = (userId: string, plan: PlanId): Subscription => ({ userId, plan, status: plan === "none" ? "none" : "active", provider: "mock", updatedAt: now });
  return {
    version: 1,
    users,
    subscriptions: users.length ? [sub("u-basic", "basic"), sub("u-advanced", "advanced"), sub("u-admin", "advanced"), sub("u-free", "none")] : [],
    invoices: [],
    usage: [],
    reports: [],
    waitlist: [],
    verifications: [],
    discounts: !users.length ? [] : [{ code: "DEMO10", percentOff: 10, active: true, note: "Seeded demonstration code (mock billing only)" }],
    announcements: [],
    planOverrides: {},
    featureFlags: {},
    progress: {},
    edits: [],
  };
}

// Process-wide DBS.cache shared by every route bundle so concurrent routes never overwrite each other.
const GDB = globalThis as unknown as { __smleDb?: { cache: DB | null; mtime?: number } };
const DBS = (GDB.__smleDb ??= { cache: null });

function fileMtime() { try { return fs.statSync(DB_FILE).mtimeMs; } catch { return 0; } }
export function readDB(): DB {
  // reload when db.json was changed outside this process (e.g. the owner-initialisation command)
  if (DBS.cache && fileMtime() === DBS.mtime) return DBS.cache;
  if (!fs.existsSync(DB_FILE)) {
    DBS.cache = seed();
    writeDB(DBS.cache);
    return DBS.cache;
  }
  try {
    DBS.cache = JSON.parse(fs.readFileSync(DB_FILE, "utf8")) as DB;
    DBS.mtime = fileMtime();
  } catch (e) {
    // never overwrite an unreadable database with a fresh one: that would erase every account
    throw new Error(`Database file ${DB_FILE} could not be read (${(e as Error).message}). Restore it from ${BACKUP_DIR} (copy the newest db-*.json to db.json); it was not replaced.`);
  }
  return DBS.cache!;
}

/** Hourly rotating snapshot of db.json (keeps the newest 48) taken before it is overwritten. Recovery: copy one back to db.json. */
const BACKUP_DIR = path.join(DATA_DIR, "backups");
function snapshot() {
  try {
    if (!fs.existsSync(DB_FILE)) return;
    const hour = new Date().toISOString().slice(0, 13).replace(/[-T:]/g, "");
    const target = path.join(BACKUP_DIR, `db-${hour}.json`);
    if (fs.existsSync(target)) return;
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    fs.copyFileSync(DB_FILE, target);
    const old = fs.readdirSync(BACKUP_DIR).filter((f) => /^db-\d{10}\.json$/.test(f)).sort().slice(0, -48);
    for (const f of old) fs.rmSync(path.join(BACKUP_DIR, f), { force: true });
  } catch { /* a failed snapshot never blocks a write */ }
}

export function writeDB(db: DB) {
  DBS.cache = db;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  snapshot();
  const tmp = DB_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(db, null, 1));
  fs.renameSync(tmp, DB_FILE);
  DBS.mtime = fileMtime();
}

export function mutate<T>(fn: (db: DB) => T): T {
  const db = readDB();
  const out = fn(db);
  writeDB(db);
  return out;
}

export function resetDB() {
  DBS.cache = seed();
  writeDB(DBS.cache);
}

export const newId = (p: string) => `${p}-${crypto.randomBytes(6).toString("hex")}`;

export function effectivePlans(db = readDB()): Record<PlanId, PlanConfig> {
  const out = structuredClone(DEFAULT_PLANS);
  for (const [id, o] of Object.entries(db.planOverrides) as [PlanId, Partial<PlanConfig>][]) {
    if (!o) continue;
    out[id] = { ...out[id], ...o, allowances: { ...out[id].allowances, ...(o.allowances || {}) } };
  }
  return out;
}
