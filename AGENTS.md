# AGENTS.md (for working on agent-ready itself)

- `bin/cli.mjs` parses options; `lib/install.mjs` plans and applies; `lib/modules.mjs` lists each part's files, scripts and dev dependencies; `lib/doctor.mjs` checks an installed setup is wired up.
- `template/` is copied into users' repos. Tokens (`__API_DIR__`, `__WEB_DIR__`, `__RUN__`, `__EXEC__`, `__EXEC_LOCAL__`, `__INSTALL_CI__`, `__PM__`, `__SRC_DIRS__`, `__ROOT_REL__`) are filled in at install time; `# @if <part>` / `# @endif` (or `//`) blocks are kept only when the part or package manager is chosen.
- No runtime dependencies: the CLI must run from `npx github:...` with nothing installed.
- `examples/monorepo` is the installer's real output plus an app. After changing `template/`, regenerate it: `node bin/cli.mjs init examples/monorepo --force --yes`, then restore the hand-filled `AGENTS.md` project paragraph and `docs/inventory.md` tables.
- Scripts under `template/scripts/` have no tokens and are tested directly by `test/harness.test.mjs`; keep them Prettier-formatted (the example's `format:check` reads them) and under the example's lint rules.
- Before a PR: `npm test`, `node bin/cli.mjs doctor examples/monorepo` and `bash scripts/smoke-install.sh verify:fast` (CI runs the full `verify`, with DynamoDB Local and Playwright).
