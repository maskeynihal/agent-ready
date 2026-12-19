// The HTTP API, independent of where it runs: src/main.ts serves it locally,
// src/lambda.ts runs it on AWS Lambda behind API Gateway.
import { Hono } from "hono";
import { cors } from "hono/cors";
import type { BookmarkRepo } from "./db/bookmarks.js";
import { ValidationError } from "./lib/errors.js";
import { logger } from "./lib/logger.js";
import { addBookmark, listBookmarks } from "./services/bookmarks.js";

export interface AppDeps {
  repo: Pick<BookmarkRepo, "put" | "listByTag">;
  webOrigin: string;
}

export function createApp({ repo, webOrigin }: AppDeps) {
  const app = new Hono();
  app.use("/api/*", cors({ origin: webOrigin }));

  app.get("/health", (c) => c.json({ ok: true }));

  app.get("/api/bookmarks", async (c) =>
    c.json(await listBookmarks(repo, c.req.query("tag") ?? "")),
  );

  app.post("/api/bookmarks", async (c) => {
    const body: unknown = await c.req.json().catch(() => null);
    return c.json(await addBookmark(repo, body), 201);
  });

  app.onError((err, c) => {
    if (err instanceof ValidationError) return c.json({ errors: err.issues }, 400);
    logger.error("Unhandled error", { path: c.req.path, error: String(err) });
    return c.json({ errors: ["Something went wrong"] }, 500);
  });

  return app;
}
