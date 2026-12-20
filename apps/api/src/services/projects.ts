import { randomUUID } from "node:crypto";
import type { CreateProjectInput, Project, UpdateProjectInput } from "@taskboard/shared";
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

/** Active projects, newest first; archived ones too when includeArchived is set. */
export function listProjects({ includeArchived = false } = {}): Promise<Project[]> {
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

/** Archives a project. Archiving an archived project changes nothing and keeps its archivedAt. */
export async function archiveProject(id: string, now = new Date()): Promise<Project> {
  const project = await getProject(id);
  if (project.archivedAt) return project;
  const ts = now.toISOString();
  return repo.setProjectArchived(id, ts, ts);
}

/** Unarchives a project. Unarchiving an active project changes nothing. */
export async function unarchiveProject(id: string, now = new Date()): Promise<Project> {
  const project = await getProject(id);
  if (!project.archivedAt) return project;
  return repo.setProjectArchived(id, undefined, now.toISOString());
}
