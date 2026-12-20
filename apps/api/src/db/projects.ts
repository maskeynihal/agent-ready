import { GetCommand, PutCommand, QueryCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import type { Project, UpdateProjectInput } from "@taskboard/shared";
import { db, TABLE } from "./client";
import { keys, stripKeys } from "./keys";
import { buildUpdate } from "./update-expression";

export async function putProject(project: Project): Promise<void> {
  await db.send(
    new PutCommand({
      TableName: TABLE,
      Item: {
        ...keys.project(project.id),
        ...keys.projectList(project.createdAt),
        type: "Project",
        ...project,
      },
      ConditionExpression: "attribute_not_exists(PK)",
    }),
  );
}

export async function getProject(id: string): Promise<Project | undefined> {
  const res = await db.send(new GetCommand({ TableName: TABLE, Key: keys.project(id) }));
  return res.Item ? (stripKeys(res.Item) as Project) : undefined;
}

/** Newest first. Archived projects (with an archivedAt) are left out unless includeArchived. */
export async function listProjects({ includeArchived = false } = {}): Promise<Project[]> {
  const res = await db.send(
    new QueryCommand({
      TableName: TABLE,
      IndexName: "GSI1",
      KeyConditionExpression: "GSI1PK = :pk",
      ExpressionAttributeValues: { ":pk": "PROJECTS" },
      ...(includeArchived ? {} : { FilterExpression: "attribute_not_exists(archivedAt)" }),
      ScanIndexForward: false,
    }),
  );
  return (res.Items ?? []).map((i) => stripKeys(i) as Project);
}

export async function updateProject(
  id: string,
  input: UpdateProjectInput & { updatedAt: string },
): Promise<Project> {
  const res = await db.send(
    new UpdateCommand({
      TableName: TABLE,
      Key: keys.project(id),
      ...buildUpdate(input),
      ConditionExpression: "attribute_exists(PK)",
      ReturnValues: "ALL_NEW",
    }),
  );
  return stripKeys(res.Attributes!) as Project;
}

/**
 * Archives (archivedAt set) or unarchives (archivedAt undefined: the attribute is removed)
 * a project, and sets updatedAt. Fails with ConditionalCheckFailedException if it doesn't exist.
 */
export async function setProjectArchivedAt(
  id: string,
  archivedAt: string | undefined,
  updatedAt: string,
): Promise<Project> {
  const res = await db.send(
    new UpdateCommand({
      TableName: TABLE,
      Key: keys.project(id),
      ...(archivedAt
        ? {
            UpdateExpression: "SET archivedAt = :archivedAt, updatedAt = :updatedAt",
            ExpressionAttributeValues: { ":archivedAt": archivedAt, ":updatedAt": updatedAt },
          }
        : {
            UpdateExpression: "SET updatedAt = :updatedAt REMOVE archivedAt",
            ExpressionAttributeValues: { ":updatedAt": updatedAt },
          }),
      ConditionExpression: "attribute_exists(PK)",
      ReturnValues: "ALL_NEW",
    }),
  );
  if (!res.Attributes) throw new Error(`setProjectArchivedAt: no item returned for ${id}`);
  return stripKeys(res.Attributes) as Project;
}
