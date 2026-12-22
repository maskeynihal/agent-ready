# Contributing

```bash
git clone https://github.com/maskeynihal/agent-ready
cd agent-ready
npm test                                     # installer tests (node:test, no install needed)
bash scripts/smoke-install.sh verify:fast    # install into a stripped copy of the example and check it
```

## How it's put together

- `bin/cli.mjs` reads the options; `lib/install.mjs` makes the plan and applies it; `lib/modules.mjs` lists each part's files, scripts and dev dependencies.
- `template/` holds the files that get copied. Tokens such as `__API_DIR__`, `__WEB_DIR__`, `__RUN__` and `__INSTALL_CI__` are filled in at install time. Lines between `# @if <part>` and `# @endif` (or `//`) are kept only when that part or package manager is chosen. `# @if script-<name>` keeps lines only when the repo will have that script.
- The CLI has no dependencies, so it runs from `npx github:...` with nothing to install.
- `examples/monorepo` is the installer's real output plus an app. After changing `template/`, regenerate it with `node bin/cli.mjs init examples/monorepo --force --yes --with factory`, then restore the example's own parts: the `AGENTS.md` project section and "Ask before" line, `docs/inventory.md`, the coverage numbers in `vitest.config.ts` and `package-lock.json`.

## CI

On every push and pull request:

1. installer tests on Node 20, 22 and 24;
2. `verify` on the example, with DynamoDB Local and Playwright, and a build of both apps;
3. the smoke test: strip the kit from the example, install it again, run `verify`.

## This site

```bash
cd website
npm install
npm run dev
```

It's built with [VitePress](https://vitepress.dev). Pages are Markdown files in `website/`.
