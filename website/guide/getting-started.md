# Getting started

## What you need

- Node 20 or later.
- A TypeScript repo, ideally with a front-end folder and an API folder. agent-ready finds `apps/web` and `apps/api`, `frontend` and `server`, `client` and `backend`, and similar. You can name them yourself.
- Docker, if you use the DynamoDB integration tests locally.

agent-ready has no dependencies of its own and runs straight from GitHub.

## 1. See the plan

At the root of your repo:

```bash
npx github:maskeynihal/agent-ready init --dry-run
```

It prints what it would do, and writes nothing:

```text
agent-ready 0.1.0 -> .
  package manager: npm (workspaces)
  web: apps/web   api: apps/api
  parts: agents, cursor, claude, quality, tests, dynamodb, e2e, guards, evals, ci

Create (41)
  .agents/skills/feature-workflow/SKILL.md
  ...
Keep yours (already exists) (2)
  .prettierrc.json
  tsconfig.json
Add scripts (17)
  typecheck: tsc -p apps/api && tsc -p apps/web && tsc -p packages/shared && tsc -p .
  ...
Keep your scripts (ours differ, see --force) (1)
  lint: yours "eslint .", ours "eslint . --max-warnings=0"
Add dev dependencies (23)
  ...
```

## 2. Install

```bash
npx github:maskeynihal/agent-ready init
```

It asks before writing, then:

1. copies the parts you chose, with your folder names and package manager filled in;
2. adds scripts and dev dependencies to `package.json`, keeping any script you already have;
3. adds `coverage/`, `playwright-report/`, `test-results/` and `reports/` to `.gitignore`;
4. records what it added in `.agent-ready.json`;
5. runs your package manager's install and formats the new files.

Only want some of it? Choose parts:

```bash
# just the agent files, for a repo that already has its tooling
npx github:maskeynihal/agent-ready init --only agents,cursor,claude

# everything except DynamoDB and Playwright
npx github:maskeynihal/agent-ready init --skip dynamodb,e2e
```

With only the agent files, `verify:fast` and `verify` are built from the check scripts you already have (`typecheck`, `lint`, `test` and so on), and the brief leaves out commands your repo doesn't have. If there are no check scripts at all, the plan says so: add a `verify:fast` script, because the stop hooks have nothing to run without it.

See [what each part adds](/guide/what-you-get) and [every option](/reference/cli).

## 3. Fill in the brief

Two files need you, because only you know the answers:

- **`AGENTS.md`**: replace the placeholder with one paragraph on what the app does and who uses it, and check the folder list.
- **`docs/inventory.md`**: list the libraries you use (and what they replace), and the helpers that already exist. This is the single best guard against agents reinventing code.

## 4. Run the checks

```bash
npm run verify:fast
npm run verify
```

On an existing codebase, expect findings. Don't fix them all in one go: [roll it out in steps](/guide/rolling-out).

## 5. Point your agents at it

Nothing else to configure. Cursor picks up `.cursor/rules` and `.cursor/hooks.json`, Claude Code reads `CLAUDE.md` and `.claude/settings.json`, and other agents read `AGENTS.md`. Then [work with the skills](/guide/workflow).
