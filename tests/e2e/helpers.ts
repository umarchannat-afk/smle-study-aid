/** Shared helpers for the browser suite. Synthetic users and lectures only; data lives in the throwaway E2E_DATA_DIR. */
import { expect, type APIRequestContext, type Browser, type Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

export const DATA = process.env.E2E_DATA_DIR ?? "";
export const PASSWORD = "e2e-synthetic-pass-123";
export const OWNER = "owner@e2e.test"; // matches OWNER_EMAIL in playwright.config.ts (development-only owner)
let n = 0;
export const uniqueEmail = (tag: string) => `${tag}.${Date.now().toString(36)}${n++}@e2e.test`;

export async function signupUI(page: Page, name: string, email: string, password = PASSWORD) {
  await page.goto("/signup");
  await page.getByLabel("Your name").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByTestId("accept-terms").check();
  await page.getByTestId("signup-submit").click();
  await page.waitForURL(/\/(onboarding|dashboard)/);
}

export async function signupAPI(request: APIRequestContext, name: string, email: string, password = PASSWORD) {
  const r = await request.post("/api/auth/signup", { data: { name, email, password, acceptTerms: true } });
  if (r.status() === 409) return login(request, email, password);
  expect(r.status(), await r.text()).toBe(200);
}

export async function login(request: APIRequestContext, email: string, password = PASSWORD) {
  const r = await request.post("/api/auth/login", { data: { email, password } });
  expect(r.status(), await r.text()).toBe(200);
}

/** Latest email of a kind sent to `to` (EMAIL_PROVIDER=file writes them to <data>/dev-outbox.jsonl). */
export function lastEmailLink(to: string, kind: "verify" | "reset"): string {
  const file = path.join(DATA, "dev-outbox.jsonl");
  const lines = fs.existsSync(file) ? fs.readFileSync(file, "utf8").trim().split("\n").filter(Boolean) : [];
  const want = kind === "verify" ? /Confirm your/ : /Reset your/;
  const msg = lines.map((l) => JSON.parse(l) as { to: string; subject: string; text: string }).reverse().find((m) => m.to === to && want.test(m.subject));
  if (!msg) throw new Error(`no ${kind} email for ${to}`);
  const link = /https?:\/\/\S+/.exec(msg.text)?.[0];
  if (!link) throw new Error("email has no link");
  return link;
}

export async function verifyEmail(page: Page, email: string) {
  await expect.poll(() => { try { return lastEmailLink(email, "verify"); } catch { return ""; } }).not.toBe("");
  await page.goto(lastEmailLink(email, "verify"));
  await expect(page.getByTestId("verify-ok")).toBeVisible();
}

/** A signed-in page for a new, email-verified student. */
export async function newStudent(browser: Browser, tag: string) {
  const context = await browser.newContext();
  const page = await context.newPage();
  const email = uniqueEmail(tag);
  await signupAPI(page.request, `E2E ${tag}`, email);
  await verifyEmail(page, email);
  return { context, page, email };
}

/** The development owner (OWNER_EMAIL); created on first use. */
export async function ownerPage(browser: Browser) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await signupAPI(page.request, "E2E Owner", OWNER);
  return { context, page };
}

export const adminAct = (request: APIRequestContext, body: Record<string, unknown>) => request.post("/api/admin/config", { data: body });

/** Synthetic 3-page lecture (no real content). */
export function lectureBody(title: string, pages = 3) {
  return {
    title, subject: "Physiology", autoGenerate: true, mode: "complete",
    extraction: {
      lectureId: "e2e", sourceFile: "synthetic.pdf", fileHash: `h-${title}-${Date.now()}`, pageCount: pages, extractor: "e2e",
      pages: Array.from({ length: pages }, (_, i) => ({ n: i + 1, text: `Synthetic page ${i + 1}. Albumin carries unconjugated bilirubin to the liver. `.repeat(6), emphasis: [], imageCount: 0, needsReview: false })),
    },
  };
}

export async function waitForJob(request: APIRequestContext, jobId: string) {
  let status = "";
  await expect.poll(async () => {
    const r = await request.get(`/api/generate?job=${jobId}`);
    status = ((await r.json()) as { job?: { status: string } }).job?.status ?? "";
    return status === "queued" || status === "running" || status === "";
  }, { timeout: 90_000, intervals: [1000] }).toBe(false);
  return status;
}

export async function trialState(request: APIRequestContext) {
  const r = await request.get("/api/generate");
  return ((await r.json()) as { trial: { canGenerate: boolean; remaining: number; reason: string | null; lectureIds: string[] } | null; paused: boolean });
}
