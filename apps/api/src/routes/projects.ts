import { CreateProjectInput, UpdateProjectInput } from "@taskboard/shared";
import { Router } from "express";
import { validateBody } from "../lib/validate";
import * as projects from "../services/projects";

export const projectsRouter = Router();

projectsRouter.get("/", async (_req, res) => {
  res.json(await projects.listProjects());
});

projectsRouter.post("/", validateBody(CreateProjectInput), async (req, res) => {
  res.status(201).json(await projects.createProject(req.body));
});

projectsRouter.get("/:id", async (req, res) => {
  res.json(await projects.getProject(req.params.id as string));
});

projectsRouter.patch("/:id", validateBody(UpdateProjectInput), async (req, res) => {
  res.json(await projects.updateProject(req.params.id as string, req.body));
});
