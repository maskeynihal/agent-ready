// Local development server. On AWS the same app runs from src/lambda.ts.
import { serve } from "@hono/node-server";
import { createApp } from "./app.js";
import { loadConfig } from "./config.js";
import { bookmarkRepo } from "./db/bookmarks.js";
import { createDocClient, ensureLocalTable } from "./db/client.js";
import { logger } from "./lib/logger.js";

const config = loadConfig();
// Locally, always DynamoDB Local (`npm run dev:db` starts it on :8000).
const doc = createDocClient(config.DYNAMODB_ENDPOINT ?? "http://localhost:8000");
await ensureLocalTable(doc, config.TABLE_NAME);

const app = createApp({ repo: bookmarkRepo(doc, config.TABLE_NAME), webOrigin: config.WEB_ORIGIN });
serve({ fetch: app.fetch, port: config.PORT }, (info) => {
  logger.info("API listening", { port: info.port });
});
