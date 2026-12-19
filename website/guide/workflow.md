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

For anything touching more than two files.

1. **Understand.** Restate the goal, list what's out of scope, find the code involved and existing helpers. Ask only what the code can't answer.
2. **Plan.** Write `docs/plans/<date>-<slug>.md` with acceptance criteria, files to change, helpers to reuse, any data or index change, the tests that prove each criterion, and the blast radius. Then **stop and wait for approval**.
3. **Build in slices, test first.** For each slice: write the failing test, see it fail for the right reason, make it pass, run `verify:fast`, commit.
4. **Verify** the whole change with `verify`.
5. **Prove it** with `pr-proof`.

In Cursor: `/feature-workflow add tags to bookmarks`. In other agents, ask it to use the `feature-workflow` skill.

### `fix-bug`

1. Reproduce with the smallest failing test.
2. Explain the cause in a sentence or two before changing code.
3. Fix the cause, not the symptom, without touching the new test.
4. Run the test, then `verify:fast`, then `verify`.
5. Search for the same pattern elsewhere and list other places at risk.
6. Prove it, including the failing output from step 1.

### `pr-proof`

Fills the PR template with evidence. See [proof and blast radius](/guide/proof).

## The hooks

| When                          | Cursor                             | Claude Code                               |
| ----------------------------- | ---------------------------------- | ----------------------------------------- |
| After each file edit          | Prettier formats the file          | Prettier formats the file                 |
| When the agent says it's done | Runs `verify:fast`; on failure sends the errors back as a follow-up | Runs `verify:fast`; on failure blocks the stop with the errors |

The stop hooks skip the check when nothing has changed, and give up after three rounds so an agent can't loop for ever. The message always says to fix the errors without weakening tests, lint rules or TypeScript settings.

## Boundaries

`AGENTS.md` lists what agents must not do, and what they must ask about first:

- The web app never imports API code; shared types go in a shared package.
- Only the data layer talks to the AWS SDK.
- `.env` files and secrets are not read or edited.
- Ask before adding a dependency, changing the table or an index, or editing CI or the agent files.
