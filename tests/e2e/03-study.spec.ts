import { test, expect } from "@playwright/test";
import { ownerPage } from "./helpers";

// Bundled synthetic demo lecture (content/lectures). The owner account has every feature, so every section is reachable.
const LECTURE = "/lectures/micro-gastritis-viral-ge";
const TABS = ["overview", "slides", "summaries", "concepts", "atlas", "games", "keywords", "flashcards", "mcq", "clinical", "weakness", "final", "numbers", "related", "coverage"];

test("every study section opens without errors", async ({ browser }) => {
  const { context, page } = await ownerPage(browser);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(LECTURE);
  for (const id of TABS) {
    await page.getByTestId(`tab-${id}`).click();
    await expect(page.getByTestId(`tab-${id}`)).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#study-panel")).not.toBeEmpty();
  }
  expect(errors).toEqual([]);
  await context.close();
});

test("flashcards flip and rate; MCQs explain the answer", async ({ browser }) => {
  const { context, page } = await ownerPage(browser);
  await page.goto(`${LECTURE}?tab=flashcards`);
  await page.getByTestId("tab-flashcards").click();
  await expect(page.getByTestId("flashcard").first()).toBeVisible();
  await page.getByTestId("card-flip").first().click();
  await expect(page.getByTestId("card-back").first()).toBeVisible();
  await page.locator('[data-testid^="rate-"]').first().click();

  await page.getByTestId("tab-mcq").click();
  const player = page.getByTestId("mcq-player");
  await expect(player).toBeVisible();
  const before = await player.innerText();
  await page.getByTestId("opt-0").first().click();
  await expect.poll(async () => (await player.innerText()) !== before).toBe(true);
  await expect(player).toContainText(/correct|why|explanation|not quite/i);
  await context.close();
});

test("Arabic mode switches the interface to RTL and back", async ({ browser }) => {
  const { context, page } = await ownerPage(browser);
  await page.goto(LECTURE);
  await page.getByTestId("language-switch").first().click();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  await page.getByTestId("language-switch").first().click();
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await context.close();
});
