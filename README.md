# agent-ready

Set up a TypeScript repo so AI coding agents (Cursor, Claude Code, Codex, Copilot and others)
reuse your existing code, test their work, keep to your architecture and show proof and
blast radius in every pull request.

One command adds the agent brief, rules, skills and hooks, plus the checks that make them
stick: strict TypeScript, type-aware ESLint, Vitest with a coverage ratchet, DynamoDB Local
integration tests, Playwright, dependency rules, dead-code and copy-paste checks, and CI.

```bash
npx github:maskeynihal/agent-ready init
```

Run it at the root of your repo. It shows what it will change and asks before writing.

Full guide: the docs site in [`website/`](website), published at https://maskeynihal.github.io/agent-ready/ once GitHub Pages is switched on.

- [What you get](#what-you-get)
- [Install](#install)
- [After installing](#after-installing)
- [Example monorepo](#example-monorepo)
- [Why it's built this way](#why-its-built-this-way)

## What you get

The kit is split into parts. You get all of them, apart from the optional one, unless you choose otherwise.

| Part       | Adds                                                                                                                                                          |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `agents`   | `AGENTS.md` (the short brief every agent reads), `docs/inventory.md` (approved libraries and existing helpers), Agent Skills: `feature-workflow`, `fix-bug`, `react-best-practices`, `pr-proof`, `retro`, `improve-setup`, `eval-setup` |
| `cursor`   | `.cursor/rules/*.mdc` (one always-on core rule, the rest attach by file glob), hooks that format each edit and run the fast checks when the agent stops, `BUGBOT.md` review rules |
| `claude`   | `CLAUDE.md` (imports `AGENTS.md`), Claude Code hooks in `.claude/settings.json` that do the same as the Cursor ones, and entries in `.claude/skills/` and `.claude/rules/` that load the shared skills and rules                                           |
| `quality`  | Strict `tsconfig` split for Node and the browser, ESLint 10 with typescript-eslint `strictTypeChecked`, React Hooks and SonarJS duplicate checks, Prettier       |
| `tests`    | Vitest projects for unit tests (node) and React tests (jsdom, Testing Library), coverage that can only go up                                                  |
| `dynamodb` | DynamoDB Local for integration tests (Testcontainers, or docker compose / a CI service), a fresh table per test file built from your real table definition    |
| `e2e`      | Playwright config that starts your API and web app, traces and screenshots as proof                                                                            |
| `guards`   | dependency-cruiser architecture rules, knip (unused files, exports, dependencies), jscpd (copy-paste), a guard that fails when a branch weakens a check, and a blast-radius report for each branch |
| `evals`    | Past tasks with hidden checks and `scripts/agent-eval.mjs`, to measure a change to the agent setup on real work before keeping it                              |
| `factory`  | **Optional** (`--with factory`): a software factory. Agents build approved issues into draft pull requests, behind a gate, and a person merges                   |
| `ci`       | GitHub Actions: checks, tests with coverage, e2e with the report uploaded, blast radius in the job summary, a guard job where exceptions need a human's label; a PR template that asks for proof               |

All of it ends in two scripts:

- `verify:fast`: typecheck, lint, unit tests, guard. The agent's inner loop, and what the stop hooks run.
- `verify`: everything. An agent's work is "done" when this passes and it pasted the summary.

## Install

```bash
# whole kit, asks before writing
npx github:maskeynihal/agent-ready init

# see the plan without writing anything
npx github:maskeynihal/agent-ready init --dry-run

# only the agent files, for a repo that already has its tooling
# (verify:fast and verify are built from the checks you have)
npx github:maskeynihal/agent-ready init --only agents,cursor,claude

# no DynamoDB or Playwright
npx github:maskeynihal/agent-ready init --skip dynamodb,e2e

# add the software factory: approved issues become draft pull requests
npx github:maskeynihal/agent-ready init --with factory

# list the parts
npx github:maskeynihal/agent-ready list

# check the agent setup is wired up (scripts, hooks, skills, verify)
npx github:maskeynihal/agent-ready doctor

# later: bring the kit up to date, keeping your edits
npx github:maskeynihal/agent-ready update

# use one fixed version of the kit
npx github:maskeynihal/agent-ready#v0.2.0 init
```

| Option           | What it does                                                         |
| ---------------- | -------------------------------------------------------------------- |
| `--web <dir>`    | Front-end folder. Found automatically (`apps/web`, `frontend`, `client`, ...) |
| `--api <dir>`    | API folder. Found automatically (`apps/api`, `server`, `backend`, ...) |
| `--pm <name>`    | `npm`, `pnpm`, `yarn` or `bun`. Read from your lockfile by default   |
| `--only <parts>` | Install only these parts                                             |
| `--with <parts>` | Add optional parts, e.g. `--with factory`                            |
| `--skip <parts>` | Leave these parts out                                                |
| `--force`        | Overwrite files and scripts that already exist                       |
| `--dry-run`      | Print the plan and stop                                              |
| `--no-install`   | Don't run the package manager's install afterwards                  |
| `-y`, `--yes`    | Don't ask before writing                                             |

What it does to your repo:

- **Files:** copies the parts you chose, with your folder names and package manager filled in. A file that already exists is left alone and listed, unless you pass `--force`.
- **`package.json`:** adds the scripts and dev dependencies it needs. Scripts you already have keep your version (the plan shows both). If your API and web app are workspaces with a `dev` script, `dev:api` and `dev:web` point at them.
- **`.gitignore`:** adds `coverage/`, `playwright-report/`, `test-results/` and `reports/` if missing.
- **`.agent-ready.json`:** records the files, scripts and dev dependencies it added, so `update` can tell your edits from ours. Commit it.
- Then it runs your package manager's install and formats the new files with Prettier.

It works on a single package or a workspace (npm, pnpm, yarn or bun workspaces). It needs
Node 20 or later and has no dependencies of its own.

## After installing

1. **Brief the agents.** Fill in the project paragraph in `AGENTS.md` and the two tables in `docs/inventory.md`. The inventory is the single best guard against reinvented helpers, so list what you really use.
2. **Point the DynamoDB helper at your table.** `test/dynamodb/helpers.ts` builds test tables from `<api>/src/db/table.ts`. Change the import if yours lives elsewhere.
3. **Start scripts for e2e.** Playwright starts your app with `dev:api` (port 3000, with a `/health` route) and `dev:web` (port 5173). Adjust `playwright.config.ts` if yours differ.
4. **Run `verify:fast`, then `verify`.** On an existing codebase, expect a lot of findings. Commit the setup in small steps rather than one big change:
   1. Agent brief and rules.
   2. Format once (`format`) in a commit of its own.
   3. Lint. If there are hundreds of errors, set the noisiest rules to `"warn"`, list them in a ticket, and turn them back to `"error"` one at a time.
   4. Strict TypeScript: turn on `strict`, then `noUncheckedIndexedAccess`, then `exactOptionalPropertyTypes`, one at a time.
   5. Tests, then e2e, then the guards (fix or allow-list what knip and jscpd find).
   6. CI. Make `checks`, `test` and the guard required in branch protection first; add `e2e` once it's stable. Create the `guard-approved` label, and have `CODEOWNERS` cover `.github/` and `scripts/guard.mjs`.
5. **Use the skills.** Ask the agent for a feature with `feature-workflow`, a bug with `fix-bug`, and finish every change with `pr-proof`, which fills the PR template with command output, tests and the blast-radius report, then `retro`, which records what went wrong in `docs/agent-retros.md` and proposes a fix. Every couple of weeks, run `improve-setup` to turn the retros into one reviewed change to the agent files.
6. **Teach it once.** When an agent makes the same mistake twice, add a line to the right rule, or better, a lint rule or a test.

**Updating:** `update` replaces kit files you haven't changed. Where you and the kit both changed a file, yours stays and ours goes to `.agent-ready-updates/` for you to compare. See the [CLI reference](https://maskeynihal.github.io/agent-ready/reference/cli#update) and the [changelog](CHANGELOG.md).

Things you may want to adjust:

- **TypeScript 7:** the kit pins TypeScript 6.0 because typescript-eslint doesn't run on 7 yet. Move once it does, for much faster typechecks.
- **Coverage ratchet:** `vitest.config.ts` raises its own thresholds when coverage goes up (`autoUpdate`). Commit the change with the PR.
- **Hooks on a big repo:** the stop hooks run `verify:fast`. If that's slow, trim it to lint plus tests for changed files.
- **CI actions:** pinned to major versions. Pin to commit SHAs if your organisation requires it.

## Software factory (optional)

`init --with factory` adds a line that takes a written task to a draft pull request:

1. A person writes a small task (the `factory-spec` skill helps) and adds the `factory:ready` label.
2. An agent builds it. Plain code checks the paths, size, tests, guard and `verify:fast`, and a second, read-only agent reviews it. Problems go back at most twice.
3. A separate job opens a draft pull request, and a person reviews and merges it.

It's off until you add a key and set `FACTORY_ENABLED`. To try it on your machine first: `node scripts/factory.mjs run <task.md>`. Read the [guide](https://maskeynihal.github.io/agent-ready/guide/software-factory) for set-up, limits and security, and [#24](https://github.com/maskeynihal/agent-ready/issues/24) for the research behind it.

## Example monorepo

[`examples/monorepo`](examples/monorepo) is a small bookmarks app set up with the kit: an
npm workspace with `apps/web` (React, Vite), `apps/api` (Hono on Node) and `packages/shared`
(zod contracts used by both). The two apps deploy separately:

- **Web to Vercel:** `apps/web/vercel.json`, with a build skip when only the API changed.
- **API to AWS Lambda + API Gateway + DynamoDB:** `apps/api/template.yaml` (AWS SAM) and a GitHub Actions workflow that deploys only when the API or shared code changes, using OpenID Connect instead of stored keys.

It's configuration only: nothing deploys until you switch it on. The example's
[README](examples/monorepo/README.md) has the steps.

The example is also how the kit is tested. CI strips everything the installer added,
runs `agent-ready init` on the plain monorepo that's left, and runs the full `verify`,
including DynamoDB integration tests and Playwright.

## Before and after

The same prompts, run on the same sample app with and without agent-ready: [results](https://maskeynihal.github.io/agent-ready/example/before-after) and pairs of draft PRs on the same base: archive projects [#8](https://github.com/maskeynihal/agent-ready/pull/8) / [#9](https://github.com/maskeynihal/agent-ready/pull/9), overdue bug [#10](https://github.com/maskeynihal/agent-ready/pull/10) / [#11](https://github.com/maskeynihal/agent-ready/pull/11) (for comparison only, never merged).

## Why it's built this way

- **One brief, many agents.** `AGENTS.md` is read by most agents; `CLAUDE.md` imports it; Cursor rules stay short and point back to it. Skills use the Agent Skills format (`SKILL.md` in `.agents/skills/`), which Cursor and Codex load; short entries in `.claude/skills/` let Claude Code load the same ones.
- **Checks over instructions.** A rule an agent can skim past is weaker than a lint error. The kit puts the important rules (no `any`, AWS SDK only in the data layer, no duplicated functions, web never imports API code) into ESLint and dependency-cruiser, so the stop hook sends the agent back until they pass, whether or not it has committed the work.
- **Reuse first.** The inventory, banned imports and copy-paste detection all push towards the code you already have.
- **Measure the setup like code.** Agents aren't deterministic and a rule that sounds right can make them worse. `guard` closes the shortcuts and leaves exceptions to a human, `doctor` checks the wiring, and `agent-eval` keeps a setup change only if it wins on past tasks by more than the noise. See [lessons from harness optimisation](https://maskeynihal.github.io/agent-ready/guide/harness-lessons).
- **Proof, not claims.** The PR template and `pr-proof` skill ask for command output, the tests that prove each change, screenshots or traces, and the blast radius: which modules depend on what changed, which tests cover it, and which sensitive areas it touched.

## Developing agent-ready

```bash
npm test                    # installer unit tests (node:test)
bash scripts/smoke-install.sh verify:fast   # install into a stripped copy of the example and run checks
```

`template/` holds the files that get copied. Tokens like `__API_DIR__` and `__RUN__` are filled
in at install time, and lines between `# @if <part>` and `# @endif` are kept only when that
part (or package manager) is chosen.

## Docs site

`website/` is a [VitePress](https://vitepress.dev) site: `cd website && npm install && npm run dev`. `.github/workflows/docs.yml` builds it on every change and publishes it to GitHub Pages from `main` once the repository variable `DEPLOY_DOCS` is `true` and Pages is set to deploy from GitHub Actions.

## Licence

[MIT](LICENSE)
