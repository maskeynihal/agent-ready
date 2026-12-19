// Single-table keys. Every item has PK/SK; projects are also listed through GSI1.
export const keys = {
  project: (projectId: string) => ({ PK: `PROJECT#${projectId}`, SK: "META" }),
  projectList: (createdAt: string) => ({ GSI1PK: "PROJECTS", GSI1SK: createdAt }),
  task: (projectId: string, taskId: string) => ({
    PK: `PROJECT#${projectId}`,
    SK: `TASK#${taskId}`,
  }),
  taskPrefix: "TASK#",
};

/** Removes the key attributes from a stored item. */
export function stripKeys<T extends Record<string, unknown>>(item: T) {
  const { PK, SK, GSI1PK, GSI1SK, type, ...rest } = item;
  return rest;
}
