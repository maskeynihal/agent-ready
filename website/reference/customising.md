# Customising

Everything agent-ready writes is yours to edit. Some common changes:

## Coverage ratchet

`vitest.config.ts` starts every threshold at 0, so CI is green whatever your coverage is today. With `autoUpdate`, running `test:cov` raises the numbers in the file whenever coverage goes up, so it can only go up. Commit the change with your pull request.

## Banned imports

`restrictedPaths` at the top of `eslint.config.mjs` lists libraries you don't want back, each with a message saying what to use instead. Keep it in step with `docs/inventory.md`.

## Architecture rules

Add rules to `.dependency-cruiser.cjs`. For example, to keep feature folders apart:

```js
{
  name: "features-independent",
  severity: "error",
  from: { path: "^apps/web/src/features/([^/]+)/" },
  to: { path: "^apps/web/src/features/", pathNot: "^apps/web/src/features/$1/" },
}
```

## Slow stop hooks

On a large repo, `verify:fast` may be too slow to run every time an agent stops. Point the hooks at a lighter script, for example lint plus the tests related to changed files:

```json
"verify:changed": "eslint . --max-warnings=0 && vitest related --run $(git diff --name-only origin/main) && node scripts/guard.mjs"
```

Compare with `origin/main`, not `HEAD`, or committed work isn't checked. Then use `verify:changed` in `.cursor/hooks/verify-on-stop.sh` and `.claude/hooks/verify-on-stop.sh`. The guard protects those two files, so [declare the exception](/guide/workflow#guard-exceptions).

## TypeScript 7

The kit pins TypeScript 6.0 because typescript-eslint doesn't run on TypeScript 7 yet. When it does, move to 7 for much faster typechecks.

## CI

- Pin actions to commit SHAs if your organisation requires it.
- Make `checks`, `test` and the guard required checks first; add `e2e` when it's stable.
- Without DynamoDB, the `test` and `e2e` jobs have no database service.

## Agents other than Cursor and Claude Code

Most agents read `AGENTS.md`. If yours reads a different file, have that file point to `AGENTS.md` rather than copying it, so there's one source.
