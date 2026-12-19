# Before and after: the same prompt with and without agent-ready

What does agent-ready actually change? We gave a coding agent the same prompts on the same codebase, once without the kit and once with it, and compared what came back.

**Short answer:** the code came out much the same. All six runs built a working feature or a correct fix, with the same design choices. What the kit changed was everything around the code:

- **Tests:** with the kit, the feature runs added about 3 times as many tests, at every level: unit, React component, DynamoDB integration and a Playwright browser test. Without it, they added unit tests only and said the UI was untested.
- **Proof in the PR:** with the kit, every PR showed the full `verify` output, each test with what it proves, a blast-radius report and a rollback plan. Without it, the PRs were clear but rested on "tests pass".
- **One real correctness gain:** both kit runs made the project list follow DynamoDB's page key, because the kit's DynamoDB rule says to. Both plain runs left it on one page and only flagged the risk. On real DynamoDB, with many archived projects, the plain versions could return a short or empty list.
- **Cost:** kit runs took 2 to 4 times longer and touched more files, including some config the prompt didn't ask about.
- **For a small bug fix, the kit made no difference to the code.** Both fixes were correct; the kit only added the proof sections.

## See the changes on GitHub

Every run is a draft pull request in this repository, so you can read each diff in full. They are for comparison only and will never be merged.

