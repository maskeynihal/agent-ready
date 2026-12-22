# Checks over prose

[*Lint Rules for AI Coding Agents*](https://mdflow.cz/blog/lint-rules-for-ai-coding-agents) (MDflow, November 2026) sums up Lauren Tan's AI Engineer talk [*All Code Is Slop (Except Mine)*](https://www.youtube.com/watch?v=O_zcc6Xl12g). Its one idea: when you correct an agent, turn the correction into something that fails, not a line in a rules file. A lint rule is enforced every time; a sentence is read some of the time. This page is what agent-ready takes from it. It came in through [issue #14](https://github.com/maskeynihal/agent-ready/issues/14).

## What the write-up says

- **Put corrections in this order.** First change the code so the mistake can't happen (a narrower API, a folder boundary). Then a check: lint rules, types, tests. Then checks at run time. Prose, in rules files and skills, comes last, for judgment no check can make.
- **Agents copy the code around them.** Workarounds and dead code read as house style, so they spread.
- **Comments become an excuse ledger.** An agent patches a problem, writes a comment saying why the patch is fine, and the next agent reads that comment as permission. In the talk's example, timers added to paper over an ordering clash between two UI models spread through the app until it felt janky. The team bans almost all comments.
- **Ban the API that needs judgment, and allow it in one place.** The team bans React's `useEffect` in product code and allows it only inside a few framework APIs.
- **Make a boundary a folder.** Each process lives in its own top-level folder, and a dependency checker plus lint rules stop imports across them.
- **Write error messages for the agent.** The agent reads a lint error at the moment it makes the mistake, so the message should name the root cause and the fix, not just the rule.
- **Spend effort on proof.** Review moves from reading diffs to reading evidence: screenshots, traces, test output.

The write-up's own caveats: the numbers come from one team and a talk about the speaker's product, and a low revert rate shows short-term breakage, not long-term maintainability.

## What agent-ready did already

| Idea | Where it is |
| --- | --- |
| Folder boundaries enforced by a tool | `.dependency-cruiser.cjs`: web never imports the API, packages never import apps, only the data layer touches the AWS SDK |
| Banned libraries with a pointer to the approved one | `no-restricted-imports` in `eslint.config.mjs`, kept in step with `docs/inventory.md` |
| Checks beat advice | [The guard](/guide/harness-lessons) and the `improve-setup` skill |
| Review the evidence | `pr-proof` and the [PR template](/guide/proof) |

## What this release adds

**Prose turned into lint rules.** Lines in the Cursor rules that a linter can check now are checked, and the rules point to the linter instead:

| Was a sentence in | Now |
| --- | --- |
| `react.mdc`: "No raw `fetch` in components" | `fetch` is a lint error outside `src/api/` |
| (new) | `useEffect`, `useLayoutEffect` and timers are lint errors outside named hooks in `src/hooks/` |
| `dynamodb.mdc`: "No `Scan`", "no hand-written marshalling" | `ScanCommand`, `paginateScan`, `marshall` and `unmarshall` are lint errors in the data layer |
| `testing.mdc` and `react.mdc`: "query by role or label", "no `waitForTimeout`" | `screen.getByTestId` and friends, `page.getByTestId` and `page.waitForTimeout` are lint errors in tests |

The effect and timer ban is the write-up's main example. Agents reach for an effect to sync state that could be derived, and for a timer to wait out an ordering bug; both look fine in review and pile up. With the ban, the agent has to either fix the data flow or write a named, tested hook, which a human sees in the diff.

**Messages written for the agent.** Every ESLint restriction and every dependency-cruiser rule now says what is wrong, why, and `Fix: ...`. `lint:deps` runs with `--output-type err-long` so the agent sees the rule's comment, not just its name.

**The guard closes the new holes.** A check is only as strong as the easiest way round it, so `scripts/guard.mjs` now also fails a branch that:

- removes a banned import, global or property from an ESLint config;
- removes a dependency-cruiser rule, or lowers one below `"error"`;
- adds a comment that marks a workaround (`HACK`, `XXX`, `FIXME`, "workaround"). This is the narrow, checkable part of the excuse-ledger lesson.

A `TODO` that doesn't point to an issue gets a warning.

**The ladder in the skills.** `improve-setup` now walks the order above for each problem it finds (make it impossible, make it fail a check, check it at run time, and only then write it down), asks for agent-facing messages, and deletes the prose once a check covers it. `retro` asks for its proposal as a check where it can be one, and `fix-bug` names timers, retries, casts and excusing comments as symptom fixes.

## What it leaves out

- **Banning almost all comments.** It suits a team that controls every line of its code. agent-ready installs into existing repos, so it bans only the comments that excuse a workaround.
- **Formal verification (TLA+, Lean) and property-based UI tests.** Useful for a few hard parts; too specialised for a starter kit.
- **A feature map and custom CLIs to drive the app.** Worth adding per project; the kit's Playwright tests and `pr-proof` cover the general case.
- **Keeping rules outside the repo.** The write-up's own product does this. agent-ready keeps rules in the repo, reviewed in PRs like code.

## In your own repo

If you install into a repo that already has an `eslint.config.mjs`, the installer keeps yours, so none of this changes your lint until you choose to. To adopt it, copy the blocks you want from the kit's config, or run `npx github:maskeynihal/agent-ready init --only quality --force` and merge your own rules back. Expect the effect ban to find a lot in an existing React app: allow it per folder while you move effects into hooks, rather than switching it off.
