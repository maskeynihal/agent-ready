# CLI

```bash
npx github:maskeynihal/agent-ready <command> [folder] [options]
```

## Commands

| Command  | What it does                                            |
| -------- | ------------------------------------------------------- |
| `init`   | Plan and install the kit into `folder` (default: `.`).  |
| `doctor` | Check that the agent setup in `folder` is wired up. Exits 1 if not. |
| `list`   | List the parts you can choose.                          |
| `help`   | Show the help.                                          |

## Options for `init`

| Option           | What it does                                                                                       |
| ---------------- | -------------------------------------------------------------------------------------------------- |
| `--web <dir>`    | Front-end folder. Default: the first that exists of `apps/web`, `apps/frontend`, `apps/client`, `packages/web`, `frontend`, `client`, `web`; else `apps/web`. |
| `--api <dir>`    | API folder. Default: the first that exists of `apps/api`, `apps/backend`, `apps/server`, `packages/api`, `backend`, `server`, `api`; else `apps/api`. |
| `--pm <name>`    | `npm`, `pnpm`, `yarn` or `bun`. Default: the `packageManager` field, then the lockfile, then npm.  |
| `--only <parts>` | Install only these parts, comma-separated.                                                         |
| `--with <parts>` | Add optional parts to the usual ones, e.g. `--with factory`.                                         |
| `--skip <parts>` | Leave these parts out, comma-separated.                                                            |
| `--force`        | Overwrite files and scripts that already exist.                                                    |
| `--dry-run`      | Print the plan and write nothing.                                                                  |
| `--no-install`   | Don't run the package manager's install afterwards (so new files aren't formatted either).         |
| `-y`, `--yes`    | Don't ask before writing. It also doesn't ask when not run in a terminal, as in CI.                |
| `-h`, `--help`   | Show the help.                                                                                     |

## Parts

`agents`, `cursor`, `claude`, `quality`, `tests`, `dynamodb`, `e2e`, `guards`, `evals`, `ci`. See [what you get](/guide/what-you-get). `dynamodb` needs `tests`.

Optional, only with `--with` or `--only`: `factory`, which needs `agents` and `guards`. A part you installed earlier counts.

## `doctor`

```bash
npx github:maskeynihal/agent-ready doctor [folder]
```

Checks the wiring, the way a test catches a broken import. An agent setup that is wired wrong still runs; agents just do worse, and nobody notices. It fails if:

- a file the agents read (`AGENTS.md`, `CLAUDE.md`, skills, rules, hooks, workflows) names a script that `package.json` doesn't have;
- there is no `verify`, or `verify` skips a check script the repo has (`typecheck`, `lint`, `test`, `guard`, `format:check`, `lint:deps`, `test:int`, `knip`, `dup`, `test:e2e`);
- a hook in `.claude/settings.json` or `.cursor/hooks.json` points at a missing or non-executable script, or `.agents/hooks/verify-state.sh`, which the stop hooks use, is missing or not executable;
- `CLAUDE.md` doesn't import `@AGENTS.md`;
- a skill has no `SKILL.md`, or its `name` doesn't match its folder, or it has no description;
- an installed file still has a template token or `@if` marker;
- `factory/config.json` isn't valid, names a check or agent that doesn't exist, or would let a run change its own rules;
- `evals/tasks.json` isn't valid, or a task lacks `id`, `base`, `prompt` or `check`.

It warns about the placeholder project paragraph, an `AGENTS.md` over 150 lines, and an eval task list that's still empty. Run it after editing agent files; `improve-setup` does.

## What it never does

- Overwrite a file or script you already have, unless you pass `--force`.
- Remove anything.
- Change your existing dependencies' versions, except an older Vitest that the kit's test tooling can't work with. The plan lists that upgrade before anything is written.

## `.agent-ready.json`

After installing, this file records the version, the parts, your folders and package manager, and every file, script and dev dependency agent-ready added. Running `init` again adds to it. Commit it; it tells your team (and a future upgrade) what came from the kit.

## Running it again

`init` is safe to repeat. Files and scripts that exist are kept and listed, so a second run on an unchanged repo changes nothing. Use it to add a part later:

```bash
npx github:maskeynihal/agent-ready init --only e2e
```

## Package managers

The kit's commands follow your package manager:

|                  | npm                 | pnpm                             | yarn                       | bun                            |
| ---------------- | ------------------- | -------------------------------- | -------------------------- | ------------------------------ |
| Run a script     | `npm run x`         | `pnpm run x`                     | `yarn run x`               | `bun run x`                    |
| Run a tool       | `npx x`             | `pnpm exec x`                    | `yarn x`                   | `bunx x`                       |
| Install in CI    | `npm ci`            | `pnpm install --frozen-lockfile` | `yarn install --immutable` | `bun install --frozen-lockfile` |

With pnpm, the CI workflow also sets up pnpm before Node.
