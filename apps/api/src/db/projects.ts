import {
  GetCommand,
  PutCommand,
  QueryCommand,
  UpdateCommand,
  type UpdateCommandInput,
} from "@aws-sdk/lib-dynamodb";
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

interface ListProjectsOptions {
  /** Archived projects are left out unless this is true. */
  includeArchived?: boolean;
  /** Items read per query page (before the archived filter). Defaults to DynamoDB's 1 MB page. */
  pageSize?: number;
}

/** Newest first. Reads every page, because the archived filter can leave a page empty. */
export async function listProjects({
  includeArchived = false,
  pageSize,
}: ListProjectsOptions = {}): Promise<Project[]> {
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
        Limit: pageSize,
        ExclusiveStartKey: startKey,
      }),
    );
    projects.push(...(res.Items ?? []).map((i) => stripKeys(i) as Project));
    startKey = res.LastEvaluatedKey;
  } while (startKey);
  return projects;
}

export function updateProject(
  id: string,
  input: UpdateProjectInput & { updatedAt: string },
): Promise<Project> {
  return updateExisting(id, buildUpdate(input));
}

export function archiveProject(
  id: string,
  input: { archivedAt: string; updatedAt: string },
): Promise<Project> {
  return updateExisting(id, buildUpdate(input));
}

export function unarchiveProject(id: string, input: { updatedAt: string }): Promise<Project> {
  return updateExisting(id, {
    UpdateExpression: "REMOVE #archivedAt SET #updatedAt = :updatedAt",
    ExpressionAttributeNames: { "#archivedAt": "archivedAt", "#updatedAt": "updatedAt" },
    ExpressionAttributeValues: { ":updatedAt": input.updatedAt },
  });
}

type UpdateParts = Pick<
  UpdateCommandInput,
  "UpdateExpression" | "ExpressionAttributeNames" | "ExpressionAttributeValues"
>;

/** Applies the update to an existing project (fails if it is missing) and returns the result. */
async function updateExisting(id: string, update: UpdateParts): Promise<Project> {
  const res = await db.send(
    new UpdateCommand({
      TableName: TABLE,
      Key: keys.project(id),
      ...update,
      ConditionExpression: "attribute_exists(PK)",
      ReturnValues: "ALL_NEW",
    }),
  );
  if (!res.Attributes) throw new Error(`Update of project ${id} returned no attributes`);
  return stripKeys(res.Attributes) as Project;
}
