# What you get

The kit comes in ten parts, plus one optional part. You get the ten unless you choose otherwise with `--only` or `--skip`, and the optional one with `--with factory`. Run `npx github:maskeynihal/agent-ready list` to see them.

## `agents`: the brief and the skills

| File                                    | What it's for                                                                                    |
| --------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `AGENTS.md`                             | The short brief every agent reads: project, commands, how to work, boundaries.                    |
| `docs/inventory.md`                     | Libraries you use and what they replace; helpers that already exist and where.                    |
| `docs/plans/`                           | Where the `feature-workflow` skill writes plans before coding.                                    |
| `.agents/skills/feature-workflow/`      | Understand, plan (and wait for a yes), build test-first in thin slices, verify, prove.           |
| `.agents/skills/fix-bug/`               | Reproduce with a failing test, explain the cause, fix it, check for the same bug elsewhere.      |
| `.agents/skills/react-best-practices/`  | Fast React: no request waterfalls, less JavaScript, fewer re-renders. Adapted from [Vercel's skill](https://github.com/vercel-labs/agent-skills/tree/main/skills/react-best-practices). |
| `.agents/skills/pr-proof/`              | Collect proof and blast radius and fill the PR template.                                         |
| `.agents/skills/retro/`                 | After each task, record what went wrong and propose a fix to the setup.                          |
| `.agents/skills/improve-setup/`         | Turn retros into one reviewed, measured change to the setup.                                     |
| `.agents/skills/eval-setup/`            | Measure a setup change on past tasks before keeping it.                                          |

Skills use the [Agent Skills](https://agentskills.io) format (`SKILL.md`).

## `cursor`: rules, hooks and review rules for Cursor

| File                             | What it's for                                                                                     |
| -------------------------------- | ------------------------------------------------------------------------------------------------- |
| `.cursor/rules/00-core.mdc`      | Always on: follow `AGENTS.md`, reuse first, small verified steps, what "done" means.              |
| `.cursor/rules/typescript.mdc`   | For `*.ts(x)`: no `any`, schemas at trust boundaries, handle `undefined` from index access.       |
| `.cursor/rules/react.mdc`        | For the web folder: hooks rules, where fetch, effects and timers live, tests by role and label.   |
| `.cursor/rules/api.mdc`          | For the API folder: validate at the edge, thin handlers, data access only through repositories.   |
| `.cursor/rules/dynamodb.mdc`     | For the data layer: one table definition, key helpers, the access-pattern list.                   |
| `.cursor/rules/testing.mdc`      | For tests: red then green, test behaviour, one journey per e2e test, never loosen a test.         |
| `.cursor/hooks.json`, `hooks/`   | Format each edited file; run `verify:fast` when the agent stops and send failures back.           |
| `.agents/hooks/verify-state.sh`  | Shared with Claude Code: decides whether the code still needs checking.                            |
| `.cursor/BUGBOT.md`              | What Bugbot should flag in review.                                                                 |

## `claude`: the same for Claude Code

| File                     | What it's for                                                                            |
| ------------------------ | ---------------------------------------------------------------------------------------- |
| `CLAUDE.md`              | Imports `AGENTS.md`, and points Claude Code at the skills and rules.                     |
| `.claude/settings.json`  | Hooks: format after each edit; on stop, run `verify:fast` and block the stop if it fails. |
| `.claude/hooks/`         | The hook scripts.                                                                        |
| `.claude/skills/`        | One short entry per skill, so Claude Code finds it. Each points to `.agents/skills/`.     |
| `.claude/rules/`         | The path rules, loaded when Claude Code opens a matching file. They point to `.cursor/rules/`, or hold the full text if you skip `cursor`. |
| `.agents/hooks/verify-state.sh` | Shared with Cursor: decides whether the code still needs checking.                |

## `quality`: TypeScript, ESLint, Prettier

- `tsconfig.base.json` with `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `verbatimModuleSyntax` and more; separate configs for the API (`nodenext`) and the web app (`bundler`).
- `eslint.config.mjs`: ESLint 10 flat config with typescript-eslint `strictTypeChecked`, React Hooks, SonarJS duplicate and complexity checks, banned imports, and the AWS SDK allowed only in the data layer. In the web app, `fetch` is allowed only in `src/api/` and effects and timers only in named hooks in `src/hooks/`, and `eslint/react-rules.mjs` catches four React mistakes: one-at-a-time requests in a loop, `{count && ...}` printing `0`, in-place `sort()` and imports the bundler can't follow; the data layer can't `Scan` or hand-marshal; tests can't use test ids or fixed waits. Every message says what is wrong and how to fix it. [Why](/guide/checks-over-prose).
- Prettier.

Scripts: `typecheck`, `lint`, `lint:fix`, `format`, `format:check`.

## `tests`: Vitest

`vitest.config.ts` with projects: `unit` (Node) and `web` (jsdom with Testing Library). Coverage thresholds start at 0 and [only go up](/reference/customising#coverage-ratchet).

Scripts: `test`, `test:watch`, `test:cov`.

## `dynamodb`: integration tests against DynamoDB Local

- `test/dynamodb/global-setup.ts` starts DynamoDB Local once per run with Testcontainers, or uses `DYNAMODB_ENDPOINT` if you set it (CI, or `docker compose up`).
- `test/dynamodb/helpers.ts`: `createTestTable()` gives each test file its own table, built from your real table definition, with `seed()` and `drop()`.
- `docker-compose.yml` for local development.

Script: `test:int`. Needs `tests`.

## `e2e`: Playwright

`playwright.config.ts` starts your API (`dev:api`, port 3000, `/health`) and web app (`dev:web`, port 5173), keeps a trace on retry and a screenshot on failure. `e2e/smoke.spec.ts` checks the home page loads with no console errors.

Script: `test:e2e`.

## `guards`: architecture, dead code, copy-paste, blast radius

- `.dependency-cruiser.cjs`: no cycles, web never imports API code, shared packages never import apps, AWS SDK only in the data layer, app code never imports tests. `lint:deps` prints each rule's comment, which says how to fix it.
- `knip.json`: unused files, exports and dependencies (workspace-aware).
- `.jscpd.json`: fails above 3% duplicated code.
- `scripts/blast-radius.sh`: a Markdown report for the current branch. [See an example](/guide/proof#blast-radius).
- `scripts/guard.mjs`: fails when a branch makes a check weaker instead of passing it: a skipped or focused test, a deleted test whose code is still there, a lowered coverage threshold, a lint rule or strict TypeScript flag switched off or deleted, source files ignored by a check, a check dropped from `verify` or CI, a lint suppression with no reason, a banned import or architecture rule removed, a comment that marks a workaround (`HACK`, `FIXME`, "workaround"), or a change to the guard or stop hooks themselves. A `TODO` with no issue gets a warning. It runs in `verify:fast`, so the stop hooks run it, and in CI. [Exceptions need a human](/guide/workflow#guard-exceptions). [Why it exists](/guide/harness-lessons).

Scripts: `lint:deps`, `knip`, `dup`, `blast-radius`, `guard`.

## `evals`: measure a setup change before keeping it

- `evals/tasks.json`: past tasks (a base commit, the original request, a check that proves it done, the files it may touch), split into `dev` and `holdout`. Empty until you add some.
- `evals/checks/<task>/`: the hidden checks, copied in only while a run is scored.
- `scripts/agent-eval.mjs`: `prepare` a run in a new repository without this one's history, with the setup under test, `score` it (hidden check, `verify`, guard, files out of scope, minutes, tokens), and `compare` two setups over three trials each.
- `evals/README.md`: how to pick tasks and read the results.

Script: `agent-eval`. The `eval-setup` skill walks through it. [Why it exists](/guide/harness-lessons).

## `ci`: GitHub Actions and the PR template

- `.github/workflows/ci.yml`: checks; unit and integration tests with coverage; e2e with the report uploaded; the blast-radius report in the job summary on pull requests.
- `.github/workflows/guard.yml` (with `guards`): runs the base branch's copy of the guard on each pull request, and fails exceptions until someone adds the `guard-approved` label.
- `.github/pull_request_template.md`: before and after, proof, blast radius, reuse check.

## `factory` (optional): approved issues to draft pull requests

- `scripts/factory.mjs`: checks a task is ready, builds it in rounds, gates it, has it reviewed and opens a draft pull request. It never merges.
- `factory/config.json`, `factory/build.md`, `factory/review.md`: the limits, protected paths, agent commands and prompts.
- `factory/sandbox.sh`, `factory/proxy.mjs`: on GitHub, keep the agent and new code to their own user and to the model's API.
- `.agents/skills/factory-spec/`: turns an idea into small tasks the factory can build.
- `.github/ISSUE_TEMPLATE/factory-task.yml` and `.github/workflows/factory.yml`: the task form, and the workflow. It does nothing until you set `FACTORY_ENABLED`.

Script: `factory`. Needs `agents` and `guards`. [Set-up, limits and security](/guide/software-factory).

## The two scripts that tie it together

- `verify:fast`: typecheck, lint, unit and React tests, and the guard.
- `verify`: `verify:fast`, then format, architecture rules, integration tests, dead code, duplication and e2e.

Both only include the parts you installed.
