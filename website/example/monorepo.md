# The example monorepo

[`examples/monorepo`](https://github.com/maskeynihal/agent-ready/tree/main/examples/monorepo) is a small bookmarks app set up with agent-ready. People save links under a tag and see each tag's links, newest first.

It shows two things: what the kit looks like in a real repo, and a monorepo whose web app and API [deploy separately](/example/deploy).

## Layout

```text
apps/
  web/                React + Vite                      -> Vercel
  api/                Hono API on Node                  -> AWS Lambda + API Gateway
    src/main.ts       runs it locally
    src/lambda.ts     runs it on Lambda
    template.yaml     AWS SAM: the function, the HTTP API and the DynamoDB table
packages/
  shared/             zod schemas and types used by both web and api
e2e/                  Playwright journeys
test/dynamodb/        DynamoDB Local for integration tests
.github/workflows/
  ci.yml, guard.yml   from the kit
  factory.yml         the optional software factory, switched off
  deploy-api.yml      deploys only the API
```

## How the pieces fit

- **One contract.** `packages/shared` defines a bookmark and a new bookmark with zod. The API validates requests with it; the web app parses responses with it. Change the shape once and both sides are checked.
- **The API runs anywhere.** `src/app.ts` builds a Hono app from its dependencies. `src/main.ts` serves it on port 3000 against DynamoDB Local; `src/lambda.ts` wraps it with `@hono/aws-lambda`. Tests call `app.request()` with a fake repository.
- **Data access in one place.** `src/db/table.ts` is the table definition, `keys.ts` builds every key, and `bookmarks.ts` is the only code that talks to DynamoDB. Lint and dependency rules enforce it.
- **Config checked at start-up.** `src/config.ts` parses every environment variable with zod.

## Tests

| Layer       | Where                                   | What it shows                                        |
| ----------- | --------------------------------------- | ---------------------------------------------------- |
| Unit        | `packages/shared/src/*.test.ts`, `apps/api/src/**/*.test.ts` | validation, services, routes, CORS                   |
| React       | `apps/web/src/App.test.tsx`             | adding a bookmark, showing the API's reasons for a rejection |
| Integration | `apps/api/src/db/bookmarks.int.test.ts` | round trip and tag listing against DynamoDB Local    |
| End-to-end  | `e2e/bookmarks.spec.ts`                 | saving a bookmark and seeing it; seeing why one was rejected |

## Run it

Needs Node 22 and Docker.

```bash
cd examples/monorepo
npm install
npm run dev:db     # DynamoDB Local on :8000
npm run dev:api    # API on :3000
npm run dev:web    # web app on :5173
npm run verify     # every check
```

## How it was made

1. A plain npm workspace: `apps/web`, `apps/api`, `packages/shared`, no tooling.
2. `npx github:maskeynihal/agent-ready init --with factory`.
3. The project paragraph in `AGENTS.md` and the tables in `docs/inventory.md` filled in by hand.

It is also how agent-ready is tested: CI strips everything the installer added, installs again on the plain monorepo that's left, and runs the full `verify`.
