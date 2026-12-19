# Deploying web and API separately

The example's two apps ship on their own schedules and to different places: the web app to Vercel, the API to AWS Lambda behind API Gateway, with DynamoDB. A change to one doesn't redeploy the other.

Nothing deploys until you set it up. Deploy the API first, because the web app needs its address.

## API: AWS Lambda, API Gateway and DynamoDB

The API is bundled into one file and deployed with [AWS SAM](https://docs.aws.amazon.com/serverless-application-model/).

`apps/api/template.yaml` defines:

- the DynamoDB table, with the same keys and index as `src/db/table.ts`, on-demand billing and point-in-time recovery;
- one Lambda function (Node 22, arm64) running `dist/lambda.mjs`, with read and write access to that table only;
- an HTTP API that sends every path to the function;
- a `WebOrigin` parameter, passed to the API for CORS, and an `ApiUrl` output.

### From your machine

With the AWS SAM CLI and AWS credentials:

```bash
npm run build -w apps/api
sam deploy --template-file apps/api/template.yaml --guided
```

### From GitHub Actions

`.github/workflows/deploy-api.yml` deploys when `apps/api/**`, `packages/shared/**` or the lockfile change on `main`, or when you run it by hand. It signs in to AWS with OpenID Connect, so no AWS keys are stored in GitHub. It's off until you set these repository variables:

| Variable              | Value                                                         |
| --------------------- | ------------------------------------------------------------- |
| `DEPLOY_API`          | `true`                                                        |
| `AWS_DEPLOY_ROLE_ARN` | an IAM role that trusts GitHub's OIDC provider for your repo  |
| `AWS_REGION`          | e.g. `eu-west-1`                                              |
| `WEB_ORIGIN`          | the web app's address, e.g. `https://bookmarks.example.com`   |

## Web: Vercel

1. Import the repository in Vercel and set **Root Directory** to `apps/web`.
2. Add the environment variable `VITE_API_URL` with the API's `ApiUrl`.
3. Deploy.

`apps/web/vercel.json` sets the Vite build and a build-skip check: Vercel skips a build when a commit changes neither `apps/web`, `packages/shared` nor the lockfile. API-only changes don't redeploy the web app.

Locally there's no `VITE_API_URL`: Vite proxies `/api` to the API on port 3000.

## Why split them

- Each half deploys only when it changes, so deploys are smaller and quicker.
- The front end is static files on a CDN; the API scales on its own and costs nothing when idle.
- The shared package keeps them in step: a contract change shows up as a type error on both sides before anything ships.
