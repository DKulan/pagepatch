import { loadEnvFile } from "node:process";

import { defineConfig, devices } from "@playwright/test";

try {
  loadEnvFile(".env.local");
} catch {
  // CI and hosted smoke tests may inject environment variables directly.
}

const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3000";
const useHostedDeployment = Boolean(process.env.PLAYWRIGHT_BASE_URL);

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL,
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "firefox-public",
      testMatch: /public-site\.spec\.ts/,
      use: { ...devices["Desktop Firefox"] },
    },
  ],
  webServer: useHostedDeployment
    ? undefined
    : {
        command: "pnpm dev",
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
      },
});
