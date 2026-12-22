# Files and scripts

## Scripts added to `package.json`

| Script         | Runs                                                           | Part      |
| -------------- | -------------------------------------------------------------- | --------- |
| `typecheck`    | `tsc -p` for the API, web, each `packages/*` with a tsconfig, and the root | `quality` |
| `lint`         | `eslint . --max-warnings=0`                                    | `quality` |
| `lint:fix`     | `eslint . --fix`                                               | `quality` |
| `format`       | `prettier --write .`                                           | `quality` |
| `format:check` | `prettier --check .`                                           | `quality` |
| `test`         | `vitest run --project unit --project web`                      | `tests`   |
| `test:watch`   | `vitest --project unit --project web`                          | `tests`   |
| `test:cov`     | `vitest run --coverage`                                        | `tests`   |
| `test:int`     | `vitest run --project integration`                             | `dynamodb` |
| `test:e2e`     | `playwright test`                                              | `e2e`     |
| `lint:deps`    | `depcruise <source folders> --config .dependency-cruiser.cjs --output-type err-long` | `guards`  |
| `knip`         | `knip`                                                         | `guards`  |
| `dup`          | `jscpd`                                                        | `guards`  |
| `blast-radius` | `bash scripts/blast-radius.sh`                                 | `guards`  |
| `guard`        | `node scripts/guard.mjs`: fails if the branch weakened a check  | `guards`  |
| `agent-eval`   | `node scripts/agent-eval.mjs`: measure a change to the agent setup | `evals` |
| `factory`      | `node scripts/factory.mjs`: build an approved task into a draft pull request | `factory` |
| `verify:fast`  | `typecheck`, `lint`, `test`, `guard`                           | all       |
| `verify`       | `verify:fast`, `format:check`, `lint:deps`, `test:int`, `knip`, `dup`, `test:e2e` | all |
| `dev:api`, `dev:web` | each workspace's `dev` script, when the API and web app are workspaces that have one | `e2e` |

`verify:fast` and `verify` include only the scripts of the parts you installed. If you install only agent files, they are built from the check scripts you already have; a `test` script that is plain `vitest` gets `--run` so it ends.

## Dev dependencies

| Part       | Adds                                                                                                                          |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `quality`  | `typescript` (6.0), `eslint`, `@eslint/js`, `typescript-eslint`, `eslint-plugin-react-hooks`, `eslint-plugin-sonarjs`, `eslint-config-prettier`, `globals`, `prettier`, `@types/node` |
| `tests`    | `vitest`, `@vitest/coverage-v8`, `@vitejs/plugin-react`, `jsdom`, `@testing-library/react`, `@testing-library/jest-dom`      |
| `dynamodb` | `testcontainers`, `@aws-sdk/client-dynamodb`, `@aws-sdk/lib-dynamodb`                                                        |
| `e2e`      | `@playwright/test`                                                                                                            |
| `guards`   | `dependency-cruiser`, `knip`, `jscpd`                                                                                         |

Only the ones you don't already have are added.

## Files

The full list is in [what you get](/guide/what-you-get). Paths under your web and API folders (`<web>/tsconfig.json`, `<api>/tsconfig.json`) and every mention of them in rules, configs and scripts use the folders agent-ready found or you gave.
