import { GetCommand, PutCommand, QueryCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { Project, type UpdateProjectInput } from "@taskboard/shared";
import { NotFoundError } from "../lib/errors";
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

/**
 * Newest first. Archived projects are left out unless includeArchived is set.
 * Follows LastEvaluatedKey, because the archived filter runs after DynamoDB's page limit.
 */
export async function listProjects({
  includeArchived,
}: {
  includeArchived: boolean;
}): Promise<Project[]> {
  const projects: Project[] = [];
  let startKey: Record<string, unknown> | undefined;
  do {
    const res = await db.send(
      new QueryCommand({
        TableName: TABLE,
        IndexName: "GSI1",
        KeyConditionExpression: "GSI1PK = :pk",
        ...(includeArchived ? {} : { FilterExpression: "attribute_not_exists(archivedAt)" }),
        ExpressionAttributeValues: { ":pk": "PROJECTS" },
        ScanIndexForward: false,
        ExclusiveStartKey: startKey,
      }),
    );
    for (const item of res.Items ?? []) projects.push(Project.parse(stripKeys(item)));
    startKey = res.LastEvaluatedKey;
  } while (startKey);
  return projects;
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
 * Archives a project (archivedAt set) or unarchives it (archivedAt undefined, attribute removed).
 * Fails with ConditionalCheckFailedException when the project does not exist.
 */
export async function setProjectArchived(
  id: string,
  archivedAt: string | undefined,
  updatedAt: string,
): Promise<Project> {
  const res = await db.send(
    new UpdateCommand({
      TableName: TABLE,
      Key: keys.project(id),
      UpdateExpression: archivedAt
        ? "SET archivedAt = :archivedAt, updatedAt = :updatedAt"
        : "SET updatedAt = :updatedAt REMOVE archivedAt",
      ExpressionAttributeValues: {
        ":updatedAt": updatedAt,
        ...(archivedAt ? { ":archivedAt": archivedAt } : {}),
      },
      ConditionExpression: "attribute_exists(PK)",
      ReturnValues: "ALL_NEW",
    }),
  );
  if (!res.Attributes) throw new NotFoundError("Project");
  return Project.parse(stripKeys(res.Attributes));
}
