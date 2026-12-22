# Before and after: the same prompt with and without agent-ready

What does agent-ready actually change? We gave a coding agent the same prompts on the same codebase, once without the kit and once with it, and compared what came back.

**Short answer:** the code came out much the same. All six runs built a working feature or a correct fix, with the same design choices. What the kit changed was everything around the code:

- **Tests:** with the kit, the feature runs added about 3 times as many tests, at every level: unit, React component, DynamoDB integration and a Playwright browser test. Without it, they added unit tests only and said the UI was untested.
- **Proof in the PR:** with the kit, every PR showed the full `verify` output, each test with what it proves, a blast-radius report and a rollback plan. Without it, the PRs were clear but rested on "tests pass".
- **One real correctness gain:** both kit runs made the project list follow DynamoDB's page key, because the kit's DynamoDB rule says to. Both plain runs left it on one page and only flagged the risk. On real DynamoDB, with many archived projects, the plain versions could return a short or empty list.
- **Cost:** kit runs took 2 to 4 times longer and touched more files, including some config the prompt didn't ask about.
- **For a small bug fix, the kit made no difference to the code.** Both fixes were correct; the kit only added the proof sections.

## See the changes on GitHub

Each prompt has a pair of draft pull requests in this repository. Both PRs in a pair start from the same commit on [`pair/base`](https://github.com/maskeynihal/agent-ready/tree/pair/base), the plain sample app, so the two diffs compare like for like. They are for comparison only and will never be merged.

| Prompt | Without agent-ready | With agent-ready | With the improved kit |
| --- | --- | --- | --- |
| Archive projects | [#8](https://github.com/maskeynihal/agent-ready/pull/8) | [#9](https://github.com/maskeynihal/agent-ready/pull/9) | [#13](https://github.com/maskeynihal/agent-ready/pull/13) |
| Fix the overdue-today bug | [#10](https://github.com/maskeynihal/agent-ready/pull/10) | [#11](https://github.com/maskeynihal/agent-ready/pull/11) | |

- **What the "with" PRs show:** the agent's own commits, replayed on the plain base. Installing the kit itself is [#1](https://github.com/maskeynihal/agent-ready/pull/1).
- **What each PR description holds:** the prompt, how the run scored, and what was better, worse or no different than its twin. The PR description the agent wrote itself is the first comment.
- **Earlier PRs:** #2 to #7 were the first layout and are closed without merging. Their branches (`compare/*`) are kept, including the second archive run on each side.

## Pair by pair

### Pair 1: archive projects ([#8](https://github.com/maskeynihal/agent-ready/pull/8) without the kit, [#9](https://github.com/maskeynihal/agent-ready/pull/9) with it)

**Better with the kit**
- **Tests at every level:** 17 unit and component tests against 11 unit tests, plus 5 DynamoDB integration tests and a Playwright journey. The run without the kit had no UI test.
- **Correctness:** it follows DynamoDB's page key on the filtered list. The run without the kit could return a short list on real DynamoDB.
- **Proof in the PR:** `verify` output, each test with what it proves, a blast-radius report and a rollback plan.
- **Clean against the kit's lint:** no copied non-null assertions.

**Went wrong with the kit**
- **Slower:** 3 times slower, with 2.7 times the tool calls.
- **Changes nobody asked for:** a coverage-threshold bump, a comment in `table.ts`, and stricter validation that turns a bad stored item into a 500.
- **Fails in CI, passes locally:** its integration test failed in CI because the kit's CI ran DynamoDB Local without `-sharedDb`.
- **Bent a rule:** the testing rule asked for MSW, which isn't installed.

**No different:** the design, the helpers reused, and 8 of 8 on the hidden API check.

### Pair 2: fix the overdue-today bug ([#10](https://github.com/maskeynihal/agent-ready/pull/10) without the kit, [#11](https://github.com/maskeynihal/agent-ready/pull/11) with it)

- **Better with the kit:** the proof, with failing output in 3 time zones before the fix, the `verify` summary and a rollback plan.
- **Went wrong with the kit:** about 60% slower, half as many tests (3 against 6), and a noisy blast-radius report (14 dependants through the shared index file, when 1 component calls the function).
- **No different:** the fix itself. Both are correct on all 8 cases in 5 time zones, and both wrote the failing test first.

## Self-improving prompts

For each thing the kit should have done better, [#12](https://github.com/maskeynihal/agent-ready/pull/12) added a prompt that makes agents report it and feeds the report back into the setup. It is merged, so the kit you install today has it.

| What went wrong | What #12 adds |
| --- | --- |
| Changes nobody asked for | "Stay in scope" in `AGENTS.md`, a scope check before each commit, and "Changes outside the request" in the PR |
| Heavy process on small tasks | "Size the process to the task": a bug or a 1–2 file change needs no plan file and one `verify` at the end |
| Copying old patterns that break a rule | "Follow the rules, not the code next to you" |
| Passes locally, fails in CI | A retro question about anything that depends on your machine, and CI now starts DynamoDB Local with `-sharedDb` |
| Rules that don't fit the repo (MSW, tsconfig flags) | The `retro` skill: after every task the agent logs what was missing, wrong or bent in `docs/agent-retros.md` and proposes a diff |
| The same mistakes repeating | The `improve-setup` skill: every couple of weeks it turns retros and review comments into one reviewed PR of fixes |

**Did they work?** One rerun of the archive prompt with #12's kit is [#13](https://github.com/maskeynihal/agent-ready/pull/13).
- **Better:**
  - It made no changes outside the request.
  - It reverted the coverage-threshold bump.
  - It avoided the old non-null pattern.
  - Its retro named 6 places where the rules don't match this repo, with a proposed diff. The two most useful fixes went straight into #12.
- **Worse:** it didn't paginate the filtered list, reading "stay in scope" as a reason to leave the gap. #12 now says that scope never excuses breaking a rule in code you change.
- **No different:** speed, at 7.1 minutes against 6.5.

One rerun is a small sample. The retro log is meant to show over many tasks whether the prompts keep helping.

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

## Installer issues found by this test

This is what the test found at the time. Since fixed: 1, 2, 4, 9 and 13, and `feature-workflow` (11) no longer waits when you say not to.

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
