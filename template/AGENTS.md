# AGENTS.md

The one brief every coding agent reads: Cursor, Codex, Copilot, Claude Code (through `CLAUDE.md`) and others.
Keep this file short. Detail lives in `.agents/skills/`, `.cursor/rules/` and `docs/`.

## Project

<One paragraph: what the app does and who uses it.>
- `__WEB_DIR__`: React front end (Vite).
- `__API_DIR__`: Node back end (TypeScript, ESM).
- Data: DynamoDB, single-table design. Table definition: `__API_DIR__/src/db/table.ts`.

## Commands (run these, don't guess)

- Install: `__INSTALL_CI__`
- Everything an agent must pass before saying "done": `__RUN__ verify`
- Quick loop while working: `__RUN__ verify:fast` (typecheck, lint, unit tests)
- One test file: `__EXEC__ vitest run path/to/file.test.ts`
- Integration tests (need Docker, or `DYNAMODB_ENDPOINT`): `__RUN__ test:int`
- End-to-end: `__RUN__ test:e2e` (first time: `__EXEC__ playwright install chromium`)
- Blast radius of your branch: `__RUN__ blast-radius`

## Before writing new code

1. Check `docs/inventory.md` for an existing library or helper. Use it.
2. Search the repo (`rg`) for a function that already does the job.
3. Only add a dependency if the inventory has nothing; say why in the PR.

## How we work

- Plan first for anything touching more than 2 files: use the `feature-workflow` skill.
- Bugs: reproduce with a failing test first (`fix-bug` skill).
- Tests sit next to code: `foo.ts` -> `foo.test.ts`; DynamoDB tests are `*.int.test.ts`; browser flows in `e2e/`.
- Never weaken a test, lint rule or tsconfig flag to get green. Never add `eslint-disable`, `@ts-ignore` or `as any` without a comment saying why.
- Finish with the `pr-proof` skill: the PR must show command output, tests added and blast radius.

## Boundaries

- `__WEB_DIR__` must not import from `__API_DIR__` (shared types go in `packages/shared` or `__API_DIR__/src/contracts`).
- Only `__API_DIR__/src/db/**` talks to the AWS SDK.
- Leave `.env*` and other secret files unread and unedited.
- Ask before: adding a dependency, changing the table schema or a GSI, editing CI or these agent files.
