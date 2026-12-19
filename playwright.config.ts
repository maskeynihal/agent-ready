import { defineConfig, devices } from "@playwright/test";

const isCI = Boolean(process.env.CI);

// Ports and table for this checkout. DynamoDB Local must be running: `docker compose up -d dynamodb`.
const API_PORT = Number(process.env.E2E_API_PORT ?? 3001);
const WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 5173);
const TABLE = process.env.E2E_TABLE ?? "taskboard-e2e";
const DDB = process.env.DYNAMODB_ENDPOINT ?? "http://localhost:8000";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  reporter: isCI ? [["list"], ["html", { open: "never" }]] : [["list"]],
  use: {
    baseURL: `http://localhost:${String(WEB_PORT)}`,
    trace: "on-first-retry", // proof for flaky or failing runs; view with `npx playwright show-trace`
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      command: `sh -c "npm run -s create-table -w apps/api || true; npm run start -w apps/api"`,
      env: {
        PORT: String(API_PORT),
        TABLE_NAME: TABLE,
        DYNAMODB_ENDPOINT: DDB,
        AWS_ACCESS_KEY_ID: "local",
        AWS_SECRET_ACCESS_KEY: "local",
        CORS_ORIGIN: `http://localhost:${String(WEB_PORT)}`,
      },
      url: `http://localhost:${String(API_PORT)}/health`,
      reuseExistingServer: !isCI,
      timeout: 60_000,
    },
    {
      command: `npm run dev -w apps/web -- --port ${String(WEB_PORT)} --strictPort`,
      env: { VITE_API_URL: `http://localhost:${String(API_PORT)}` },
      url: `http://localhost:${String(WEB_PORT)}`,
      reuseExistingServer: !isCI,
      timeout: 60_000,
    },
  ],
});
