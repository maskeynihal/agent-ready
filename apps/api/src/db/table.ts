import type { CreateTableCommandInput } from "@aws-sdk/client-dynamodb";

// Access patterns (keys are built in ./keys.ts):
// - Get a project:                    PK = PROJECT#<id>, SK = META
// - List projects, newest first:      GSI1PK = PROJECTS, sorted by GSI1SK (createdAt), descending.
//                                     Archived projects (archivedAt set) are dropped with a
//                                     FilterExpression unless asked for.
// - List a project's tasks:           PK = PROJECT#<id>, SK begins_with TASK#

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
