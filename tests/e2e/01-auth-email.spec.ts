import { test, expect } from "@playwright/test";
import { PASSWORD, lastEmailLink, signupAPI, signupUI, uniqueEmail } from "./helpers";

test("registration sends a verification email; the link verifies once", async ({ page }) => {
  const email = uniqueEmail("reg");
  await signupUI(page, "Reg Student", email);
  await page.goto("/dashboard");
  await expect(page.getByTestId("verify-banner")).toBeVisible();
  await expect.poll(() => { try { return lastEmailLink(email, "verify"); } catch { return ""; } }).toContain("/api/auth/verify?token=");
  const link = lastEmailLink(email, "verify");
  await page.goto(link);
  await expect(page.getByTestId("verify-ok")).toBeVisible();
  await page.goto("/dashboard");
  await expect(page.getByTestId("verify-banner")).toHaveCount(0);
  await page.goto(link);
  await expect(page.getByTestId("verify-invalid")).toBeVisible();
});

test("password reset: same answer for unknown emails, single-use link, every old session signed out", async ({ browser }) => {
  const email = uniqueEmail("reset");
  const old = await browser.newContext();
  await signupAPI(old.request, "Reset Student", email);
  const me = async () => ((await (await old.request.get("/api/auth/me")).json()) as { user: unknown }).user;
  expect(await me()).not.toBeNull();

  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto("/login");
  await page.getByTestId("forgot-link").click();
  await page.getByTestId("forgot-email").fill("nobody-here@e2e.test");
  await page.getByTestId("forgot-submit").click();
  const neutral = await page.getByTestId("forgot-sent").innerText();
  await page.goto("/forgot-password");
  await page.getByTestId("forgot-email").fill(email);
  await page.getByTestId("forgot-submit").click();
  await expect(page.getByTestId("forgot-sent")).toHaveText(neutral);

  await expect.poll(() => { try { return lastEmailLink(email, "reset"); } catch { return ""; } }).toContain("/reset-password?token=");
  const link = lastEmailLink(email, "reset");
  await page.goto(link);
  await page.getByTestId("reset-password").fill("brand-new-pass-456");
  await page.getByTestId("reset-password2").fill("brand-new-pass-456");
  await page.getByTestId("reset-submit").click();
  await expect(page.getByTestId("reset-done")).toBeVisible();

  expect(await me(), "session from before the reset is rejected").toBeNull();
  expect((await ctx.request.post("/api/auth/login", { data: { email, password: PASSWORD } })).status()).toBe(401);
  expect((await ctx.request.post("/api/auth/login", { data: { email, password: "brand-new-pass-456" } })).status()).toBe(200);
  await page.goto(link);
  await page.getByTestId("reset-password").fill("third-pass-7890");
  await page.getByTestId("reset-password2").fill("third-pass-7890");
  await page.getByTestId("reset-submit").click();
  await expect(page.getByTestId("reset-error")).toBeVisible();
  await old.close(); await ctx.close();
});
