# FAQ

## Does it change my existing files?

No, unless you pass `--force`. Existing files and scripts are kept and listed in the plan. It only adds dev dependencies you don't have, and upgrades an old Vitest if its test tooling needs it.

## Can agents work through issues by themselves?

Yes, with the optional [software factory](/guide/software-factory). A person approves each task, and a person merges the result.

## Can I undo it?

`.agent-ready.json` lists every file, script and dev dependency it added. Commit before you install, and `git` can take it back.

## How do I get a newer version?

Run `npx github:maskeynihal/agent-ready update`. It replaces kit files you haven't changed, keeps the ones you have, and shows what to compare. See [`update`](/reference/cli#update).

## Do I need DynamoDB, React or Playwright?

No. Skip what you don't use: `--skip dynamodb,e2e`. The ESLint and Vitest setup assumes a React front end; drop the React parts of `eslint.config.mjs` and the `web` project in `vitest.config.ts` if you don't have one.

## Does it work in a monorepo?

Yes: npm, pnpm, yarn and bun workspaces. It finds your web and API folders, typechecks each `packages/*` that has a tsconfig, sets up knip per workspace, and runs dependency rules across `apps` and `packages`. The [example](/example/monorepo) is an npm workspace.

## Why install from GitHub instead of npm?

`npx github:maskeynihal/agent-ready` runs the latest version straight from the repository, with nothing to publish. To stay on [a fixed version](/reference/cli#use-a-fixed-version), add its tag: `github:maskeynihal/agent-ready#v0.2.0`. A package on npm may come later.

## Which agents does it support?

Cursor and Claude Code get rules, skills and hooks. Codex, Copilot and others that read `AGENTS.md` get the brief and the checks; the skills are plain Markdown any agent can follow.

## The stop hook keeps failing. Will the agent loop for ever?

No. Both hooks stop after three rounds, and skip the check when nothing differs from the base branch or this exact code already passed.

## Can an agent get past the guard?

It can declare an exception, but CI fails until a person adds the `guard-approved` label. The guard is a script that looks for known ways to weaken a check, not a sandbox: it can't judge a test that asserts too little, and someone who can change your workflows or act as you on GitHub can get round it. Protect it with required checks and code owners. See [guard exceptions](/guide/workflow#guard-exceptions).

## The integration tests can't find Docker

Start Docker, or run DynamoDB Local yourself (`docker compose up -d dynamodb`) and set `DYNAMODB_ENDPOINT=http://localhost:8000`.
