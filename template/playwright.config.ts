import { defineConfig, devices } from "@playwright/test";

const isCI = Boolean(process.env["CI"]);

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  reporter: isCI ? [["list"], ["html", { open: "never" }]] : [["list"]],
  use: {
    baseURL: "http://localhost:5173",
    trace: "on-first-retry", // proof for flaky or failing runs; view with `__EXEC__ playwright show-trace`
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  // Start the API and the web app. Adjust commands and ports to your repo.
  webServer: [
    {
      command: "__RUN__ dev:api",
      url: "http://localhost:3000/health",
      reuseExistingServer: !isCI,
      timeout: 60_000,
    },
    {
      command: "__RUN__ dev:web",
      url: "http://localhost:5173",
      reuseExistingServer: !isCI,
      timeout: 60_000,
    },
  ],
});