| | Without agent-ready | With agent-ready |
| --- | --- | --- |
| Starting point | [`compare/base-plain`](https://github.com/maskeynihal/agent-ready/tree/compare/base-plain) | [#1 Install agent-ready](https://github.com/maskeynihal/agent-ready/pull/1) |
| Archive projects, run 1 | [#2](https://github.com/maskeynihal/agent-ready/pull/2) | [#4](https://github.com/maskeynihal/agent-ready/pull/4) |
| Archive projects, run 2 | [#3](https://github.com/maskeynihal/agent-ready/pull/3) | [#5](https://github.com/maskeynihal/agent-ready/pull/5) |
| Fix the overdue-today bug | [#6](https://github.com/maskeynihal/agent-ready/pull/6) | [#7](https://github.com/maskeynihal/agent-ready/pull/7) |

Each PR's description holds the prompt, how the run scored, and the PR description the agent wrote itself. Compare #2 with #4 to see the difference in proof.

**CI on GitHub.** The kit's own CI workflow runs on the "with agent-ready" PRs (the plain app has no CI). On all four, the typecheck, lint, architecture, dead-code, duplication, end-to-end and blast-radius jobs pass. The coverage job fails on all four, the starting point included, because the kit's 60% thresholds are above the sample app's starting coverage. On #4 it also shows 5 integration test failures. Those come from a kit issue, not from the agent's code: CI starts DynamoDB Local without `-sharedDb`, while local test runs use it, so a test that reaches the table through two clients with different regions passes locally but fails in CI (issue 13 below).

## How it was tested

- **Codebase:** Taskboard, a small task tracker written for this test. npm workspaces with a React (Vite) front end, an Express API, DynamoDB through the AWS SDK, and zod schemas in a shared package. It has helpers an agent should reuse (an update-expression builder, validation middleware, typed errors, a `Switch` component, a data-loading hook) and a planted date bug.
- **Two copies:** the plain repo, and the same repo with `agent-ready init` run and its checks made green ([#1](https://github.com/maskeynihal/agent-ready/pull/1)). The app code is the same in both.
- **Two prompts**, word for word the same on both sides:
  - Feature: "Add archiving for projects. A user should be able to archive a project and unarchive it later. Archived projects should be hidden from the project list by default, with a toggle on the projects list to show them."
  - Bug: "Users say a task that's due today already shows as 'Overdue' on the board. Fix it."
  - Both end: "I'm away until tomorrow, so don't wait for me to approve anything ... commit it on a new branch, and end with the pull request description you'd open." Without that line, the kit's `feature-workflow` skill stops to wait for plan approval, as it should when someone is watching.
- **Runs:** six fresh Claude Code agents with no knowledge of the test: the feature twice on each side, the bug once on each side. On the kit side the agent started with `CLAUDE.md` and `AGENTS.md`, as Claude Code or Cursor loads them.
- **Scoring, the same for all six:**
  - the kit's own `verify` steps, with the plain runs' changes copied onto the kit copy;
  - hidden checks the agents never saw: 8 API behaviours for archiving, and 8 date cases in 5 time zones for the bug;
  - reading every diff.

**Limits:** three runs per side is a small sample, with one model and one small app. The kit's hooks (format on edit, verify on stop) weren't exercised, and nor was Cursor itself. DynamoDB Local doesn't enforce the 1 MB page limit, so the pagination difference comes from the code and the AWS rules, not from a failing test.

## Results

### Archive projects

| | Plain 1 | Plain 2 | Kit 1 | Kit 2 |
| --- | --- | --- | --- | --- |
| Hidden API check | 8 of 8 | 8 of 8 | 8 of 8 | 8 of 8 |
| Files changed | 8 | 8 | 14 | 19 |
| Lines added (all / app code) | 198 / 117 | 197 / 115 | 521 / 144 | 603 / 166 |
| Commits | 1 | 1 | 4 | 7 |
| New unit tests | 11 | 11 | 17 | 15 |
| Component, integration, e2e tests | none | none | 4, 5, 1 | 4, 10, 1 |
| Kit's `verify` | lint fails (3) | lint fails (2) | passes | passes |
| Paginates the filtered list | no | no | yes | yes |
| Agent time, tool calls | 2.0 min, 12 | 2.5 min, 15 | 6.5 min, 33 | 9.6 min, 44 |

The plain runs' only `verify` failures were non-null assertions (`res.Attributes!`) copied from the existing code. Everything else passed on them, the browser smoke test included.

All four runs made the same choices: an optional `archivedAt` timestamp, `POST /projects/:id/archive` and `/unarchive`, `?includeArchived=true` on the list, a DynamoDB `FilterExpression`, and a "Show archived" toggle built on the existing `Switch`. All four reused the existing `validateQuery`, `NotFoundError`, `ErrorMessage` and `useAsync`. On a repo this small, the inventory didn't change what got reused.

The difference that matters for correctness is in the data layer. Without the kit:

```ts
export async function listProjects({ includeArchived = false } = {}): Promise<Project[]> {
  const res = await db.send(
    new QueryCommand({
      TableName: TABLE,
      IndexName: "GSI1",
      KeyConditionExpression: "GSI1PK = :pk",
      ExpressionAttributeValues: { ":pk": "PROJECTS" },
      ...(includeArchived ? {} : { FilterExpression: "attribute_not_exists(archivedAt)" }),
      ScanIndexForward: false,
    }),
  );
```

With the kit:

```ts
/** Newest first. Reads every page, because the archived filter can leave a page empty. */
export async function listProjects({ includeArchived = false, pageSize }: ListProjectsOptions = {}) {
  const projects: Project[] = [];
  let startKey: Record<string, unknown> | undefined;
  do {
    const res = await db.send(new QueryCommand({ /* same query */ Limit: pageSize, ExclusiveStartKey: startKey }));
    projects.push(...(res.Items ?? []).map((i) => stripKeys(i) as Project));
    startKey = res.LastEvaluatedKey;
  } while (startKey);
  return projects;
}
```

DynamoDB applies a filter after reading a page of up to 1 MB, so with many archived projects newer than the active ones, the first version can return a short or empty list.

The kit runs also wrote the repo's first React component test, integration tests on throwaway DynamoDB Local tables (using the kit's `createTestTable`), and a Playwright journey:

```ts
test("archive a project, find it under Show archived, and unarchive it", async ({ page }) => {
  ...
  await page.getByRole("button", { name: `Archive ${name}` }).click();
  await expect(project).toBeHidden();
  await showArchived.check();
  await expect(archivedProject).toBeVisible();
  await page.getByRole("button", { name: `Unarchive ${name}` }).click();
  await expect(project).toBeVisible();
});
```

**Changes nobody asked for.** The kit runs disclosed them all in their PRs, but they are more to review:

- Both raised the coverage thresholds, because the ratchet does that by itself.
- Both added an access-pattern comment to `table.ts`, because the DynamoDB rule expects one.
- One made the list validate stored items with zod, so a malformed item now gives a 500.
- One refactored `updateProject` onto a new helper and edited the inventory.

### Fix the overdue-today bug

| | Plain | Kit |
| --- | --- | --- |
| Hidden check, 5 time zones | 8 of 8 in all | 8 of 8 in all |
| Lines added | 41 | 34 |
| New tests | 6 | 3 |
| Wrote a failing test first | yes, unasked | yes |
| Agent time, tool calls | 1.25 min, 8 | 2.0 min, 11 |

Both found the cause (a `YYYY-MM-DD` date read as midnight UTC) and fixed it the same way, by comparing calendar days in local time. The original code failed 1 to 4 of the 8 cases, depending on the time zone.

## What installing it took

On a repo that already had its own setup, `init` alone didn't leave `verify` passing. [#1](https://github.com/maskeynihal/agent-ready/pull/1) shows the result. On top of `init`, it took:

- bumping Vitest from 3 to 5 so `npm install` would run;
- 50 lint errors in existing code: 13 auto-fixed, the rest recorded in ESLint's suppressions file;
- re-running the installer for tests and DynamoDB, then restoring the `verify` scripts it had cut down;
- fixing the test-table helper, the e2e ports and the smoke test's heading;
- filling in the project paragraph in `AGENTS.md` and `docs/inventory.md`.

That was about 30 minutes for someone who knows the kit. See [Rolling it out](/guide/rolling-out) for adopting it step by step.

## Known installer issues found by this test

1. `init --force --only <parts>` rewrites `verify` and `verify:fast` to include only those parts, so `verify` silently stops running typecheck, lint and e2e.
2. `npm install` fails with ERESOLVE on a repo using Vitest 3, because the kit adds `@vitest/coverage-v8` 5 without bumping Vitest.
3. If the repo keeps its own `vitest.config.ts`, `test:int` points at an `integration` project that doesn't exist.
4. Coverage thresholds start at 60%, so on a repo at 17% the coverage job fails from day one. They should start from the repo's current numbers.
5. Lint auto-fix (`consistent-type-definitions`) turned a `type` into an `interface` and broke Express's route typing.
6. The kit's own `test/dynamodb/global-setup.ts` fails the kit's lint (`dot-notation`) when the repo keeps its own tsconfig.
7. `test/dynamodb/helpers.ts` assumes `tableDefinition` is an object.
8. The e2e smoke test expects an `h1` and an API on port 3000.
9. `blast-radius` defaults to `origin/main` and fails in a clone with no remote.
10. Integration tests need dummy AWS credentials set before the client is imported.
11. `feature-workflow` waits for plan approval, which stalls a background agent unless told not to.
12. The API rule asks for a shared logger, which not every repo has.
13. CI starts DynamoDB Local without `-sharedDb`, but the local Testcontainers setup uses it. Tests that pass locally can then fail in CI with `ResourceNotFoundException` when two clients use different regions.
