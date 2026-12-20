# Plan: archive and unarchive projects

Status: written and built without a sign-off round. The requester was away and asked for the work to be finished on best judgement; the decisions below are the ones to review.

## Goal

A user can archive a project and unarchive it later. Archived projects are hidden from the project list by default; a "Show archived" switch on the list shows them, marked as archived.

Out of scope: making an archived project's board read-only, bulk archive, deleting projects, archiving tasks.

## Behaviour (acceptance criteria)

1. Given an active project, when the user presses "Archive" on it, then it disappears from the project list.
2. Given an archived project, when the user turns on "Show archived", then it is listed with an "Archived" marker and an "Unarchive" button.
3. Given an archived project shown in the list, when the user presses "Unarchive", then it shows as active again and stays listed after "Show archived" is turned off.
4. API: `GET /projects` leaves out archived projects; `GET /projects?includeArchived=true` returns all of them. `GET /projects/:id` still returns an archived project.
5. API: `POST /projects/:id/archive` and `POST /projects/:id/unarchive` return the updated project, 404 for an unknown id, and are idempotent (archiving an archived project keeps its original `archivedAt`).

## Design decisions

- Data: an optional `archivedAt` ISO timestamp on the project item, not a boolean, so we keep when it was archived. Absent means active, so existing items need no migration.
- Listing: keep the existing GSI1 query and add `FilterExpression: attribute_not_exists(archivedAt)` unless archived projects are asked for. No new key, no GSI change, no table change. Because a filter applies after DynamoDB's 1 MB page limit, `listProjects` now follows `LastEvaluatedKey` until the end (it did not paginate before).
- Endpoints: dedicated `archive` / `unarchive` actions rather than a field on `PATCH`, because unarchive has to REMOVE an attribute and the shared `buildUpdate` helper only SETs.
- Items read back in the changed repository functions are parsed with the shared `Project` zod schema (house rule: zod at the DynamoDB boundary), instead of being cast.

## Files

- `packages/shared/src/schemas.ts`: `archivedAt` on `Project`; `ListProjectsQuery` schema for the query string.
- `apps/api/src/db/projects.ts`: `listProjects({ includeArchived })` with filter and pagination; new `setProjectArchived`.
- `apps/api/src/services/projects.ts`: `listProjects` options, `archiveProject`, `unarchiveProject`.
- `apps/api/src/routes/projects.ts`: query validation with existing `validateQuery`; two new routes.
- `apps/api/src/db/table.ts`: access-pattern list updated (comment only).
- `apps/web/src/api/client.ts`: `listProjects({ includeArchived })`, `archiveProject`, `unarchiveProject`.
- `apps/web/src/components/ProjectList.tsx`: existing `Switch` for "Show archived"; Archive / Unarchive button per row; marker.

Reused: `validateQuery`, `keys`, `stripKeys`, `NotFoundError`, `useAsync`, `Switch`, `ErrorMessage`, `createTestTable`. No new dependency.

## Tests

- Unit `packages/shared/src/schemas.test.ts`: query parsing (criterion 4).
- Unit `apps/api/src/services/projects.test.ts`: archive/unarchive timestamps, idempotency, 404, list options (criteria 4, 5).
- Integration `apps/api/src/db/projects.int.test.ts`: against DynamoDB Local, put/get, list hides/shows archived and keeps newest-first order, archive then unarchive removes `archivedAt`, conditional failure on a missing id (criteria 4, 5). Pagination past a 1 MB page is not exercised.
- Component `apps/web/src/components/ProjectList.test.tsx`: switch, buttons and marker (criteria 1 to 3).
- E2E `e2e/project-archiving.spec.ts`: the full journey in a browser (criteria 1 to 3).

## Blast radius

- `GET /projects` changes meaning: callers that relied on seeing every project now need `?includeArchived=true`. The only caller in the repo is the web project list.
- The `Project` type gains an optional field; anything that builds or compares projects in full still compiles.
- No table, key or GSI change; no env var or CI change.

## Slices

1. Shared schema + repository + service + routes (API can archive, list filters).
2. Web client + project list UI.
3. E2E journey.
