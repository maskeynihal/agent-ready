import cors from "cors";
import express from "express";
import { config } from "./config";
import { errorHandler } from "./lib/errors";
import { projectsRouter } from "./routes/projects";
import { tasksRouter } from "./routes/tasks";

export function createApp() {
  const app = express();
  app.use(cors({ origin: config.corsOrigin }));
  app.use(express.json());
  app.get("/health", (_req, res) => {
    res.json({ ok: true });
  });
  app.use("/projects", projectsRouter);
  app.use("/projects/:projectId/tasks", tasksRouter);
  app.use(errorHandler);
  return app;
}
