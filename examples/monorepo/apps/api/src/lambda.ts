// AWS Lambda entry point (API Gateway HTTP API). Built by `npm run build`
// into dist/lambda.mjs and deployed with apps/api/template.yaml.
import { handle } from "@hono/aws-lambda";
import { createApp } from "./app.js";
import { loadConfig } from "./config.js";
import { bookmarkRepo } from "./db/bookmarks.js";
import { createDocClient } from "./db/client.js";

const config = loadConfig();
const doc = createDocClient(config.DYNAMODB_ENDPOINT);

export const handler = handle(
  createApp({ repo: bookmarkRepo(doc, config.TABLE_NAME), webOrigin: config.WEB_ORIGIN }),
);
