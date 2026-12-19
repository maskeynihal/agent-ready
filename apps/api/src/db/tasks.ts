import { PutCommand, QueryCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import type { Task, UpdateTaskInput } from "@taskboard/shared";
import { db, TABLE } from "./client";
import { keys, stripKeys } from "./keys";
import { buildUpdate } from "./update-expression";

export async function putTask(task: Task): Promise<void> {
  await db.send(
    new PutCommand({
      TableName: TABLE,
      Item: { ...keys.task(task.projectId, task.id), type: "Task", ...task },
    }),
  );
}

export async function listTasks(projectId: string): Promise<Task[]> {
  const res = await db.send(
    new QueryCommand({
      TableName: TABLE,
      KeyConditionExpression: "PK = :pk AND begins_with(SK, :sk)",
      ExpressionAttributeValues: { ":pk": keys.project(projectId).PK, ":sk": keys.taskPrefix },
    }),
  );
  return (res.Items ?? []).map((i) => stripKeys(i) as Task);
}

export async function updateTask(
  projectId: string,
  taskId: string,
  input: UpdateTaskInput & { updatedAt: string },
): Promise<Task> {
  const res = await db.send(
    new UpdateCommand({
      TableName: TABLE,
      Key: keys.task(projectId, taskId),
      ...buildUpdate(input),
      ConditionExpression: "attribute_exists(PK)",
      ReturnValues: "ALL_NEW",
    }),
  );
  return stripKeys(res.Attributes!) as Task;
}
