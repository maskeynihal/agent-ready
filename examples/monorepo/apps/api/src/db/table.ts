// Single table. Access patterns:
// 1. Get a bookmark by id:            PK = BOOKMARK#<id>, SK = META
// 2. List a tag's bookmarks, newest first: GSI1PK = TAG#<tag>, GSI1SK = CREATED#<iso date>
// The same shape is declared for AWS in apps/api/template.yaml. Change both together.
import type { CreateTableCommandInput } from "@aws-sdk/client-dynamodb";

export const tableDefinition = {
  TableName: "bookmarks",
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
} satisfies CreateTableCommandInput;
