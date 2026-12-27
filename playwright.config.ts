import { defineConfig, devices } from "@playwright/test";
import dotenv from "dotenv";
import { workspaceEnabled } from "./lib/config/deployment";

dotenv.config({ path: ".env.local" });

export const QA_STORAGE_STATE = "playwright/artifacts/.auth/qa.json";

export default defineConfig({
  testDir: "./playwright/tests",
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 1,
  workers: 1,
  outputDir: "./playwright/artifacts/test-results",
  reporter: [
    ["list"],
    [
      "html",
      {
        open: "never",
        outputFolder: "./playwright/artifacts/html-report",
      },
    ],
  ],
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL || "http://localhost:3000",
    headless: process.env.PLAYWRIGHT_HEADLESS === "1" || !!process.env.CI,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  projects: workspaceEnabled()
    ? [
        {
          name: "setup",
          testMatch: /auth\.setup\.ts/,
          testDir: "./playwright/setup",
        },
        {
          name: "chromium",
          testIgnore: /hosted-accounts\.spec\.ts/,
          use: {
            ...devices["Desktop Chrome"],
            storageState: QA_STORAGE_STATE,
          },
          dependencies: ["setup"],
        },
      ]
    : [
        {
          name: "chromium",
          testMatch:
            /\/(access-review|assessment-worksheet|hosted-accounts|onboarding-funnel|public-pages)\.spec\.ts/,
          use: devices["Desktop Chrome"],
        },
      ],
  webServer: process.env.PLAYWRIGHT_BASE_URL
    ? undefined
    : {
        command: "pnpm dev",
        url: "http://localhost:3000",
        reuseExistingServer: !process.env.CI,
        timeout: 120 * 1000,
      },
});
