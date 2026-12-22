# AGENTS.md (for working on agent-ready itself)

- `bin/cli.mjs` parses options; `lib/install.mjs` plans and applies; `lib/modules.mjs` lists each part's files, scripts and dev dependencies; `lib/doctor.mjs` checks an installed setup is wired up.
- `template/` is copied into users' repos. Tokens (`__API_DIR__`, `__WEB_DIR__`, `__RUN__`, `__EXEC__`, `__EXEC_LOCAL__`, `__INSTALL_CI__`, `__PM__`, `__SRC_DIRS__`, `__ROOT_REL__`) are filled in at install time; `# @if <part>` / `# @endif` (or `//`) blocks are kept only when the part or package manager is chosen. In agent files, name a script only inside `# @if script-<name>` (`:` becomes `-`, as in `script-test-int`), so a partial install never tells an agent to run something the repo lacks; `uses-dynamodb` and `uses-vitest` work the same way.
- No runtime dependencies: the CLI must run from `npx github:...` with nothing installed.
- `examples/monorepo` is the installer's real output plus an app. After changing `template/`, regenerate it: `node bin/cli.mjs init examples/monorepo --force --yes`, then restore what is the example's own: the `AGENTS.md` project section and "Ask before" line, `docs/inventory.md`, the coverage numbers in `vitest.config.ts` and `package-lock.json`.
- Scripts under `template/scripts/` have no tokens and are tested directly by `test/harness.test.mjs`; keep them Prettier-formatted (the example's `format:check` reads them) and under the example's lint rules.
- The guard judges its own changes: when you change what `ENFORCEMENT` in `template/scripts/guard.mjs` lists, the example's guard fails until a commit has a `Guard-ok:` trailer that a human agreed to.
- A new way to weaken a check needs a guard rule and a case in `test/harness.test.mjs`, plus a case that must stay allowed if it could cry wolf.
- Before a PR: `npm test`, `node bin/cli.mjs doctor examples/monorepo` and `bash scripts/smoke-install.sh verify:fast` (CI runs the full `verify`, with DynamoDB Local and Playwright).
