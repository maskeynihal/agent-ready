import { CreateTableCommand, DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { config } from "../src/config";
import { tableDefinition } from "../src/db/table";

const client = new DynamoDBClient({ region: config.region, endpoint: config.dynamoEndpoint });
await client.send(new CreateTableCommand(tableDefinition(config.tableName)));
console.log(`Created table ${config.tableName}`);
