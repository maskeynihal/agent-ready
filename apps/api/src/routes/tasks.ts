import { CreateTaskInput, UpdateTaskInput } from "@taskboard/shared";
import { Router, type Request, type Response } from "express";
import { validateBody } from "../lib/validate";
import * as tasks from "../services/tasks";

// A type alias (not an interface) so it stays assignable to Express's ParamsDictionary.
type Params = Pick<Record<string, string>, "projectId" | "taskId">;

export const tasksRouter = Router({ mergeParams: true });

tasksRouter.get("/", async (req: Request<Params>, res: Response) => {
  res.json(await tasks.listTasks(req.params.projectId));
});

tasksRouter.post(
  "/",
  validateBody(CreateTaskInput),
  async (req: Request<Params>, res: Response) => {
    res.status(201).json(await tasks.createTask(req.params.projectId, req.body));
  },
);

tasksRouter.patch(
  "/:taskId",
  validateBody(UpdateTaskInput),
  async (req: Request<Params>, res: Response) => {
    res.json(await tasks.updateTask(req.params.projectId, req.params.taskId, req.body));
  },
);
