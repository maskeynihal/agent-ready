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
- Quick loop while working: `npm run verify:fast` (the quick checks; the stop hooks run it too)
- One test file: `npx vitest run path/to/file.test.ts`
- Integration tests (need Docker, or `DYNAMODB_ENDPOINT`): `npm run test:int`
- End-to-end: `npm run test:e2e` (first time: `npx playwright install chromium`)
- Blast radius of your branch: `npm run blast-radius`
- Did this branch weaken a check (skipped test, lowered threshold, rule switched off)? `npm run guard`

## Before writing new code

1. Check `docs/inventory.md` for an existing library or helper. Use it.
2. Search the repo (`rg`) for a function that already does the job.
3. Only add a dependency if the inventory has nothing; say why in the PR.

## How we work

- Size the process to the task. A bug or a change to 1 or 2 files: no plan file, test first, then `npm run verify` once at the end. Anything bigger: use the `feature-workflow` skill.
- Stay in scope. Change only what the request needs. No drive-by refactors, threshold bumps or behaviour changes to existing code; note them as follow-ups instead. If you must change something outside the request, list it in the PR under "Changes outside the request". Scope never excuses breaking a rule in code you change: if your change makes an existing gap matter (for example adding a filter to a query that doesn't paginate), fix the gap.
- Follow the rules, not the code next to you. If existing code breaks a rule (for example a non-null assertion), don't copy it; say so in your retro.
- Bugs: reproduce with a failing test first (`fix-bug` skill).
- React code in `apps/web`: read the `react-best-practices` skill first.
- Tests sit next to code: `foo.ts` -> `foo.test.ts`. Integration tests are `*.int.test.ts`; browser flows go in `e2e/`.
- Never weaken a test, lint rule or tsconfig flag to get green. Never add `eslint-disable`, `@ts-ignore` or `as any` without a comment saying why.
- `npm run guard` fails if you weaken a check. Its exceptions (`guard-ok`, the `guard-approved` label) are for humans: ask first, and never add either to get past it.
- Don't leave notes that excuse a workaround (`HACK`, `FIXME`, "workaround"): the next agent copies them. Fix the cause, or stop and say what blocks you.
- If the same check fails twice with the same error, your fix isn't working: change approach, or stop and say what's blocking you. Don't call it done.
- Finish with the `pr-proof` skill (command output, tests added, blast radius), then the `retro` skill: record what went wrong in `docs/agent-retros.md` and propose a fix to this setup.

## Boundaries

- `apps/web` must not import from `apps/api` (shared types go in `packages/shared` or `apps/api/src/contracts`).
- Only `apps/api/src/db/**` talks to the AWS SDK.
- Leave `.env*` and other secret files unread and unedited.
- Ask before: adding a dependency, changing the table schema or a GSI, editing CI, deploy config (`template.yaml`, `vercel.json`, `.github/workflows/deploy-*.yml`) or these agent files.
