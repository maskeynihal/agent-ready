import { randomUUID } from "node:crypto";
import type { Project } from "@taskboard/shared";
import { afterAll, beforeAll, describe, expect, inject, it, vi } from "vitest";
import { createTestTable, type TestTable } from "../../../../test/dynamodb/helpers";

// The repository reads its table and endpoint from config when it is imported,
// so point config at this file's table first, then import it.
let table: TestTable;
let repo: typeof import("./projects");

beforeAll(async () => {
  table = await createTestTable();
  vi.stubEnv("TABLE_NAME", table.tableName);
  vi.stubEnv("DYNAMODB_ENDPOINT", inject("dynamoEndpoint"));
  vi.stubEnv("AWS_REGION", "local");
  vi.stubEnv("AWS_ACCESS_KEY_ID", "local");
  vi.stubEnv("AWS_SECRET_ACCESS_KEY", "local");
  vi.resetModules();
  repo = await import("./projects");
});

afterAll(async () => {
  await table.drop();
  vi.unstubAllEnvs();
});

function project(name: string, createdAt: string): Project {
  return { id: randomUUID(), name, createdAt, updatedAt: createdAt };
}

const T1 = "2026-01-01T00:00:00.000Z";
const T2 = "2026-01-02T00:00:00.000Z";
const T3 = "2026-01-03T00:00:00.000Z";
const LATER = "2026-02-01T00:00:00.000Z";

describe("projects repository", () => {
  it("archives and unarchives a project", async () => {
    const p = project("Round trip", T1);
    await repo.putProject(p);

    const archived = await repo.archiveProject(p.id, { archivedAt: LATER, updatedAt: LATER });
    expect(archived).toEqual({ ...p, archivedAt: LATER, updatedAt: LATER });
    expect(await repo.getProject(p.id)).toEqual(archived);

    const later = "2026-03-01T00:00:00.000Z";
    const active = await repo.unarchiveProject(p.id, { updatedAt: later });
    expect(active).toEqual({ ...p, updatedAt: later });
    expect(active).not.toHaveProperty("archivedAt");
  });

  it("updates a project and keeps its archived state", async () => {
    const p = { ...project("Before", T1), archivedAt: T2 };
    await repo.putProject(p);
    const updated = await repo.updateProject(p.id, { name: "After", updatedAt: LATER });
    expect(updated).toEqual({ ...p, name: "After", updatedAt: LATER });
  });

  it("refuses to update a project that does not exist", async () => {
    await expect(
      repo.updateProject(randomUUID(), { name: "Ghost", updatedAt: LATER }),
    ).rejects.toThrow();
  });

  it("refuses to archive a project that does not exist", async () => {
    await expect(
      repo.archiveProject(randomUUID(), { archivedAt: LATER, updatedAt: LATER }),
    ).rejects.toThrow();
  });
});

describe("listProjects", () => {
  // Its own table so other tests' projects don't show up in the list.
  let listTable: TestTable;
  let listRepo: typeof import("./projects");
  const active1 = project("Active one", T1);
  const archived = { ...project("Archived", T2), archivedAt: LATER };
  const active3 = project("Active three", T3);

  beforeAll(async () => {
    listTable = await createTestTable();
    vi.stubEnv("TABLE_NAME", listTable.tableName);
    vi.resetModules();
    listRepo = await import("./projects");
    for (const p of [active1, archived, active3]) await listRepo.putProject(p);
  });

  afterAll(async () => {
    await listTable.drop();
  });

  it("hides archived projects by default, newest first", async () => {
    expect((await listRepo.listProjects()).map((p) => p.name)).toEqual([
      "Active three",
      "Active one",
    ]);
  });

  it("includes archived projects when asked, newest first", async () => {
    const all = await listRepo.listProjects({ includeArchived: true });
    expect(all.map((p) => p.name)).toEqual(["Active three", "Archived", "Active one"]);
    expect(all[1]).toEqual(archived);
  });

  it("follows pages, so a page of only archived projects hides nothing", async () => {
    // Page size 1: the middle page holds only the archived project and comes back empty.
    expect((await listRepo.listProjects({ pageSize: 1 })).map((p) => p.name)).toEqual([
      "Active three",
      "Active one",
    ]);
  });
});
