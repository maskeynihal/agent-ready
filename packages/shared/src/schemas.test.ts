import { describe, expect, it } from "vitest";
import { ListProjectsQuery, Project } from "./schemas";

describe("ListProjectsQuery", () => {
  it("hides archived projects by default", () => {
    expect(ListProjectsQuery.parse({})).toEqual({ includeArchived: false });
  });

  it("includes archived projects when asked", () => {
    expect(ListProjectsQuery.parse({ includeArchived: "true" })).toEqual({ includeArchived: true });
    expect(ListProjectsQuery.parse({ includeArchived: "false" })).toEqual({
      includeArchived: false,
    });
  });

  it("rejects anything other than true or false", () => {
    expect(() => ListProjectsQuery.parse({ includeArchived: "yes" })).toThrow();
  });
});

describe("Project", () => {
  const base = {
    id: "8d3c8f4e-6f43-4a4e-9a52-0d6f0f1b8f3a",
    name: "Launch",
    createdAt: "2026-01-02T03:04:05.000Z",
    updatedAt: "2026-01-02T03:04:05.000Z",
  };

  it("is active when archivedAt is absent", () => {
    expect(Project.parse(base).archivedAt).toBeUndefined();
  });

  it("keeps archivedAt as a timestamp", () => {
    const archivedAt = "2026-02-01T00:00:00.000Z";
    expect(Project.parse({ ...base, archivedAt }).archivedAt).toBe(archivedAt);
  });
});
