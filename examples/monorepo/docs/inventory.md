# Inventory: use these before writing anything new

Agents and people: check this list and search the repo before adding a helper or a dependency.
Add a line whenever you add something reusable. Keep entries to one line.

## Libraries we use (and what they replace)

| Need                   | Use                                      | Not                          |
| ---------------------- | ---------------------------------------- | ---------------------------- |
| Validation and parsing | `zod`                                    | hand-written type guards     |
| DynamoDB               | `@aws-sdk/lib-dynamodb` (DocumentClient) | manual marshalling           |
| HTTP API               | `hono` (`app.request()` in tests)        | Express, hand-rolled routing |
| Lambda adapter         | `@hono/aws-lambda`                       | hand-written event mapping   |
| IDs                    | `crypto.randomUUID()`                    | custom ID generators         |

## Helpers already in the repo

| Need                             | Where                                 |
| -------------------------------- | ------------------------------------- |
| Request and data contracts       | `packages/shared/src/`                |
| Env vars, checked at start-up    | `apps/api/src/config.ts`              |
| Typed errors                     | `apps/api/src/lib/errors.ts`          |
| Logger                           | `apps/api/src/lib/logger.ts`          |
| DynamoDB keys                    | `apps/api/src/db/keys.ts`             |
| Table definition                 | `apps/api/src/db/table.ts`            |
| API client (web)                 | `apps/web/src/api/client.ts`          |
| Effects and timers (web)         | a named hook in `apps/web/src/hooks/` |
| Test table for integration tests | `test/dynamodb/helpers.ts`            |
