# Rolling it out

On a new project, install everything and you're done. On an existing codebase, the checks will find a lot. Commit the setup in small steps, each one green, so reviews stay readable and nobody faces one huge red build.

## A suggested order

1. **Agent brief.** Commit `AGENTS.md`, `CLAUDE.md`, `.cursor/rules/`, `.agents/skills/` and `docs/inventory.md`. Fill in the project paragraph and the inventory. Agents improve straight away, before any check is turned on.
2. **Format once.** Run `npm run format` and commit it on its own, so the next diffs show real changes.
3. **Lint.** If there are hundreds of errors, set the noisiest rules to `"warn"` in `eslint.config.mjs`, list them in a ticket, and turn them back to `"error"` one at a time. `--max-warnings=0` stays, so warnings still need to reach zero before you merge. Once the kit is on your main branch, the guard treats a rule set to `"warn"` or a strict flag taken out as weakening, so make those changes in the pull request that installs the config, or [declare an exception](/guide/workflow#guard-exceptions).
4. **Strict TypeScript.** If the stricter flags produce too many errors, turn on `strict` first, then `noUncheckedIndexedAccess`, then `exactOptionalPropertyTypes`, each in its own change.
5. **Tests.** Write one integration test per repository module with `createTestTable()`. Coverage thresholds start low and rise by themselves.
6. **End-to-end.** Cover the two or three journeys that matter most.
7. **Guards.** Fix or allow-list what dependency-cruiser, knip and jscpd find on the first run.
8. **CI.** Make the `checks`, `test` and guard ("No weakened checks") jobs required in branch protection first. Create the `guard-approved` label, and add `.github/` and `scripts/guard.mjs` to `CODEOWNERS` ([why](/guide/workflow#guard-exceptions)). Add `e2e` once it's stable.
9. **Hooks.** Once `verify:fast` is green, the stop hooks start holding agents to it.

## Things to check after installing

- **Table definition.** `test/dynamodb/helpers.ts` imports `<api>/src/db/table.ts`. Point it at yours.
- **Start scripts.** Playwright runs `dev:api` and `dev:web`. In a workspace where those apps have a `dev` script, agent-ready sets them up for you. Otherwise add them, or change the commands and ports in `playwright.config.ts`.
- **Banned imports.** `eslint.config.mjs` bans `moment`, whole-package `lodash` and `axios` as examples. Change the list to match your inventory.
- **Paths in the rules.** The rules mention files such as `<api>/src/lib/errors.ts` and `<api>/src/lib/logger.ts`. Edit them to match your code.

## On a team

- Agree the inventory together. It's the list everyone, people and agents, reuses from.
- When an agent makes the same mistake twice, add a line to the right rule, or better, a lint rule or a test.
- Keep `AGENTS.md` short. Detail belongs in the rules and skills, which load only when relevant.
- Agree on one version of the kit, and have one person [update it](/reference/cli#update) in a pull request of its own.
