---
name: feature-workflow
description: Plan, test, build and prove a feature or change that touches more than two files. Use when asked to add or change behaviour in the app.
---

# Feature workflow

Work in this order. Don't skip a step; say so if one doesn't apply.

## 1. Understand (read only)

- Restate the goal in two sentences. List what is out of scope.
- Find the code involved: entry points, existing helpers (`docs/inventory.md`), similar features to copy.
- Ask the human only what the code can't answer, one question at a time, each with your recommended answer.

## 2. Plan (write it down, get a yes)

Write `docs/plans/<yyyy-mm-dd>-<slug>.md` with:

- Behaviour: the user-visible change, as acceptance criteria ("Given / When / Then").
- Files to change and why. Existing helpers you will reuse.
- Data: any new access pattern, key or GSI (needs human approval).
- Tests: which unit, integration and e2e tests prove each criterion.
- Blast radius: modules and features that could break.
- Thin vertical slices, each one shippable and testable on its own.
  Stop and wait for approval before writing code.

## 3. Build each slice, test first

For each slice:

1. Write the failing test(s) for that slice. Run them. Confirm they fail for the right reason.
2. Implement the smallest change that passes. Do not edit the tests to pass.
3. Run `npm run verify:fast`. Fix everything it reports.
4. Commit: `feat(<area>): <slice>`.

## 4. Verify the whole change

- `npm run verify` (typecheck, lint, format, unit, integration, e2e, knip, duplication).
- For UI changes, run the e2e test for the journey and keep the trace or a screenshot.

## 5. Prove it

Use the `pr-proof` skill to fill the PR description.
