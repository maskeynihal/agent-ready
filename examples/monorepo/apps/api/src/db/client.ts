import {
  CreateTableCommand,
  DynamoDBClient,
  ResourceInUseException,
} from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { tableDefinition } from "./table.js";

/** A document client for AWS, or for DynamoDB Local when an endpoint is given. */
export function createDocClient(endpoint?: string): DynamoDBDocumentClient {
  const client = endpoint
    ? new DynamoDBClient({
        endpoint,
        region: "local",
        credentials: { accessKeyId: "local", secretAccessKey: "local" },
      })
    : new DynamoDBClient({});
  return DynamoDBDocumentClient.from(client, { marshallOptions: { removeUndefinedValues: true } });
}

/** Local development only: create the table if it doesn't exist yet. */
export async function ensureLocalTable(
  doc: DynamoDBDocumentClient,
  tableName: string,
): Promise<void> {
  try {
    await doc.send(new CreateTableCommand({ ...tableDefinition, TableName: tableName }));
  } catch (err) {
    if (!(err instanceof ResourceInUseException)) throw err;
  }
}
