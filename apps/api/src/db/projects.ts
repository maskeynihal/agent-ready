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

/** Newest first. Archived projects are left out unless includeArchived is set. */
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

/** Marks a project archived. */
export async function archiveProject(
  id: string,
  { archivedAt, updatedAt }: { archivedAt: string; updatedAt: string },
): Promise<Project> {
  const res = await db.send(
    new UpdateCommand({
      TableName: TABLE,
      Key: keys.project(id),
      UpdateExpression: "SET archivedAt = :archivedAt, updatedAt = :updatedAt",
      ExpressionAttributeValues: { ":archivedAt": archivedAt, ":updatedAt": updatedAt },
      ConditionExpression: "attribute_exists(PK)",
      ReturnValues: "ALL_NEW",
    }),
  );
  return stripKeys(res.Attributes!) as Project;
}

/** Makes an archived project active again. */
export async function unarchiveProject(
  id: string,
  { updatedAt }: { updatedAt: string },
): Promise<Project> {
  const res = await db.send(
    new UpdateCommand({
      TableName: TABLE,
      Key: keys.project(id),
      UpdateExpression: "SET updatedAt = :updatedAt REMOVE archivedAt",
      ExpressionAttributeValues: { ":updatedAt": updatedAt },
      ConditionExpression: "attribute_exists(PK)",
      ReturnValues: "ALL_NEW",
    }),
  );
  return stripKeys(res.Attributes!) as Project;
}
