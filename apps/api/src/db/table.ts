import type { CreateTableCommandInput } from "@aws-sdk/client-dynamodb";

// Access patterns (keys are built in ./keys.ts):
// - Get a project:                PK = PROJECT#<id>, SK = META
// - List projects, newest first:  GSI1 where GSI1PK = PROJECTS, sorted by GSI1SK (createdAt), descending.
//   Active only: the same query with FilterExpression attribute_not_exists(archivedAt).
// - List a project's tasks:       PK = PROJECT#<id>, SK begins_with TASK#

export function tableDefinition(TableName: string): CreateTableCommandInput {
  return {
    TableName,
    BillingMode: "PAY_PER_REQUEST",
    AttributeDefinitions: [
      { AttributeName: "PK", AttributeType: "S" },
      { AttributeName: "SK", AttributeType: "S" },
      { AttributeName: "GSI1PK", AttributeType: "S" },
      { AttributeName: "GSI1SK", AttributeType: "S" },
    ],
    KeySchema: [
      { AttributeName: "PK", KeyType: "HASH" },
      { AttributeName: "SK", KeyType: "RANGE" },
    ],
    GlobalSecondaryIndexes: [
      {
        IndexName: "GSI1",
        KeySchema: [
          { AttributeName: "GSI1PK", KeyType: "HASH" },
          { AttributeName: "GSI1SK", KeyType: "RANGE" },
        ],
        Projection: { ProjectionType: "ALL" },
      },
    ],
  };
}
