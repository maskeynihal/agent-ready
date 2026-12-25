# AGENTS.md

The one brief every coding agent reads: Cursor, Codex, Copilot, Claude Code (through `CLAUDE.md`) and others.
Keep this file short. Detail lives in `.agents/skills/`, `.cursor/rules/` and `docs/`.

## Project

<One paragraph: what the app does and who uses it.>
- `__WEB_DIR__`: React front end (Vite).
- `__API_DIR__`: Node back end (TypeScript, ESM).
# @if uses-dynamodb
- Data: DynamoDB, single-table design. Table definition: `__API_DIR__/src/db/table.ts`.
# @endif

## Commands (run these, don't guess)

- Install: `__INSTALL_CI__`
- Everything an agent must pass before saying "done": `__RUN__ verify`
- Quick loop while working: `__RUN__ verify:fast` (the quick checks; the stop hooks run it too)
# @if uses-vitest
- One test file: `__EXEC__ vitest run path/to/file.test.ts`
# @endif
# @if script-test-int
- Integration tests (need Docker, or `DYNAMODB_ENDPOINT`): `__RUN__ test:int`
# @endif
# @if script-test-e2e
- End-to-end: `__RUN__ test:e2e` (first time: `__EXEC__ playwright install chromium`)
# @endif
# @if script-blast-radius
- Blast radius of your branch: `__RUN__ blast-radius`
# @endif
# @if script-guard
- Did this branch weaken a check (skipped test, lowered threshold, rule switched off)? `__RUN__ guard`
# @endif

## Before writing new code

1. Check `docs/inventory.md` for an existing library or helper. Use it.
2. Search the repo (`rg`) for a function that already does the job.
3. Only add a dependency if the inventory has nothing; say why in the PR.

## How we work

- Size the process to the task. A bug or a change to 1 or 2 files: no plan file, test first, then `__RUN__ verify` once at the end. Anything bigger: use the `feature-workflow` skill.
- Stay in scope. Change only what the request needs. No drive-by refactors, threshold bumps or behaviour changes to existing code; note them as follow-ups instead. If you must change something outside the request, list it in the PR under "Changes outside the request". Scope never excuses breaking a rule in code you change: if your change makes an existing gap matter (for example adding a filter to a query that doesn't paginate), fix the gap.
- Follow the rules, not the code next to you. If existing code breaks a rule (for example a non-null assertion), don't copy it; say so in your retro.
- Bugs: reproduce with a failing test first (`fix-bug` skill).
- React code in `__WEB_DIR__`: read the `react-best-practices` skill first.
- Tests sit next to code: `foo.ts` -> `foo.test.ts`. Integration tests are `*.int.test.ts`; browser flows go in `e2e/`.
- Never weaken a test, lint rule or tsconfig flag to get green. Never add `eslint-disable`, `@ts-ignore` or `as any` without a comment saying why.
# @if script-guard
- `__RUN__ guard` fails if you weaken a check. Its exceptions (`guard-ok`, the `guard-approved` label) are for humans: ask first, and never add either to get past it.
# @endif
- Don't leave notes that excuse a workaround (`HACK`, `FIXME`, "workaround"): the next agent copies them. Fix the cause, or stop and say what blocks you.
- If the same check fails twice with the same error, your fix isn't working: change approach, or stop and say what's blocking you. Don't call it done.
- Finish with the `pr-proof` skill (command output, tests added, blast radius), then the `retro` skill: record what went wrong in `docs/agent-retros.md` and propose a fix to this setup.

## Boundaries

- `__WEB_DIR__` must not import from `__API_DIR__` (shared types go in `packages/shared` or `__API_DIR__/src/contracts`).
# @if uses-dynamodb
- Only `__API_DIR__/src/db/**` talks to the AWS SDK.
# @endif
- Leave `.env*` and other secret files unread and unedited.
- Ask before: adding a dependency, changing the table schema or a GSI, editing CI or these agent files.
