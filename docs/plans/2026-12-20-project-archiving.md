# Project archiving

Goal: a user can archive a project and unarchive it later. Archived projects are hidden from the project list by default; a "Show archived" toggle on the list shows them.

Out of scope: deleting projects, archiving tasks, making archived projects read-only, bulk archive, pagination of the project list (already missing; noted as a follow-up).

The developer is away and asked not to wait for approval, so these decisions are recorded here and at the top of the PR for review.

## Decisions

- **Data:** a new optional attribute `archivedAt` (ISO date-time) on the project item. "Archived" means `archivedAt` is set. No new key, no GSI change: the existing `GSI1` list query gets a `FilterExpression` (`attribute_not_exists(archivedAt)`) unless archived projects are asked for. Existing items have no `archivedAt`, so they read as active; no migration.
- **API:** `POST /projects/:id/archive` and `POST /projects/:id/unarchive` (return the project). `GET /projects?includeArchived=true` lists archived ones too; the default (`false`) hides them. `PATCH /projects/:id` cannot set `archivedAt` (its schema doesn't include it).
- **Idempotent:** archiving an archived project (or unarchiving an active one) returns it unchanged, without a write, so `archivedAt` keeps the original time. Unknown id: 404.
- **Archived projects stay usable:** `GET /projects/:id` and the task endpoints work as before. Archiving only changes visibility in the list.
- **UI:** `ProjectList` gets the existing `Switch` ("Show archived", off by default) and an Archive / Unarchive button per project. Archived projects show an "Archived" label when visible. A board that is open stays open if its project is archived.

## Acceptance criteria

1. Given an active project, when I archive it, then it disappears from the default project list.
2. Given an archived project, when I turn on "Show archived", then it appears with an "Archived" label.
3. Given an archived project, when I unarchive it, then it appears in the default list again.
4. Given a project id that doesn't exist, when I archive or unarchive it, then the API answers 404.
5. Given an archived project, when I archive it again, then nothing changes (same `archivedAt`).

## Files

- `packages/shared/src/schemas.ts`: `archivedAt` on `Project`; `ListProjectsQuery` (query-string boolean).
- `apps/api/src/db/projects.ts`: `listProjects({ includeArchived })` with the filter; `setProjectArchivedAt()` (SET or REMOVE `archivedAt`, bump `updatedAt`). Same GSI1 access pattern, so `table.ts` is unchanged.
- `apps/api/src/services/projects.ts`: `archiveProject`, `unarchiveProject`, `listProjects(options)`.
- `apps/api/src/routes/projects.ts`: two POST routes; `validateQuery(ListProjectsQuery)` on the list.
- `apps/web/src/api/client.ts`: `listProjects({ includeArchived })`, `archiveProject`, `unarchiveProject`.
- `apps/web/src/components/ProjectList.tsx`: switch, buttons, label.

Reused: `validateQuery`, `NotFoundError`, `keys.project`, `Switch`, `ErrorMessage`, `useAsync`, `createTestTable`.

## Tests

- Unit: `packages/shared/src/schemas.test.ts` (query parsing); `apps/api/src/services/projects.test.ts` (archive/unarchive, idempotence, 404, list options).
- Integration: `apps/api/src/db/projects.int.test.ts` (list filter, SET/REMOVE `archivedAt`, missing item).
- Web: `apps/web/src/components/ProjectList.test.tsx` (criteria 1–3 against a fake API client).
- E2E: `e2e/project-archiving.spec.ts` (the whole journey through the real API and DynamoDB Local).

## Blast radius

- `GET /projects` now hides archived projects by default. No project is archived today, so the response is unchanged until someone archives one.
- `Project` type gains an optional field: every consumer of `@taskboard/shared` sees it; nothing reads it except the new code.
- Rollback: revert the PR. Items that were archived keep an `archivedAt` attribute, which the old code ignores (they reappear in the list).

## Slices

1. API: schema, repository, service, routes, with unit and integration tests.
2. Web: client, project list toggle and buttons, with component and e2e tests.
