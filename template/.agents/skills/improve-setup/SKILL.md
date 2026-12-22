---
name: improve-setup
description: Turn the agent retros and PR review comments into one reviewed change to AGENTS.md, rules, skills and the inventory. Use when asked to improve the agent setup, or on a schedule (for example every two weeks).
---

# Improve the agent setup

The `retro` skill collects what went wrong after each task. This skill turns those notes into fixes, so the same mistake doesn't happen twice. It changes agent files, so it always ends in a PR for a human to review.

## 1. Gather evidence (read only)

- Read `docs/agent-retros.md`, especially the entries added since the last "Applied" note.
- Read recent review comments on merged PRs: `gh api "repos/{owner}/{repo}/pulls/comments?sort=created&direction=desc&per_page=100"`. Keep the comments that correct an agent's work.
- Read recent CI failures on the default branch and on PRs, if you can.

## 2. Find the patterns

Group the notes by cause and count them. Rank by how often they happened, then by cost (a CI failure or a production bug beats a style nit). Typical groups:

- an instruction is missing (the agent had to guess);
- an instruction is wrong or out of date for this repo;
- the process is too heavy for small tasks;
- agents copy an old pattern that breaks a rule;
- local and CI environments differ;
- a script or check needs a workaround.

## 3. Draft the smallest fixes

Count the retro **Outcome** lines first. `not landed` and `stuck` usually come from the setup, not the task, and they are the cheapest to fix: work that was done but never passed the checks or never got its proof.

For each of the top 3 to 5 groups, change the cheapest thing that would have prevented it:

- a check that fails (hook, script, lint rule, the guard) beats a sentence of advice. Checks work the same whatever the model; wording that helps one model can hurt another, and prose rules stop paying off quickly;
- one precise line in `AGENTS.md` or a rule beats a paragraph;
- update `docs/inventory.md` when the problem was a missing or misleading entry;
- delete instructions that no agent follows and no human misses.

Keep `AGENTS.md` short. If a fix needs detail, put it in the matching skill or rule and link it.

## 4. Measure before you propose

If `evals/tasks.json` has tasks, test each fix with the `eval-setup` skill: one fix per candidate branch, each built on the current setup, against the current setup, on `dev` tasks only. Keep the fixes it says to keep; a fix that can't be measured (for example a CI change) goes in on its own merits and is marked "not measured". If there are no tasks yet, say so in the PR and suggest which merged PRs would make good ones.

Never read `holdout` checks or their per-task results, and never write a task's details into the setup: a rule that mentions a specific task fits that task, not the work.

## 5. Open the PR

- Title: `chore(agents): improve setup from retros (<date range>)`.
- For each change: the problem, how many times it happened, the retro dates or PRs that show it, the change, and its eval result (or "not measured").
- At the bottom of `docs/agent-retros.md`, add `## Applied <yyyy-mm-dd>`, listing what was changed, what was tried and rejected, and the numbers for both.
- Run `__RUN__ verify` and `npx github:maskeynihal/agent-ready doctor`. Ask a human to review: this PR changes how every agent works here.
