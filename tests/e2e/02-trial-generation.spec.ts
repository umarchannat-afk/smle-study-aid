import { test, expect } from "@playwright/test";
import { adminAct, lectureBody, newStudent, ownerPage, signupAPI, trialState, uniqueEmail, waitForJob } from "./helpers";

test.describe.configure({ mode: "serial" });

test("trial: closed by default, verified email required, one claim, free retry, isolation", async ({ browser }) => {
  const owner = await ownerPage(browser);
  // closed by default
  await owner.page.goto("/");
  await expect(owner.page.locator("[data-trial]").first()).toHaveAttribute("data-trial", "closed");

  // unverified student cannot upload/generate even once the trial is open
  const raw = await browser.newContext();
  await signupAPI(raw.request, "Unverified", uniqueEmail("unverified"));
  expect((await adminAct(owner.page.request, { type: "beta-config", patch: { trialEnabled: true } })).status()).toBe(200);
  await owner.page.goto("/");
  await expect(owner.page.locator("[data-trial]").first()).toHaveAttribute("data-trial", "open");
  expect((await raw.request.post("/api/lectures", { data: lectureBody("Blocked lecture") })).status()).toBe(403);
  expect((await trialState(raw.request)).trial?.canGenerate ?? false).toBe(false);

  // verified student: upload starts the single trial generation (fake AI: sections fail, nothing is charged)
  const s = await newStudent(browser, "trial");
  await s.page.goto("/dashboard");
  await expect(s.page.getByTestId("trial-banner")).toBeVisible();
  const up = await s.page.request.post("/api/lectures", { data: lectureBody("Trial lecture") });
  expect(up.status(), await up.text()).toBe(200);
  const { id, generation } = (await up.json()) as { id: string; generation: { started: boolean; jobId?: string; reason?: string } };
  let jobId = generation.jobId;
  if (!generation.started) {
    const st = await s.page.request.post("/api/generate", { data: { action: "start", lectureId: id } });
    expect(st.status(), await st.text()).toBe(200);
    jobId = ((await st.json()) as { job: { id: string } }).job.id;
  }
  const status = await waitForJob(s.page.request, jobId!);
  expect(["incomplete", "failed", "done"]).toContain(status);
  let t = await trialState(s.page.request);
  expect(t.trial?.lectureIds).toEqual([id]);
  expect(t.trial?.remaining).toBe(0);

  // interrupted/failed generation: retry resumes the same lecture and never consumes another allowance
  const retry = await s.page.request.post("/api/generate", { data: { action: "retry", jobId } });
  expect(retry.status(), await retry.text()).toBe(200);
  await waitForJob(s.page.request, jobId!);
  t = await trialState(s.page.request);
  expect(t.trial?.lectureIds).toEqual([id]);

  // a second lecture is refused
  expect((await s.page.request.post("/api/lectures", { data: lectureBody("Second lecture") })).status()).toBe(403);

  // the lecture page shows the honest generation state
  await s.page.goto(`/lectures/${id}`);
  await expect(s.page.getByRole("heading", { name: "Trial lecture" }).first()).toBeVisible();

  // isolation: another student cannot see or open it
  const other = await newStudent(browser, "other");
  const list = (await (await other.page.request.get("/api/lectures")).json()) as { lectures: { id: string }[] };
  expect(list.lectures.some((l) => l.id === id)).toBe(false);
  const resp = await other.page.goto(`/lectures/${id}`);
  expect(resp?.status()).toBe(404);

  await adminAct(owner.page.request, { type: "beta-config", patch: { trialEnabled: false } });
  await Promise.all([owner.context.close(), raw.close(), s.context.close(), other.context.close()]);
});
