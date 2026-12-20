import { randomUUID } from "node:crypto";
import type { Project } from "@taskboard/shared";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { createTestTable, type TestTable } from "../../../../test/dynamodb/helpers";
import type * as ProjectsRepo from "./projects";

let table: TestTable;
let repo: typeof ProjectsRepo;

beforeAll(async () => {
  table = await createTestTable();
  // The db client reads its config when first imported, so point it at this file's table
  // (and DynamoDB Local's dummy credentials, never real ones) before importing it.
  process.env.TABLE_NAME = table.tableName;
  process.env.DYNAMODB_ENDPOINT = inject("dynamoEndpoint");
  process.env.AWS_ACCESS_KEY_ID = "local";
  process.env.AWS_SECRET_ACCESS_KEY = "local";
  delete process.env.AWS_SESSION_TOKEN;
  repo = await import("./projects");
});

afterAll(async () => {
  await table.drop();
});

function aProject(name: string, createdAt: string): Project {
  return { id: randomUUID(), name, createdAt, updatedAt: createdAt };
}

describe("projects repository", () => {
  it("puts and gets a project", async () => {
    const project = aProject("Get me", "2026-01-01T00:00:00.000Z");
    await repo.putProject(project);
    await expect(repo.getProject(project.id)).resolves.toEqual(project);
  });

  it("archives and unarchives a project", async () => {
    const project = aProject("Round trip", "2026-01-02T00:00:00.000Z");
    await repo.putProject(project);

    const archivedAt = "2026-03-01T00:00:00.000Z";
    const archived = await repo.setProjectArchived(project.id, archivedAt, archivedAt);
    expect(archived).toEqual({ ...project, archivedAt, updatedAt: archivedAt });
    await expect(repo.getProject(project.id)).resolves.toEqual(archived);

    const later = "2026-03-02T00:00:00.000Z";
    const restored = await repo.setProjectArchived(project.id, undefined, later);
    expect(restored).toEqual({ ...project, updatedAt: later });
    expect(restored).not.toHaveProperty("archivedAt");
  });

  it("refuses to archive a project that does not exist", async () => {
    const now = "2026-03-01T00:00:00.000Z";
    await expect(repo.setProjectArchived(randomUUID(), now, now)).rejects.toThrow(
      /conditional request failed/i,
    );
  });

  it("lists active projects newest first and hides archived ones unless asked", async () => {
    const older = aProject("Older", "2026-02-01T00:00:00.000Z");
    const gone = aProject("Archived", "2026-02-02T00:00:00.000Z");
    const newer = aProject("Newer", "2026-02-03T00:00:00.000Z");
    for (const p of [older, gone, newer]) await repo.putProject(p);
    await repo.setProjectArchived(gone.id, "2026-02-04T00:00:00.000Z", "2026-02-04T00:00:00.000Z");

    const active = await repo.listProjects({ includeArchived: false });
    const activeIds = active.map((p) => p.id);
    expect(activeIds).toContain(older.id);
    expect(activeIds).toContain(newer.id);
    expect(activeIds).not.toContain(gone.id);
    expect(activeIds.indexOf(newer.id)).toBeLessThan(activeIds.indexOf(older.id));
    expect(active.every((p) => p.archivedAt === undefined)).toBe(true);

    const all = await repo.listProjects({ includeArchived: true });
    expect(all.map((p) => p.id)).toEqual(expect.arrayContaining([older.id, gone.id, newer.id]));
    expect(all.find((p) => p.id === gone.id)?.archivedAt).toBe("2026-02-04T00:00:00.000Z");
  });

  it("returns projects without key attributes", async () => {
    const project = aProject("Clean", "2026-04-01T00:00:00.000Z");
    await repo.putProject(project);
    const listed = (await repo.listProjects({ includeArchived: true })).find(
      (p) => p.id === project.id,
    );
    expect(listed).toEqual(project);
  });
});
