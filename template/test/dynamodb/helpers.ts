// Each test file gets its own table, created from the app's real table definition,
// so tests can run in parallel and never see each other's data.
import { randomUUID } from "node:crypto";
import { DynamoDBClient, CreateTableCommand, DeleteTableCommand } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, BatchWriteCommand } from "@aws-sdk/lib-dynamodb";
import { inject } from "vitest";
import { tableDefinition } from "../../__API_DIR__/src/db/table.js";

declare module "vitest" {
  export interface ProvidedContext {
    dynamoEndpoint: string;
  }
}

export interface TestTable {
  tableName: string;
  doc: DynamoDBDocumentClient;
  seed: (items: Record<string, unknown>[]) => Promise<void>;
  drop: () => Promise<void>;
}

export async function createTestTable(): Promise<TestTable> {
  const client = new DynamoDBClient({
    endpoint: inject("dynamoEndpoint"),
    region: "local",
    credentials: { accessKeyId: "local", secretAccessKey: "local" },
  });
  const doc = DynamoDBDocumentClient.from(client);
  const tableName = `test-${randomUUID()}`;
  await client.send(new CreateTableCommand({ ...tableDefinition, TableName: tableName }));

  return {
    tableName,
    doc,
    seed: async (items) => {
      for (let i = 0; i < items.length; i += 25) {
        const batch = items.slice(i, i + 25).map((Item) => ({ PutRequest: { Item } }));
        await doc.send(new BatchWriteCommand({ RequestItems: { [tableName]: batch } }));
      }
    },
    drop: async () => {
      await client.send(new DeleteTableCommand({ TableName: tableName }));
      client.destroy();
    },
  };
}
