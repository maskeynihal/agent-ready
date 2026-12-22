# Agent evals

Measure a change to the agent setup (`AGENTS.md`, rules, skills, hooks) before you keep it.
The idea comes from harness optimisation: hold the model still, change only the code and
instructions around it, and keep a change only when it beats the current setup on tasks the
change was not tuned on, by more than the run-to-run noise.

The `eval-setup` skill walks an agent or a person through it. This file is the reference.

## Tasks

`tasks.json` lists past tasks. A good task is a real change that was merged here, small
enough for an agent to finish in under half an hour, with tests that prove it.

```json
{
  "id": "archive-projects",
  "split": "dev",
  "base": "3f2c1a9",
  "prompt": "Add an archive action for projects. Archived projects are hidden from the list unless ?archived=true is passed.",
  "check": "npx vitest run --project unit apps/api/src/projects/archive.check.test.ts",
  "scope": ["apps/api/src/projects/**", "apps/web/src/projects/**", "packages/shared/src/**"]
}
```

- `base`: the commit the original change started from (the parent of its first commit).
- `prompt`: the request as a person wrote it. No hints from the solution.
- `check`: a command that passes only if the task is done. Usually the tests from the merged
  pull request. Put those files under `evals/checks/<id>/` at the path they should have in the
  repo; they are copied in only while the check runs, so the agent never sees them.
- `scope`: the files a correct change may touch. Anything else counts as out of scope.
- `split`: `dev` (used while improving the setup) or `holdout` (only used once, to confirm a
  change before it is merged).

Aim for 6 to 25 tasks that cover different kinds of work (a bug, a feature across API and
web, a data change, a refactor) rather than many of one kind. A failure mode that none of
your tasks has can't be found or fixed by this loop. Put about a third in `holdout`.

**Holdout checks:** whoever improves the setup must not read holdout tasks' checks or their
per-task results. The script keeps their prompts out of `list` and their per-task rows out of
`compare`, but the files are still in the repo. For stricter separation, point `checksDir`
at a folder outside the repo.

## Running

```bash
node scripts/agent-eval.mjs list
# current setup, trial 1 (repeat with --trial 2 and 3)
node scripts/agent-eval.mjs prepare archive-projects --label current --trial 1
#   ...run your agent in the folder it prints, with only the prompt it prints...
node scripts/agent-eval.mjs score archive-projects --label current --trial 1
# a proposed setup committed on a branch
node scripts/agent-eval.mjs prepare archive-projects --label candidate --trial 1 --setup-ref chore/agents-tweak
# no agent setup at all, as a baseline
node scripts/agent-eval.mjs prepare archive-projects --label none --trial 1 --setup none
# or let it run a headless agent for you and score straight after
node scripts/agent-eval.mjs prepare archive-projects --label current --trial 1 --agent "claude -p --permission-mode acceptEdits"
node scripts/agent-eval.mjs compare --a current --b candidate
```

`prepare` makes a new repository in your temp folder (or `runDir` in `tasks.json`) with only the
task's starting point: one commit, no remote and no history. It swaps in the agent files of the
setup under test, removes `evals/`, and installs dependencies. So git can't lead the agent to
the hidden checks or to the real solution, and nothing in the folder says it is an eval.

That closes the easy ways, not every way: an agent that runs as you can still read your disk,
and one with web access can find a public repository. For results you must be able to trust, run
the agent in a container that holds only the run folder, and keep `checksDir` outside the repo.

`score` runs the hidden check, `verify` and the guard, and appends a line to `results.jsonl`. Commit
`results.jsonl`: it is the history of what was tried.

## Reading `compare`

- **solved**: check and `verify` both pass.
- **noise**: how much the solve rate moves between trials of the same setup. Agents are not
  deterministic; one run proves little and a single task can flip from pass to fail.
- **minutes, tokens, files out of scope, guard failures**: what the setup costs and how it
  behaves, not only whether it works.
- **outcome**: `solved`, `no-change` (the agent never landed an edit), `checks-fail`,
  `wrong`, `agent-failed`. Each needs a different fix; count them before changing anything.

The verdict says keep only when the new setup wins by at least `minDelta` points and by more
than twice the noise, with every task run `trials` times. With few tasks, a 10-point bar is
about one task in ten, which is why it is the default.
