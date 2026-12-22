---
name: factory-spec
description: Turn an idea, a bug report or a feature into one or more small tasks the software factory can build without asking questions. Use when someone wants to queue work for the factory, or when the factory sent a task back.
---

# Write a task for the factory

The factory builds with nobody watching, so whatever the task leaves open, the agent guesses. Most of the quality is decided here.

## 1. Should the factory do this?

Say so, and stop, if:

- it's a one-line fix: doing it now is quicker than writing it up;
- nobody can say yet how to tell it worked;
- it changes the table design, auth, payments, secrets, CI or the agent files: a person should drive those;
- it needs a design decision that hasn't been made. Use the `feature-workflow` skill with a person instead.

## 2. Understand it

Read the code involved and `docs/inventory.md`. For a bug, find a way to reproduce it. Ask the person what the code can't answer, one question at a time, each with your recommended answer.

## 3. Split it

One task is one thin slice that works and can be reviewed on its own. Split when it needs more than about 5 criteria, or would pass the limits in `factory/config.json`. Order the slices, and say in each what must be merged first.

## 4. Write it

Use these headings exactly; `.github/ISSUE_TEMPLATE/factory-task.yml` has the same ones.

```markdown
# <what will be true when it is done>

### Problem

<Who needs what, and why. For a bug: steps, what happens, what should happen.>

### Acceptance criteria

- Given <state>, when <action>, then <result>. Proof: <test file, and the case it checks>
- <An error or edge case.> Proof: <...>

### Scope

- <path/to/folder/**>
- <path/to/file.ts>

### Size

Small

### Plan

<Medium tasks only: the approach, any contract or type that changes, helpers to reuse, order of work.>

### Out of scope

<What someone might reasonably expect, but shouldn't get.>
```

- **Criteria:** describe what a user or caller can see, not the code. Include at least one error case. The proof must be able to fail.
- **Scope:** as narrow as you can, test files included. A dependency, config or table change needs its exact path here, and a person's yes.
- **Size:** `Small` is one obvious change. `Medium` needs a plan that a person has read.

## 5. Check it and hand it over

Save it to `docs/plans/<yyyy-mm-dd>-<slug>.md` and run `node scripts/factory.mjs check-spec <file>`. Fix what it reports, then show the person the task.

Only a person starts a run: by adding the `factory:ready` label to the issue, or by running `node scripts/factory.mjs run <file>`. Never add that label yourself.

If the factory sent a task back, read its comment first. Fix the criterion or the scope that misled the agent, rather than asking it to try again.
