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

export function listProjects(options: { includeArchived?: boolean } = {}): Promise<Project[]> {
  return repo.listProjects(options);
}

export async function updateProject(
  id: string,
  input: UpdateProjectInput,
  now = new Date(),
): Promise<Project> {
  await getProject(id);
  return repo.updateProject(id, { ...input, updatedAt: now.toISOString() });
}

/** Hides the project from the default list. Archiving an archived project changes nothing. */
export async function archiveProject(id: string, now = new Date()): Promise<Project> {
  const project = await getProject(id);
  if (project.archivedAt) return project;
  const ts = now.toISOString();
  return repo.setProjectArchivedAt(id, ts, ts);
}

/** Brings an archived project back to the default list. Unarchiving an active one changes nothing. */
export async function unarchiveProject(id: string, now = new Date()): Promise<Project> {
  const project = await getProject(id);
  if (!project.archivedAt) return project;
  return repo.setProjectArchivedAt(id, undefined, now.toISOString());
}
