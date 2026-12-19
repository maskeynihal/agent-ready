# AGENTS.md

The one brief every coding agent reads: Cursor, Codex, Copilot, Claude Code (through `CLAUDE.md`) and others.
Keep this file short. Detail lives in `.agents/skills/`, `.cursor/rules/` and `docs/`.

## Project

Taskboard: a small team task tracker. People create projects and move tasks across a board (todo, doing, done). Shared zod schemas and helpers live in `packages/shared`.

- `apps/web`: React front end (Vite).
- `apps/api`: Node back end (Express 5, TypeScript, ESM). Routes -> services -> `src/db` repositories.
- Data: DynamoDB, single-table design. Table definition: `apps/api/src/db/table.ts`.

## Commands (run these, don't guess)

- Install: `npm ci`
- Everything an agent must pass before saying "done": `npm run verify`
- Quick loop while working: `npm run verify:fast` (typecheck, lint, unit tests)
- One test file: `npx vitest run path/to/file.test.ts`
- Integration tests (need Docker, or `DYNAMODB_ENDPOINT`): `npm run test:int`
- End-to-end: `npm run test:e2e` (needs DynamoDB Local: `docker compose up -d dynamodb`) (first time: `npx playwright install chromium`)
- Blast radius of your branch: `npm run blast-radius`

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

- `apps/web` must not import from `apps/api` (shared types go in `packages/shared` or `apps/api/src/contracts`).
- Only `apps/api/src/db/**` talks to the AWS SDK.
- Leave `.env*` and other secret files unread and unedited.
- Ask before: adding a dependency, changing the table schema or a GSI, editing CI or these agent files.
