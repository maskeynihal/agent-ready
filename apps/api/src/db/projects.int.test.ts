import { randomUUID } from "node:crypto";
import type { Project } from "@taskboard/shared";
import { afterAll, beforeAll, describe, expect, it, inject } from "vitest";
import { createTestTable, type TestTable } from "../../../../test/dynamodb/helpers";
import type * as ProjectsRepo from "./projects";

// The repository reads its table and endpoint from config when ./client is first
// imported, so point the env at this file's test table, then import it.
let table: TestTable;
let repo: typeof ProjectsRepo;

beforeAll(async () => {
  table = await createTestTable();
  process.env.DYNAMODB_ENDPOINT = inject("dynamoEndpoint");
  process.env.TABLE_NAME = table.tableName;
  process.env.AWS_REGION = "local";
  process.env.AWS_ACCESS_KEY_ID = "local";
  process.env.AWS_SECRET_ACCESS_KEY = "local";
  repo = await import("./projects");
});

afterAll(async () => {
  await table.drop();
});

function project(name: string, createdAt: string, extra: Partial<Project> = {}): Project {
  return { id: randomUUID(), name, createdAt, updatedAt: createdAt, ...extra };
}

describe("projects repository: archiving", () => {
  const active = project("Active", "2026-01-01T00:00:00.000Z");
  const archived = project("Archived", "2026-01-02T00:00:00.000Z", {
    archivedAt: "2026-01-03T00:00:00.000Z",
  });

  beforeAll(async () => {
    await repo.putProject(active);
    await repo.putProject(archived);
  });

  it("lists only active projects by default", async () => {
    const names = (await repo.listProjects()).map((p) => p.name);
    expect(names).toEqual(["Active"]);
  });

  it("lists archived projects too when asked, newest first", async () => {
    const names = (await repo.listProjects({ includeArchived: true })).map((p) => p.name);
    expect(names).toEqual(["Archived", "Active"]);
  });

  it("sets archivedAt and updatedAt, and the project leaves the default list", async () => {
    const p = project("To archive", "2026-01-04T00:00:00.000Z");
    await repo.putProject(p);

    const result = await repo.setProjectArchivedAt(
      p.id,
      "2026-01-05T00:00:00.000Z",
      "2026-01-05T00:00:00.000Z",
    );

    expect(result).toEqual({
      ...p,
      archivedAt: "2026-01-05T00:00:00.000Z",
      updatedAt: "2026-01-05T00:00:00.000Z",
    });
    expect(await repo.getProject(p.id)).toEqual(result);
    expect((await repo.listProjects()).map((x) => x.id)).not.toContain(p.id);
  });

  it("removes archivedAt when unarchiving, and the project is listed again", async () => {
    const p = project("To unarchive", "2026-01-06T00:00:00.000Z", {
      archivedAt: "2026-01-06T12:00:00.000Z",
    });
    await repo.putProject(p);

    const result = await repo.setProjectArchivedAt(p.id, undefined, "2026-01-07T00:00:00.000Z");

    expect(result).not.toHaveProperty("archivedAt");
    expect(result.updatedAt).toBe("2026-01-07T00:00:00.000Z");
    expect((await repo.listProjects()).map((x) => x.id)).toContain(p.id);
  });

  it("refuses to archive a project that doesn't exist", async () => {
    await expect(
      repo.setProjectArchivedAt(
        randomUUID(),
        "2026-01-08T00:00:00.000Z",
        "2026-01-08T00:00:00.000Z",
      ),
    ).rejects.toThrow();
  });
});
