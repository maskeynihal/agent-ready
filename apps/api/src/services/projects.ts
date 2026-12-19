import { randomUUID } from "node:crypto";
import {
  isArchived,
  type CreateProjectInput,
  type ListProjectsQuery,
  type Project,
  type UpdateProjectInput,
} from "@taskboard/shared";
import * as repo from "../db/projects";
import { NotFoundError } from "../lib/errors";

export async function createProject(input: CreateProjectInput, now = new Date()): Promise<Project> {
  const ts = now.toISOString();
  const project: Project = { id: randomUUID(), ...input, createdAt: ts, updatedAt: ts };
  await repo.putProject(project);
  return project;
}

export async function getProject(id: string): Promise<Project> {
  const project = await repo.getProject(id);
  if (!project) throw new NotFoundError("Project");
  return project;
}

export function listProjects({ includeArchived = false }: Partial<ListProjectsQuery> = {}): Promise<
  Project[]
> {
  return repo.listProjects({ includeArchived });
}

export async function updateProject(
  id: string,
  input: UpdateProjectInput,
  now = new Date(),
): Promise<Project> {
  await getProject(id);
  return repo.updateProject(id, { ...input, updatedAt: now.toISOString() });
}

/** Archives a project. Archiving an archived project changes nothing. */
export async function archiveProject(id: string, now = new Date()): Promise<Project> {
  const project = await getProject(id);
  if (isArchived(project)) return project;
  const ts = now.toISOString();
  return repo.archiveProject(id, { archivedAt: ts, updatedAt: ts });
}

/** Unarchives a project. Unarchiving an active project changes nothing. */
export async function unarchiveProject(id: string, now = new Date()): Promise<Project> {
  const project = await getProject(id);
  if (!isArchived(project)) return project;
  return repo.unarchiveProject(id, { updatedAt: now.toISOString() });
}
