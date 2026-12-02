import { defineConfig, devices } from "@playwright/test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * Browser regression suite. Runs against a dev server on a THROWAWAY data folder with:
 *  - E2E_FAKE_AI=1: zero-cost fake model (no network, no credits); generation runs and its sections fail validation
 *  - EMAIL_PROVIDER=file: emails are appended to <data>/dev-outbox.jsonl instead of being sent
 *  - every real AI key emptied (overrides .env.local) and the local Ollama fallback pointed at a dead port
 * It never touches .data/ or any real database.
 *
 * First run:  npx playwright install chromium   (or set PW_CHANNEL=chrome to use an installed Google Chrome)
 * Then:       npm run test:e2e
 */
const PORT = Number(process.env.E2E_PORT ?? 3150);
const dataDir = (process.env.E2E_DATA_DIR ??= fs.mkdtempSync(path.join(os.tmpdir(), "smle-e2e-")));

export default defineConfig({
  testDir: "tests/e2e",
  testMatch: /.*\.spec\.ts$/,
  fullyParallel: false,
  workers: 1, // specs share one server and one data folder
  retries: 0,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: "retain-on-failure",
    ...devices["Desktop Chrome"],
    ...(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {}),
  },
  webServer: {
    command: `npx next dev -p ${PORT} -H 127.0.0.1`,
    url: `http://127.0.0.1:${PORT}/api/health`,
    timeout: 180_000,
    reuseExistingServer: false,
    env: {
      SMLE_DATA_DIR: dataDir,
      NEXT_DIST_DIR: ".next-e2e",
      E2E_FAKE_AI: "1",
      EMAIL_PROVIDER: "file",
      REQUIRE_EMAIL_VERIFICATION: "true",
      OWNER_EMAIL: "owner@e2e.test",
      AI_API_KEY: "", GEMINI_API_KEY: "", EXPLABS_API_KEY: "", GROQ_API_KEY: "", OPENROUTER_API_KEY: "", XAI_API_KEY: "",
      AI_PROVIDER: "", AI_FALLBACK: "none", OLLAMA_BASE_URL: "http://127.0.0.1:9",
      TURNSTILE_SECRET: "", NEXT_PUBLIC_TURNSTILE_SITE_KEY: "", ALLOW_MOCK_BILLING: "", DEMO_MODE: "",
      AI_MONTHLY_BUDGET_USD: "25", AI_JOB_BUDGET_USD: "5",
      RATE_LIMIT_SIGNUP: "200/3600", RATE_LIMIT_LOGIN: "200/600", RATE_LIMIT_EMAIL: "200/3600", RATE_LIMIT_GENERATE: "200/3600",
    },
  },
});
