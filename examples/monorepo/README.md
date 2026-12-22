# Example: a monorepo set up with agent-ready

A small bookmarks app (React + Node + DynamoDB) in an npm workspace. The web app and the
API are deployed separately: the web app to Vercel, the API to AWS Lambda with API Gateway
and DynamoDB. Nothing here deploys anything until you switch it on.

It is also the test bed for the kit: CI strips out everything `agent-ready init` added,
runs the installer again on what's left, and runs every check. So the files you see here
are what the installer gives you, plus the app.

```
apps/
  web/                React + Vite. Deploys to Vercel (vercel.json)
  api/                Hono API. src/main.ts runs it locally, src/lambda.ts on AWS Lambda
    template.yaml     AWS SAM: the Lambda, an HTTP API and the DynamoDB table
packages/
  shared/             zod schemas and types used by both web and api
e2e/                  Playwright journeys
test/dynamodb/        DynamoDB Local for integration tests
.github/workflows/
  ci.yml              checks, tests, e2e, blast radius (from the kit)
  guard.yml           fails a pull request that weakens a check (from the kit)
  factory.yml         builds approved issues into draft pull requests; off (from the kit)
  deploy-api.yml      deploys the API only when apps/api or packages/shared change
AGENTS.md, CLAUDE.md, .cursor/, .claude/, .agents/skills/   the agent setup (from the kit)
```

## Run it locally

Needs Node 22 and Docker.

```bash
npm install
npm run dev:db     # DynamoDB Local on :8000
npm run dev:api    # API on :3000 (creates the table on first start)
npm run dev:web    # web app on :5173, /api is proxied to :3000
```

## Checks

```bash
npm run verify:fast   # typecheck, lint, unit and React tests, guard
npm run verify        # + format, architecture rules, DynamoDB integration tests, dead code, duplication, e2e
```

The first e2e run needs a browser: `npx playwright install chromium`.

## Deploying the two halves separately

Deploy the API first, because the web app needs its URL.

### API: AWS Lambda + DynamoDB (AWS SAM)

From your machine, with the AWS SAM CLI and AWS credentials:

```bash
npm run build -w apps/api      # bundles src/lambda.ts into apps/api/dist/lambda.mjs
sam deploy --template-file apps/api/template.yaml --guided
```

SAM asks for `WebOrigin`, the web app's address, which the API allows through CORS. The
stack's `ApiUrl` output is the API's address.

Or from GitHub Actions with `.github/workflows/deploy-api.yml`. It signs in to AWS with
OpenID Connect (no stored keys) and runs only when `apps/api/**`, `packages/shared/**` or the
lockfile change. Set these repository variables to switch it on:

| Variable              | Value                                                        |
| --------------------- | ------------------------------------------------------------ |
| `DEPLOY_API`          | `true`                                                       |
| `AWS_DEPLOY_ROLE_ARN` | an IAM role that trusts GitHub's OIDC provider for this repo |
| `AWS_REGION`          | e.g. `eu-west-1`                                             |
| `WEB_ORIGIN`          | the web app's address, e.g. `https://bookmarks.example.com`  |

### Web: Vercel

1. Import the repository in Vercel and set **Root Directory** to `apps/web`.
2. Add the environment variable `VITE_API_URL` with the API's address.
3. Deploy. `apps/web/vercel.json` sets the build and skips a build when a commit changes
   neither `apps/web`, `packages/shared` nor the lockfile, so API-only changes don't
   redeploy the web app.

## How this example was made

1. A plain npm workspace: `apps/web`, `apps/api`, `packages/shared`, no tooling.
2. `npx github:maskeynihal/agent-ready init --with factory` from the repo root.
3. The project paragraph in `AGENTS.md` and the lists in `docs/inventory.md` filled in by hand.

`.agent-ready.json` lists every file, script and dev dependency the installer added.
