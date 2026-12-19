# CLI

```bash
npx github:maskeynihal/agent-ready <command> [folder] [options]
```

## Commands

| Command  | What it does                                            |
| -------- | ------------------------------------------------------- |
| `init`   | Plan and install the kit into `folder` (default: `.`).  |
| `list`   | List the parts you can choose.                          |
| `help`   | Show the help.                                          |

## Options for `init`

| Option           | What it does                                                                                       |
| ---------------- | -------------------------------------------------------------------------------------------------- |
| `--web <dir>`    | Front-end folder. Default: the first that exists of `apps/web`, `apps/frontend`, `apps/client`, `packages/web`, `frontend`, `client`, `web`; else `apps/web`. |
| `--api <dir>`    | API folder. Default: the first that exists of `apps/api`, `apps/backend`, `apps/server`, `packages/api`, `backend`, `server`, `api`; else `apps/api`. |
| `--pm <name>`    | `npm`, `pnpm`, `yarn` or `bun`. Default: the `packageManager` field, then the lockfile, then npm.  |
| `--only <parts>` | Install only these parts, comma-separated.                                                         |
| `--skip <parts>` | Leave these parts out, comma-separated.                                                            |
| `--force`        | Overwrite files and scripts that already exist.                                                    |
| `--dry-run`      | Print the plan and write nothing.                                                                  |
| `--no-install`   | Don't run the package manager's install afterwards (so new files aren't formatted either).         |
| `-y`, `--yes`    | Don't ask before writing. It also doesn't ask when not run in a terminal, as in CI.                |
| `-h`, `--help`   | Show the help.                                                                                     |

## Parts

`agents`, `cursor`, `claude`, `quality`, `tests`, `dynamodb`, `e2e`, `guards`, `ci`. See [what you get](/guide/what-you-get). `dynamodb` needs `tests`.

## What it never does

- Overwrite a file or script you already have, unless you pass `--force`.
- Remove anything.
- Change your existing dependencies' versions. It only adds dev dependencies you don't have.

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
