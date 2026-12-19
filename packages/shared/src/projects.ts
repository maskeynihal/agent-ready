import type { Project } from "./schemas";

/** True while a project is archived. */
export function isArchived(project: Pick<Project, "archivedAt">): boolean {
  return project.archivedAt !== undefined;
}
