import { randomUUID } from "node:crypto";
import type { CreateTaskInput, Task, UpdateTaskInput } from "@taskboard/shared";
import * as repo from "../db/tasks";
import { getProject } from "./projects";

export async function createTask(
  projectId: string,
  input: CreateTaskInput,
  now = new Date(),
): Promise<Task> {
  await getProject(projectId);
  const ts = now.toISOString();
  const task: Task = { id: randomUUID(), projectId, ...input, createdAt: ts, updatedAt: ts };
  await repo.putTask(task);
  return task;
}

export async function listTasks(projectId: string): Promise<Task[]> {
  await getProject(projectId);
  return repo.listTasks(projectId);
}

export function updateTask(
  projectId: string,
  taskId: string,
  input: UpdateTaskInput,
  now = new Date(),
) {
  return repo.updateTask(projectId, taskId, { ...input, updatedAt: now.toISOString() });
}
