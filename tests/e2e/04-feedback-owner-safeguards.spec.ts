import { test, expect } from "@playwright/test";
import { adminAct, lectureBody, newStudent, ownerPage, trialState, uniqueEmail } from "./helpers";

test.describe.configure({ mode: "serial" });

test("student feedback is saved and appears in the owner's Feedback tab", async ({ browser }) => {
  const s = await newStudent(browser, "fb");
  await s.page.goto("/dashboard");
  await s.page.getByTestId("feedback-open").click();
  await expect(s.page.getByTestId("feedback-dialog")).toBeVisible();
  await s.page.getByLabel("Broken animation or game").check();
  const note = `E2E feedback ${Date.now()}`;
  await s.page.getByTestId("feedback-message").fill(note);
  await s.page.getByTestId("feedback-send").click();
  await expect(s.page.getByTestId("feedback-sent")).toBeVisible();

  const owner = await ownerPage(browser);
  await owner.page.goto("/admin");
  await owner.page.getByRole("tab", { name: /Feedback/ }).click();
  await expect(owner.page.getByText(note)).toBeVisible();
  await Promise.all([s.context.close(), owner.context.close()]);
});

test("owner controls are refused to students and work for the owner", async ({ browser }) => {
  const s = await newStudent(browser, "nonowner");
  for (const body of [{ type: "beta-config", patch: { trialEnabled: true } }, { type: "invite", emails: ["x@e2e.test"] }, { type: "user-allowance", userId: "x", allowance: 50 }, { type: "email-verified", userId: "x", verified: true }]) {
    expect((await adminAct(s.page.request, body)).status(), body.type).toBe(403);
  }
  expect((await s.page.request.get("/api/admin/export?kind=students")).status()).toBe(403);
  await s.page.goto("/admin");
  await expect(s.page.getByTestId("admin-forbidden")).toBeVisible();

  const owner = await ownerPage(browser);
  await owner.page.goto("/admin");
  await owner.page.getByRole("tab", { name: "Students" }).click();
  const invitee = uniqueEmail("invitee");
  await owner.page.getByTestId("invite-emails").fill(invitee);
  await owner.page.getByTestId("invite-add").click();
  await expect(owner.page.getByTestId("invite-list")).toContainText(invitee);
  await owner.page.getByTestId("user-search").fill(s.email);
  await expect(owner.page.getByTestId("user-table").locator("tbody tr")).toHaveCount(1);
  const csv = await owner.page.request.get("/api/admin/export?kind=students");
  expect(csv.status()).toBe(200);
  expect(await csv.text()).not.toContain("@");
  await Promise.all([s.context.close(), owner.context.close()]);
});

test("spending safeguards: budget ceiling, emergency pause and trial budget stop AI work", async ({ browser }) => {
  const owner = await ownerPage(browser);
  expect((await adminAct(owner.page.request, { type: "beta-config", patch: { betaBudgetUsd: 100000 } })).status(), "above BETA_BUDGET_MAX_USD").toBe(400);

  // emergency pause from the UI blocks generation for everyone
  await owner.page.goto("/admin");
  await owner.page.getByRole("tab", { name: "Beta & trial" }).click();
  await owner.page.getByTestId("beta-toggle-pause").click();
  await expect.poll(async () => (await trialState(owner.page.request)).paused).toBe(true);
  const s = await newStudent(browser, "paused");
  expect((await adminAct(owner.page.request, { type: "beta-config", patch: { trialEnabled: true } })).status()).toBe(200);
  const blocked = await s.page.request.post("/api/lectures", { data: lectureBody("Paused lecture") });
  expect([403, 503]).toContain(blocked.status());
  expect((await trialState(s.page.request)).trial?.canGenerate ?? false).toBe(false);
  await owner.page.getByTestId("beta-toggle-pause").click();
  await expect.poll(async () => (await trialState(owner.page.request)).paused).toBe(false);

  // a zero beta budget closes the trial everywhere
  expect((await adminAct(owner.page.request, { type: "beta-config", patch: { betaBudgetUsd: 0 } })).status()).toBe(200);
  await owner.page.goto("/");
  await expect(owner.page.locator("[data-trial]").first()).toHaveAttribute("data-trial", "closed");
  expect((await s.page.request.post("/api/lectures", { data: lectureBody("No budget lecture") })).status()).toBe(403);
  await adminAct(owner.page.request, { type: "beta-config", patch: { betaBudgetUsd: 10, trialEnabled: false } });
  await Promise.all([s.context.close(), owner.context.close()]);
});
