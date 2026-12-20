import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// Projects: fast unit tests (node), React tests (jsdom) and, with DynamoDB,
// integration tests (node + DynamoDB Local, started once per run).
export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "unit",
          environment: "node",
          include: [
            "__API_DIR__/**/*.test.ts",
            "packages/*/src/**/*.test.ts",
            "scripts/**/*.test.ts",
          ],
          exclude: ["**/*.int.test.ts", "**/node_modules/**"],
        },
      },
      {
        plugins: [react()],
        test: {
          name: "web",
          environment: "jsdom",
          include: ["__WEB_DIR__/**/*.test.{ts,tsx}"],
          setupFiles: ["./test/setup-web.ts"],
        },
      },
      // @if dynamodb
      {
        test: {
          name: "integration",
          environment: "node",
          include: ["**/*.int.test.ts"],
          exclude: ["**/node_modules/**", "**/dist/**"],
          globalSetup: ["./test/dynamodb/global-setup.ts"],
          testTimeout: 30_000,
          hookTimeout: 120_000,
        },
      },
      // @endif
    ],
    coverage: {
      provider: "v8",
      // Since Vitest 4 you must list what to measure, or untested files are invisible.
      include: [
        "__WEB_DIR__/src/**/*.{ts,tsx}",
        "__API_DIR__/src/**/*.ts",
        "packages/*/src/**/*.ts",
      ],
      exclude: ["**/*.test.*", "**/*.d.ts", "**/main.{ts,tsx}"],
      reporter: ["text-summary", "json-summary", "html"],
      // Ratchet: starts at 0 so CI is green on day one, whatever your coverage is today.
      // Run `test:cov` once and commit: autoUpdate raises these to today's numbers, and from
      // then on they can only go up. Commit threshold changes in their own commit.
      thresholds: {
        lines: 0,
        functions: 0,
        branches: 0,
        statements: 0,
        autoUpdate: (next) => Math.floor(next),
      },
    },
  },
});
