import { CreateProjectInput, ListProjectsQuery, UpdateProjectInput } from "@taskboard/shared";
import { Router } from "express";
import { validateBody, validateQuery } from "../lib/validate";
import * as projects from "../services/projects";

export const projectsRouter = Router();

projectsRouter.get("/", validateQuery(ListProjectsQuery), async (_req, res) => {
  const query = res.locals.query as ListProjectsQuery;
  res.json(await projects.listProjects({ includeArchived: query.includeArchived }));
});

projectsRouter.post("/", validateBody(CreateProjectInput), async (req, res) => {
  res.status(201).json(await projects.createProject(req.body));
});

projectsRouter.get("/:id", async (req, res) => {
  res.json(await projects.getProject(req.params.id));
});

projectsRouter.patch("/:id", validateBody(UpdateProjectInput), async (req, res) => {
  res.json(await projects.updateProject(req.params.id as string, req.body));
});

projectsRouter.post("/:id/archive", async (req, res) => {
  res.json(await projects.archiveProject(req.params.id));
});

projectsRouter.post("/:id/unarchive", async (req, res) => {
  res.json(await projects.unarchiveProject(req.params.id));
});
