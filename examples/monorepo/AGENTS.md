# AGENTS.md

The one brief every coding agent reads: Cursor, Codex, Copilot, Claude Code (through `CLAUDE.md`) and others.
Keep this file short. Detail lives in `.agents/skills/`, `.cursor/rules/` and `docs/`.

## Project

A small bookmarks app: people save links under a tag and see each tag's links, newest first.
It is an npm workspace whose web app and API deploy separately.

- `apps/web`: React front end (Vite). Deployed to Vercel (`apps/web/vercel.json`).
- `apps/api`: Node API on Hono. Runs locally from `src/main.ts` and on AWS Lambda from `src/lambda.ts` (`apps/api/template.yaml`).
- `packages/shared`: the zod schemas and types both sides use. Change the contract here, once.
- Data: DynamoDB, single-table design. Table definition: `apps/api/src/db/table.ts` (mirrored in `apps/api/template.yaml`).

## Commands (run these, don't guess)

- Install: `npm ci`
- Everything an agent must pass before saying "done": `npm run verify`
- Quick loop while working: `npm run verify:fast` (typecheck, lint, unit tests)
- One test file: `npx vitest run path/to/file.test.ts`
- Integration tests (need Docker, or `DYNAMODB_ENDPOINT`): `npm run test:int`
- End-to-end: `npm run test:e2e` (first time: `npx playwright install chromium`)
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
- Ask before: adding a dependency, changing the table schema or a GSI, editing CI, deploy config (`template.yaml`, `vercel.json`, `.github/workflows/deploy-*.yml`) or these agent files.
