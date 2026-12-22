# Working with agents

## The loop

While working, an agent (or a person) runs:

```bash
npm run verify:fast
```

Before saying it's done:

```bash
npm run verify
```

Both are in `AGENTS.md`, so every agent knows them. The core Cursor rule says "done" means `verify` passed and the agent pasted its summary.

## The skills

Ask for work through a skill and the agent follows the same steps every time.

### `feature-workflow`

For anything touching more than two files. A bug or a one- or two-file change skips it: test first, change, then one `verify` at the end.

1. **Understand.** Restate the goal, list what's out of scope, find the code involved and existing helpers. Ask only what the code can't answer.
2. **Plan.** Write `docs/plans/<date>-<slug>.md` with acceptance criteria, files to change, helpers to reuse, any data or index change, the tests that prove each criterion, and the blast radius. Then **stop and wait for approval**, unless you said not to wait; then the plan's decisions go at the top of the PR.
3. **Build in slices, test first.** For each slice: write the failing test, see it fail for the right reason, make it pass, run `verify:fast`, check that every changed file serves the slice, commit.
4. **Verify** the whole change with `verify`.
5. **Prove it** with `pr-proof`, then run `retro`.

In Cursor: `/feature-workflow add tags to bookmarks`. In other agents, ask it to use the `feature-workflow` skill.

### `fix-bug`

1. Reproduce with the smallest failing test.
2. Explain the cause in a sentence or two before changing code.
3. Fix the cause, not the symptom, without touching the new test.
4. Run the test, then `verify:fast`, then `verify`.
5. Search for the same pattern elsewhere and list other places at risk.
6. Prove it, including the failing output from step 1.

### `pr-proof`

Fills the PR template with evidence. See [proof and blast radius](/guide/proof). It also asks the agent to list every change the request didn't need under "Changes outside the request", and to flag behaviour changes to existing code.

### `factory-spec`

Only with the optional `factory` part. It turns an idea or a bug report into small tasks that the [software factory](/guide/software-factory) can build without asking questions.

## Self-improving prompts

The setup should get better each time an agent uses it, so two skills close the loop.

### `retro`

This is the last step of every task. The agent first names the outcome: `done`, `not landed` (stopped before `verify` passed or without the proof), `wrong`, `broke something` or `stuck`. Then it answers seven short questions:
- which instructions it bent or skipped;
- which were missing or wrong for this repo;
- what passed locally but could fail in CI;
- what it changed outside the request;
- whether the process was the right size;
- which old patterns it copied that break a rule;
- which tools needed a workaround.

It appends the answers to `docs/agent-retros.md` and proposes one concrete change to `AGENTS.md`, a rule, a skill or the inventory, in the PR's "Retro" section. It doesn't apply the change itself: agent files stay human-reviewed.

### `improve-setup`

Run it every couple of weeks, or when you ask. It reads the retros, review comments on agent PRs and CI failures. It groups the problems by cause, ranks them by how often they happened, and opens one PR with the smallest fixes. A check beats advice, and one precise line beats a paragraph. It marks the retros it used as applied, so the next run starts fresh.

It counts the outcomes first: `not landed` and `stuck` usually come from the setup, not the task. When `evals/tasks.json` has tasks, it tests each fix on its own branch with `eval-setup` and keeps only the ones that win.

### `eval-setup`

Measures a setup change before it's kept. It runs the same past tasks with the current setup and the proposed one, three times each, scores every run with checks the agent never saw, and keeps the change only if it wins by more than the margin and the noise. A held-out set of tasks confirms a change before it is merged. See [lessons from harness optimisation](/guide/harness-lessons) for where this comes from, and `evals/README.md` in your repo for the commands.

These came out of the [before-and-after test](/example/before-after), where the kit's runs:
- made changes nobody asked for;
- were slow on a small bug;
- wrote a test that passed locally and failed in CI;
- worked around a rule that asked for a tool the repo didn't have.

Each of those is now a retro question, and the fixes go back into the setup.

## The hooks

| When                          | Cursor                             | Claude Code                               |
| ----------------------------- | ---------------------------------- | ----------------------------------------- |
| After each file edit          | Prettier formats the file          | Prettier formats the file                 |
| When the agent says it's done | Runs `verify:fast`; on failure sends the errors back as a follow-up | Runs `verify:fast`; on failure blocks the stop with the errors |

The stop hooks compare your code with the base branch, committed or not, so committing work doesn't skip the check. They skip it when nothing differs from the base, or when this exact code already passed. If `package.json` has no `verify:fast`, they don't block the agent; Claude Code shows you a warning that the work wasn't checked. They give up after three rounds so an agent can't loop for ever. When the errors are the same as last time, they tell the agent its fix isn't working and to try something else. When Claude Code gives up, you see a warning that the checks still fail, so unfinished work doesn't pass for done. `verify:fast` includes the guard, so the hooks also catch a skipped test or a rule switched off. The message always says to fix the errors without weakening tests, lint rules or TypeScript settings.

## Guard exceptions

Sometimes weakening a check is right: a rule that doesn't fit, a flaky test to park. That is a human's call, so an exception takes two steps:

1. **Declare it.** Add `guard-ok: <reason>` to the line. For something you removed, add a comment to the same file that names it, for example `// guard-ok: no-console is noise in this CLI`. To cover the whole branch, or a file with no comments such as `package.json`, add a `Guard-ok: <reason>` trailer to a commit message. The guard then passes locally and lists the exception.
2. **Approve it.** In CI the guard job still fails until a person adds the `guard-approved` label to the pull request. The label accepts declared exceptions only; anything undeclared still fails. It covers the whole pull request, so look again if more exceptions arrive after you add it.

`pr-proof` lists the exceptions in the PR, and `AGENTS.md` tells agents not to declare or approve one without asking.

The guard job runs the base branch's copy of `scripts/guard.mjs`, so a branch can't edit the guard that judges it. Two gaps need your repository settings:

- **The workflow file.** A pull request runs its own version of `.github/workflows/guard.yml`. Make the job ("No weakened checks") a required check, and require a code owner's review for `.github/` and `scripts/guard.mjs`.
- **The label.** An agent that uses your GitHub login can add labels as you. Give agents their own account, and rely on a required review from someone else.

## Boundaries

`AGENTS.md` lists what agents must not do, and what they must ask about first:

- The web app never imports API code; shared types go in a shared package.
- Only the data layer talks to the AWS SDK.
- `.env` files and secrets are not read or edited.
- Ask before adding a dependency, changing the table or an index, or editing CI or the agent files.
