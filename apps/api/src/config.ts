export const config = {
  port: Number(process.env.PORT ?? 3001),
  tableName: process.env.TABLE_NAME ?? "taskboard",
  region: process.env.AWS_REGION ?? "us-east-1",
  dynamoEndpoint: process.env.DYNAMODB_ENDPOINT,
  corsOrigin: process.env.CORS_ORIGIN ?? "http://localhost:5173",
};
