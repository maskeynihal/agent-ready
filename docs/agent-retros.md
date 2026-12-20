# Agent retros

Each agent appends one short entry here at the end of a task (the `retro` skill). Every so often, the `improve-setup` skill turns repeated problems into changes to `AGENTS.md`, the rules, the skills and the inventory, and notes what was applied.

Humans can add entries too: a review comment you keep writing is a good candidate.

<!-- Entries go below, newest at the bottom. -->

## 2026-12-20 feat/project-archiving

- Missed: feature-workflow step 2 (wait for plan approval): the developer was away and said not to wait, so the plan's decisions went to the top of the PR. pr-proof step 1 asks for coverage totals, but `npm run test:cov` rewrites the thresholds in `vitest.config.ts` (ratchet) while AGENTS.md says no threshold bumps; I recorded the numbers and reverted the file.
- Missing or wrong: (1) `dynamodb.mdc` says access patterns are listed at the top of `table.ts`; there is no list. (2) `typescript.mdc` says `verbatimModuleSyntax` and `noUncheckedIndexedAccess` are on; neither tsconfig sets them. (3) `testing.mdc` says mock HTTP with MSW; MSW isn't installed, so the component test replaces the API client module with an in-memory fake. (4) `apps/web/tsconfig.json` doesn't include the jest-dom types, so the first web component test failed typecheck although it passed at runtime; I imported `@testing-library/jest-dom/vitest` in the test file. (5) Nothing says how to point a repository at a `createTestTable()` table: `db/client.ts` reads env at import, so the int test sets env and imports the repo dynamically. (6) `api.mdc` says log with the shared logger; there is none (not needed here).
- CI risk: CI runs `test:cov` (unit, web, integration via testcontainers) but not `test:e2e`, `knip`, `dup` or `lint:deps`, so the new e2e test only runs locally. Locally, e2e needs DynamoDB Local on localhost:8000 and ports 3104/5204, and shares table `taskboard-e2e-c1` between runs (the test uses a unique project name).
- Scope: none outside the request. The jest-dom type import in `ProjectList.test.tsx` is a workaround for (4), not a config change.
- Effort: feature-workflow was the right size (three packages, five layers). The plan file and the PR's "Decisions" section repeat each other; one could link the other.
- Copied patterns: `listProjects` doesn't paginate (`dynamodb.mdc` says paginate with `LastEvaluatedKey`); I added a FilterExpression without adding pagination, so past 1 MB of projects some active ones would be missed (true before this change too). Not copied: the `!` on `res.Attributes` in `updateProject`/`updateTask` (the new repo function throws instead), and `create()` in `ProjectList` having no error handling (archive shows an error).
- Tool friction: `blast-radius` lists only `dates.test.ts` under "Tests that exercise them" and misses the new tests (they appear as changed modules). Every e2e run prints a `ResourceInUseException` stack trace from `create-table || true`, which reads like a failure. `test:cov` edits `vitest.config.ts` as a side effect.
- Proposal: make the rules match the repo, starting with tests: in `apps/web/tsconfig.json` add `"@testing-library/jest-dom/vitest"` to `types`, and in `.cursor/rules/testing.mdc` replace "Mock HTTP with MSW, not by stubbing `fetch`" with "MSW isn't installed: replace `apps/web/src/api/client` with an in-memory fake (see `ProjectList.test.tsx`), never stub `fetch`", and add a `useRepoTable()` helper to `test/dynamodb/helpers.ts` for repository int tests.
