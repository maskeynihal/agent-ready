// What each part of the kit installs: template files (paths as they appear under
// template/), package.json scripts and dev dependencies. Scripts use the __RUN__ token,
// which becomes "npm run", "pnpm run", "yarn run" or "bun run".

/** @typedef {{ name: string, summary: string, files: string[], scripts?: Record<string,string>, devDependencies?: Record<string,string>, gitignore?: string[], requires?: string[], optional?: boolean }} Module */
// optional: left out unless asked for with --with or --only.

/** @type {Module[]} */
export const MODULES = [
  {
    name: "agents",
    summary: "AGENTS.md, the library inventory, the retro log and Agent Skills (feature-workflow, fix-bug, react-best-practices, pr-proof, retro, improve-setup, eval-setup)",
    files: ["AGENTS.md", "docs/inventory.md", "docs/agent-retros.md", "docs/plans/.gitkeep", ".agents/skills/"],
  },
  {
    name: "cursor",
    summary: "Cursor project rules, hooks (format on edit, verify on stop) and Bugbot review rules",
    files: [
      ".cursor/rules/00-core.mdc",
      ".cursor/rules/api.mdc",
      ".cursor/rules/react.mdc",
      ".cursor/rules/testing.mdc",
      ".cursor/rules/typescript.mdc",
      ".cursor/hooks.json",
      ".cursor/hooks/",
      ".agents/hooks/",
      ".cursor/BUGBOT.md",
    ],
  },
  {
    name: "claude",
    summary: "CLAUDE.md (imports AGENTS.md), Claude Code hooks (format on edit, verify on stop), and entries that load the shared skills and rules",
    files: ["CLAUDE.md", ".claude/settings.json", ".claude/hooks/", ".agents/hooks/"],
  },
  {
    name: "quality",
    summary: "Strict TypeScript, ESLint (type-aware, React Hooks, SonarJS) and Prettier",
    files: [
      "tsconfig.base.json",
      "tsconfig.json",
      "__WEB_DIR__/tsconfig.json",
      "__API_DIR__/tsconfig.json",
      "eslint.config.mjs",
      "eslint/react-rules.mjs",
      ".prettierrc.json",
      ".prettierignore",
    ],
    scripts: {
      typecheck: "__TYPECHECK__",
      lint: "eslint . --max-warnings=0",
      "lint:fix": "eslint . --fix",
      format: "prettier --write .",
      "format:check": "prettier --check .",
    },
    devDependencies: {
      "@eslint/js": "^10.0.1",
      "@types/node": "^22",
      eslint: "^10.17.0",
      "eslint-config-prettier": "^10.2.0",
      "eslint-plugin-react-hooks": "^7.1.1",
      "eslint-plugin-sonarjs": "^4.2.3",
      globals: "^17.15.0",
      prettier: "^3.10.3",
      typescript: "~6.0.3",
      "typescript-eslint": "^8.76.0",
    },
  },
  {
    name: "tests",
    summary: "Vitest projects for API unit tests and React tests, with a coverage ratchet",
    files: ["vitest.config.ts", "test/setup-web.ts"],
    scripts: {
      test: "__TEST__",
      "test:watch": "__TEST_WATCH__",
      "test:cov": "vitest run --coverage",
    },
    devDependencies: {
      "@testing-library/jest-dom": "^8.0.0",
      "@testing-library/react": "^16.3.3",
      "@vitejs/plugin-react": "^6.3.1",
      "@vitest/coverage-v8": "^5.1.2",
      jsdom: "^31.3.0",
      vitest: "^5.1.2",
    },
    gitignore: ["coverage/"],
  },
  {
    name: "dynamodb",
    summary: "DynamoDB Local for integration tests (Testcontainers or docker compose) and data rules",
    requires: ["tests"],
    files: ["test/dynamodb/", "docker-compose.yml", ".cursor/rules/dynamodb.mdc"],
    scripts: { "test:int": "vitest run --project integration" },
    devDependencies: {
      "@aws-sdk/client-dynamodb": "^3.1194.0",
      "@aws-sdk/lib-dynamodb": "^3.1194.0",
      testcontainers: "^12.2.3",
    },
  },
  {
    name: "e2e",
    summary: "Playwright end-to-end tests that start your API and web app",
    files: ["playwright.config.ts", "e2e/smoke.spec.ts"],
    scripts: { "test:e2e": "playwright test" },
    devDependencies: { "@playwright/test": "^1.66.1" },
    gitignore: ["playwright-report/", "test-results/"],
  },
  {
    name: "guards",
    summary: "Architecture rules, dead-code and copy-paste checks, a guard against weakened checks, and a blast-radius report",
    files: [
      ".dependency-cruiser.cjs",
      "knip.json",
      ".jscpd.json",
      "scripts/blast-radius.sh",
      "scripts/affected.mjs",
      "scripts/guard.mjs",
    ],
    scripts: {
      guard: "node scripts/guard.mjs",
      "lint:deps": "depcruise __SRC_DIRS__ --config .dependency-cruiser.cjs --output-type err-long",
      knip: "knip",
      dup: "jscpd",
      "blast-radius": "bash scripts/blast-radius.sh",
    },
    devDependencies: { "dependency-cruiser": "^18.9.1", jscpd: "^5.4.4", knip: "^6.56.2" },
    gitignore: ["reports/"],
  },
  {
    name: "evals",
    summary: "Past tasks with hidden checks, to measure a change to the agent setup before keeping it",
    files: ["evals/README.md", "evals/tasks.json", "evals/checks/.gitkeep", "scripts/agent-eval.mjs"],
    scripts: { "agent-eval": "node scripts/agent-eval.mjs" },
    gitignore: ["evals/runs/"],
  },
  {
    name: "ci",
    summary: "GitHub Actions workflows (checks, and the guard with human approval) and a pull request template that asks for proof and blast radius",
    files: [".github/workflows/ci.yml", ".github/workflows/guard.yml", ".github/pull_request_template.md"],
  },
  {
    name: "factory",
    summary: "Opt-in software factory: agents build approved issues into draft pull requests, behind a gate (--with factory)",
    optional: true,
    requires: ["agents", "guards"],
    files: [
      "scripts/factory.mjs",
      "factory/",
      ".agents/skills/factory-spec/",
      ".github/ISSUE_TEMPLATE/factory-task.yml",
      ".github/workflows/factory.yml",
    ],
    scripts: { factory: "node scripts/factory.mjs" },
    gitignore: [".factory/"],
  },
];

export const MODULE_NAMES = MODULES.map((m) => m.name);
