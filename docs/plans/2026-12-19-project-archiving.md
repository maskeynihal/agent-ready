# Project archiving

## Goal

Let a user archive a project and unarchive it later. Archived projects are hidden from the project list by default; a "Show archived" switch on the list shows them again.

Out of scope: deleting projects, making an archived project read-only (its tasks stay viewable and editable), bulk archive, archiving tasks.

## Behaviour (acceptance criteria)

1. Given an active project, when I archive it, then it gets an `archivedAt` timestamp and `updatedAt` is bumped.
2. Given an archived project, when I unarchive it, then `archivedAt` is removed and `updatedAt` is bumped.
3. Given an already archived (or already active) project, when I archive (or unarchive) it again, then nothing changes and the project is returned as it is (idempotent).
4. Given a missing project id, when I archive or unarchive, then I get 404.
5. Given archived and active projects, when I call `GET /projects`, then only active ones come back, newest first.
6. Given the same, when I call `GET /projects?includeArchived=true`, then all of them come back, newest first. Any other value than `true`/`false` is a 400.
7. In the web app, the list hides archived projects by default; turning on "Show archived" shows them, marked "Archived", each with an "Unarchive" button; active projects have an "Archive" button.

## Design

- **Data:** new optional attribute `archivedAt` (ISO datetime) on the project item. No key, GSI or table change. Existing items have no `archivedAt`, so they read as active with no migration.
- **Listing:** keep the existing GSI1 query (`GSI1PK = PROJECTS`), add `FilterExpression: attribute_not_exists(archivedAt)` unless archived ones are wanted. Follow `LastEvaluatedKey` so filtered-out pages can't hide results (the existing query didn't paginate; the DynamoDB rule says it must).
  - Trade-off: archived items are still read (and billed) by the query, then dropped. Fine at this size. If archived projects come to dominate, move them to their own GSI1 partition (`PROJECTS#ARCHIVED`), which is a key change and needs approval.
- **API:** `POST /projects/:id/archive`, `POST /projects/:id/unarchive` (return the project), `GET /projects?includeArchived=true|false`.
  Dedicated endpoints rather than a PATCH field, because unarchive must REMOVE an attribute and `buildUpdate` only SETs.
- **Shared:** `Project.archivedAt` optional, `ListProjectsQuery` schema, `isArchived(project)` helper.
- **Web:** `api.listProjects({ includeArchived })`, `api.archiveProject`, `api.unarchiveProject`; `ProjectList` uses the existing `Switch` for "Show archived".

## Files

- `packages/shared/src/schemas.ts`: `archivedAt`, `ListProjectsQuery`.
- `packages/shared/src/projects.ts` (+ test): `isArchived`.
- `apps/api/src/db/projects.ts` (+ int test): filtered, paginated `listProjects`; `setProjectArchived`.
- `apps/api/src/db/table.ts`: access-pattern list (comment only).
- `apps/api/src/services/projects.ts` (+ test): `archiveProject`, `unarchiveProject`, `listProjects(options)`.
- `apps/api/src/routes/projects.ts`: two routes, query validation.
- `apps/web/src/api/client.ts`, `apps/web/src/components/ProjectList.tsx` (+ test).
- `e2e/archive-project.spec.ts`.
- `docs/inventory.md`: new helper.

Reused: `validateQuery`, `NotFoundError`, `keys`, `stripKeys`, `useAsync`, `Switch`, `ErrorMessage`, `createTestTable`.

## Tests

- Unit: `isArchived`; service archive/unarchive/idempotency/404/list options.
- Integration (DynamoDB Local): list hides archived by default, includes them on request, archive/unarchive round trip, pagination across pages.
- Web (Testing Library): switch off hides, switch on shows with Unarchive, Archive calls the API and reloads.
- E2E: create, archive, hidden, show archived, unarchive.

## Blast radius

- `GET /projects` default response changes (archived ones disappear). The only client is `apps/web`.
- `Project` type gains an optional field: every consumer of `@taskboard/shared` recompiles, no breaking change.
- `db/projects.ts` listing now paginates and filters.

## Slices

1. Shared schema + helper.
2. Repository (int tests).
3. Service + routes (unit tests).
4. Web client + ProjectList (component test) + e2e.

Note: the developer asked for no approval wait (away until tomorrow), so this plan was written and followed without a sign-off.
