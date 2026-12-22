# Lessons from harness optimisation

In [*Don't Train the Model, Evolve the Harness*](https://huggingface.co/spaces/joelniklaus/harness-optimization) (July 2026), Joel Niklaus held an open model fixed and let an automated loop rewrite only the code around it: the harness that decides what the model sees, which tools it has and when a run ends. On Harvey's Legal Agent Benchmark, held-out tasks went from 63.4% to 80.1% of rubric criteria met, and from 0% to 5% of tasks fully passed, without changing a single weight. The code is in [JoelNiklaus/harness-optimization](https://github.com/JoelNiklaus/harness-optimization), which also compares ten coding-agent harnesses on SWE-bench Pro: with the same model, swapping the harness moved the share of tasks solved from 23% to 52%.

agent-ready is a harness too, a small one: the brief, rules, skills, hooks and checks your coding agent works inside. This page is what the write-up teaches about building one, what agent-ready already did, and what it now does because of it.

## What the write-up found

- **Many failures were the harness, not the model.** The model often did the work and then left it where the grader never looked, under the wrong name or in the wrong folder. The single biggest gain was a deterministic step that puts finished work where it will be checked.
- **Code beat prompts.** Five of the six best changes were code (gates, audits, repairs), not prompt text. Prompt playbooks helped early and then stalled. Code fixes also carried over to a different model family; prompts tuned for one model made another one worse.
- **Loops are a harness problem.** Breaking repeated identical actions, and repairing broken tool calls, turned crashes into scored work.
- **Change one thing at a time, on top of what already works.** Each candidate copied the current best harness and added one mechanism, so wins stacked and each could be told apart.
- **Measure against noise.** Every candidate ran each task three times. One pass over the task set varied by about 1.4 points, and single tasks swung far more, so a candidate had to beat the current best by a set margin to be kept.
- **Keep a held-out set, and never look at it.** Candidates were chosen on 24 tasks and reported on 100 others. The loop rejected any attempt that touched the held-out tasks.
- **Count the cost.** The score that decided promotion subtracted a small charge for tokens, so a much pricier harness couldn't win on a marginal gain.
- **Know why a run lost, not only that it did.** "Never produced anything", "produced the wrong thing" and "the harness never started" need different fixes, and treating a broken harness as bad luck hides it.
- **Close the shortcuts before you optimise.** In the coding study, agents could read the answer from git history or edit the tests they were graded on. A search that keeps whatever scores best will find those holes, so they were closed first. The detector that watches for the rest had to be precise: its first version flagged hundreds of clean runs.
- **Smoke tests mislead.** One general harness scored 87% on two warm-up tasks and 45% on the full set.

## What agent-ready did already

| Idea | Where it is |
| --- | --- |
| Checks over instructions | ESLint, dependency-cruiser, knip and jscpd hold the important rules; the [stop hooks](/guide/workflow#the-hooks) send the agent back until `verify:fast` passes |
| Make sure the work lands | One `verify` as the definition of done, and a PR template that asks for its output |
| Improve the setup from what went wrong | The `retro` and `improve-setup` [skills](/guide/workflow#self-improving-prompts) |
| Compare with and without | The [before-and-after test](/example/before-after) |

## What this release adds

| Idea from the write-up | What changed |
| --- | --- |
| Close the shortcuts | `scripts/guard.mjs` (`guard` script, part of `verify:fast` and CI): fails when a branch skips or focuses a test, deletes a test whose code is still there, lowers a coverage threshold, switches off or deletes a lint rule or strict TypeScript flag, drops a check from `verify` or CI, suppresses lint without a reason, or changes the guard itself. It is deliberately narrow, and a human can [approve an exception](/guide/workflow#guard-exceptions) |
| Break loops | The stop hooks now notice when the errors are the same as last time and tell the agent its fix isn't working. When Claude Code gives up after three tries, you see a warning that the checks still fail |
| Wiring tests | `agent-ready doctor`: every script the agent files name exists, `verify` runs every check, hooks exist and are executable, `CLAUDE.md` imports `AGENTS.md`, skills have a name and description |
| Measure against noise, held-out set, count cost | The new `evals` part and `eval-setup` skill: past tasks with hidden checks, run with the current setup and a proposed one, three trials each, kept only above a margin and above the noise. Holdout tasks stay out of sight. Minutes, tokens and out-of-scope files are recorded next to the score |
| Why a run lost | Retros now start with an outcome (`done`, `not landed`, `wrong`, `broke something`, `stuck`), and eval runs are classed the same way (`solved`, `no-change`, `checks-fail`, `wrong`, `agent-failed`) |
| Code first, one change at a time | `improve-setup` now ranks a check above a sentence, tests one fix per branch with `eval-setup`, and logs rejected attempts with their numbers |

## What doesn't fit, and why

- **An automated proposer loop.** The write-up's loop cost about $120 to $160 for each 100-task test run, with an LLM judge, on top of the search itself. A product team's setup changes a few times a month; a person running `eval-setup` on a handful of tasks is the right size.
- **Repairing broken tool calls, provider failover, context compaction.** These live inside Cursor and Claude Code, not in your repo.
- **Best-of-N audits** like the write-up's matter-fidelity vote are specific to its legal tasks. The closest coding equivalent is review: Bugbot's rules in `.cursor/BUGBOT.md`.
- **Population search** over many harnesses at once: useful research, too costly for a team.

## Using it

```bash
npm run guard                                        # did this branch weaken a check?
npx github:maskeynihal/agent-ready doctor            # is the setup wired up?
node scripts/agent-eval.mjs list                     # tasks for measuring setup changes
```

To start measuring, add six or more past tasks to `evals/tasks.json` (`evals/README.md` explains how), then ask your agent to use the `eval-setup` skill on the next `improve-setup` PR.

A caution about our own [before-and-after test](/example/before-after): it ran each prompt once or twice per setup. By the write-up's standard that is enough to see what the kit changes in kind (more tests, more proof, more time), not to say by how much.
