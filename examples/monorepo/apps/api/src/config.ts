// Every environment variable the API reads, checked once at start-up.
import { z } from "zod";

const envSchema = z.object({
  TABLE_NAME: z.string().min(1).default("bookmarks"),
  // Set for DynamoDB Local (docker compose or tests). Unset in AWS.
  DYNAMODB_ENDPOINT: z.url().optional(),
  // The web app's origin, allowed by CORS when the two are deployed apart.
  WEB_ORIGIN: z.string().default("http://localhost:5173"),
  PORT: z.coerce.number().int().positive().default(3000),
});

export type Config = z.infer<typeof envSchema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  return envSchema.parse(env);
}
