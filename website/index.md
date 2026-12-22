---
layout: home

hero:
  name: agent-ready
  text: Make your repo ready for AI coding agents
  tagline: One command sets up the brief, rules, skills and hooks agents follow, and the checks that hold them to it. Agents reuse your code, test their work and show proof in every pull request.
  actions:
    - theme: brand
      text: Get started
      link: /guide/getting-started
    - theme: alt
      text: Why it's built this way
      link: /guide/why
    - theme: alt
      text: View on GitHub
      link: https://github.com/maskeynihal/agent-ready

features:
  - title: One brief for every agent
    details: AGENTS.md is read by Cursor, Codex, Copilot and others, and CLAUDE.md imports it for Claude Code. Short rules attach by file type; skills cover features, bug fixes and PR proof.
  - title: Checks, not just instructions
    details: Strict TypeScript, type-aware ESLint, dependency rules, dead-code and copy-paste detection. The important rules are errors an agent can't skim past.
  - title: Agents check their own work
    details: Hooks format every edit and run the fast checks when the agent says it's done. If they fail, the agent is sent back with the errors.
  - title: Tests in three layers
    details: Vitest for unit and React tests, DynamoDB Local for integration tests with a fresh table per file, Playwright for user journeys. Coverage can only go up.
  - title: Proof and blast radius in every PR
    details: A PR template and skill that ask for command output, the tests that prove each change, screenshots or traces, and which modules and tests a change reaches.
  - title: An optional software factory
    details: Approve a small task, and agents build, check and review it into a draft pull request. Plain code runs the steps, the agent never holds a write token, and a person merges.
  - title: Fits the repo you have
    details: Works with npm, pnpm, yarn or bun, single packages or workspaces. Keeps your existing files and scripts, shows the plan first, and records what it added.
---

## Install

Run it at the root of your repo. It shows what it will change and asks before writing anything.

```bash
npx github:maskeynihal/agent-ready init
```

Then run the checks it set up:

```bash
npm run verify:fast   # typecheck, lint, unit tests, guard
npm run verify        # everything, including integration and end-to-end tests
```

New to the idea? Start with [why agent-ready exists](/guide/why). Ready to try it? Go to [getting started](/guide/getting-started).
