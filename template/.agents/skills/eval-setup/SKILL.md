---
name: eval-setup
description: Measure whether a change to the agent setup (AGENTS.md, rules, skills, hooks) makes agents better on real past tasks before it is kept. Use when improve-setup proposes a change, when someone asks whether a rule or skill helps, or when switching agent or model.
---

# Measure a setup change

A rule that sounds right can still make agents worse, slower or more expensive, and one good run proves little: agents are not deterministic. So treat a setup change like code: test it on real tasks, against the current setup, and keep it only if it clearly wins. Details and commands: `evals/README.md`.

## 1. Check the task set

- `node scripts/agent-eval.mjs list`. You need at least 6 `dev` tasks that cover different kinds of work. If there are fewer, stop and ask a human to add tasks from merged PRs (`evals/README.md` says how). Don't invent tasks from the change you are testing: tasks built to fit a change prove nothing.
- Never open `holdout` tasks' checks, or ask for their per-task results. They exist to catch a change that only fits the dev tasks.

## 2. Test one change at a time

- Commit the candidate setup on its own branch, built on the current setup, with **one** change. Two changes in one candidate can't be told apart, and a good one can hide a bad one.
- Prefer a candidate that adds a check (hook, script, lint rule) over one that adds prose. Checks hold across models; wording tuned to one model can hurt another.

## 3. Run both setups the same way

For each `dev` task, run `trials` times (default 3) per setup, same agent, same model, same prompt, nothing added:

```bash
node scripts/agent-eval.mjs prepare <task> --label current --trial <n>
node scripts/agent-eval.mjs prepare <task> --label <candidate> --trial <n> --setup-ref <branch>
```

Run the agent in the folder `prepare` prints with only the printed prompt (or pass `--agent "<headless command>"`), then `score` with the same task, label and trial. Record minutes and tokens if your agent shows them (`--minutes`, `--tokens`).

## 4. Decide by the numbers

- `node scripts/agent-eval.mjs compare --a current --b <candidate>`.
- Keep the change only if the verdict says **Keep**. "No clear difference" means the change didn't earn its place: drop it, unless it makes the setup simpler.
- Look at the per-task table and the outcomes, not only the average. A win from one task flipping is luck. A rise in `no-change` or `agent-failed` means agents stopped finishing; fix that first.
- Before merging a kept change, run the `holdout` tasks once per setup (`compare --split holdout`). If the gain disappears there, the change fits the dev tasks, not the work.

## 5. Record it

In `docs/agent-retros.md`, under the `## Applied <date>` note, write for every candidate tried, kept or not: the change, solved rate before and after, noise, minutes, and the decision. Rejected candidates are worth as much as kept ones: they stop the next person trying the same thing.
