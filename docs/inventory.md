# Inventory: use these before writing anything new

Agents and people: check this list and search the repo before adding a helper or a dependency.
Add a line whenever you add something reusable. Keep entries to one line.

## Libraries we use (and what they replace)

| Need                   | Use                                      | Not                               |
| ---------------------- | ---------------------------------------- | --------------------------------- |
| Validation and parsing | `zod` (schemas in `packages/shared`)     | hand-written type guards          |
| DynamoDB               | `@aws-sdk/lib-dynamodb` (DocumentClient) | manual marshalling                |
| HTTP server            | `express` 5                              | other frameworks                  |
| React data loading     | `useAsync` hook (see below)              | `useEffect` + `useState` fetching |
| IDs                    | `crypto.randomUUID()`                    | custom ID generators              |

## Helpers already in the repo

| Need                                  | Where                                         |
| ------------------------------------- | --------------------------------------------- |
| Shared schemas and types              | `packages/shared/src/schemas.ts`              |
| Due-date helpers                      | `packages/shared/src/dates.ts`                |
| Project archived check (`isArchived`) | `packages/shared/src/projects.ts`             |
| Typed HTTP errors + error middleware  | `apps/api/src/lib/errors.ts`                  |
| Body and query validation middleware  | `apps/api/src/lib/validate.ts`                |
| DynamoDB keys                         | `apps/api/src/db/keys.ts`                     |
| DynamoDB update expressions           | `apps/api/src/db/update-expression.ts`        |
| Table definition                      | `apps/api/src/db/table.ts`                    |
| API client (web)                      | `apps/web/src/api/client.ts`                  |
| Data loading hook (web)               | `apps/web/src/hooks/useAsync.ts`              |
| On/off toggle component               | `apps/web/src/components/ui/Switch.tsx`       |
| Error message component               | `apps/web/src/components/ui/ErrorMessage.tsx` |
| Test table for integration tests      | `test/dynamodb/helpers.ts`                    |
