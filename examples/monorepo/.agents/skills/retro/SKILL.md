---
name: retro
description: After every task, record what slowed you down or went wrong and propose changes to the agent setup (AGENTS.md, rules, skills, inventory). Use as the last step of every feature, bug fix or change, after pr-proof.
---

# Retro: make the next task better

The agent setup in this repo should get better with every task. You are the one who just hit its gaps, so write them down while they are fresh. Keep it short and honest: this is for the next agent and the humans who maintain the setup, not a report card.

## 1. Look back (answer each in one line, or "none")

- **Outcome:** one of `done` (verify passed and the PR proof is written), `not landed` (you stopped before verify passed or without the proof), `wrong` (checks passed but review or a later test showed it was wrong), `broke something` (something outside the change stopped working), `stuck` (you repeated a fix that didn't work, or ran out of time). Be honest: these counts decide what gets fixed first.

- **Missed instructions:** which rule or skill step did you skip or bend, and why? (For example: the plan said wait for approval, but you were told not to.)
- **Missing or wrong instructions:** what did you have to work out that the setup should have told you? Which instruction was wrong for this repo? (For example: the testing rule asks for MSW, but MSW isn't installed.)
- **Local passed, CI would fail:** anything that passes on your machine but depends on your machine: ports, credentials, regions, DynamoDB Local flags, browsers.
- **Scope:** every file you changed that the request didn't need, and why. Coverage-threshold bumps, refactors, comments and behaviour changes to existing code all count.
- **Effort:** was the process the right size for the task? Name a step that cost time and added little.
- **Copied patterns:** did you copy existing code that breaks a current rule? Name it, so it can be cleaned up instead of copied again.
- **Tool friction:** a command that failed or needed a workaround (`blast-radius`, `test:int`, `verify`), with the workaround you used.

## 2. Record it

Append one entry to `docs/agent-retros.md`, newest at the bottom, in this shape:

```markdown
## <yyyy-mm-dd> <branch or task, a few words>

- Outcome: done | not landed | wrong | broke something | stuck
- Missed: ...
- Missing or wrong: ...
- CI risk: ...
- Scope: ...
- Effort: ...
- Copied patterns: ...
- Tool friction: ...
- Proposal: <the one change to the setup that would have helped most, as a check if it can be one>
```

Write "none" for an empty line rather than deleting it, so entries stay comparable.

## 3. Propose, don't apply

- Put your **Proposal** in the PR under "Retro" as a concrete diff: the exact line to add to or change in `AGENTS.md`, a rule in `.cursor/rules/`, a skill or `docs/inventory.md`.
- Don't edit those agent files in this PR unless the task asked you to. `AGENTS.md` says to ask before changing them. A human accepts proposals, or the `improve-setup` skill batches them.
- If the same problem already appears in an earlier entry in `docs/agent-retros.md`, say "seen before (<date>)". Repeats are what get fixed first.
