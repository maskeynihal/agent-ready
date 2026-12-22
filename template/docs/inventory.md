# Inventory: use these before writing anything new

Agents and people: check this list and search the repo before adding a helper or a dependency.
Add a line whenever you add something reusable. Keep entries to one line.

## Libraries we use (and what they replace)

| Need                   | Use                                         | Not                                |
| ---------------------- | ------------------------------------------- | ---------------------------------- |
| Validation and parsing | `zod`                                       | hand-written type guards           |
| Dates                  | `date-fns`                                  | `moment`, manual string formatting |
# @if uses-dynamodb
| DynamoDB               | `@aws-sdk/lib-dynamodb` (DocumentClient)    | manual marshalling                 |
# @endif
| HTTP mocking in tests  | `msw`                                       | stubbing `fetch`                   |
| Server state in React  | `<your choice, e.g. @tanstack/react-query>` | `useEffect` + `useState` fetching  |
| Forms                  | `<your choice>`                             | ad hoc form state                  |
| IDs                    | `crypto.randomUUID()`                       | custom ID generators               |

## Helpers already in the repo

| Need                             | Where                        |
| -------------------------------- | ---------------------------- |
| Typed errors                     | `__API_DIR__/src/lib/errors.ts` |
| Logger                           | `__API_DIR__/src/lib/logger.ts` |
# @if uses-dynamodb
| DynamoDB keys                    | `__API_DIR__/src/db/keys.ts`    |
# @endif
# @if uses-dynamodb
| Table definition                 | `__API_DIR__/src/db/table.ts`   |
# @endif
| API client (web)                 | `__WEB_DIR__/src/api/client.ts` |
| Effects and timers (web)         | a named hook in `__WEB_DIR__/src/hooks/` |
# @if script-test-int
| Test table for integration tests | `test/dynamodb/helpers.ts`   |
# @endif
