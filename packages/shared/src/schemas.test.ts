import { describe, expect, it } from "vitest";
import { ListProjectsQuery, Project } from "./schemas";

describe("ListProjectsQuery", () => {
  it("hides archived projects by default", () => {
    expect(ListProjectsQuery.parse({})).toEqual({ includeArchived: false });
  });

  it("reads includeArchived from the query string", () => {
    expect(ListProjectsQuery.parse({ includeArchived: "true" })).toEqual({
      includeArchived: true,
    });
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
    id: "6f1c2b8e-1f0a-4c8e-9a51-0f4a3b2c1d0e",
    name: "Launch",
    createdAt: "2026-01-02T03:04:05.000Z",
    updatedAt: "2026-01-02T03:04:05.000Z",
  };

  it("accepts a project with no archivedAt (active)", () => {
    expect(Project.parse(base)).toEqual(base);
  });

  it("accepts an archivedAt timestamp", () => {
    const archived = { ...base, archivedAt: "2026-02-03T04:05:06.000Z" };
    expect(Project.parse(archived)).toEqual(archived);
  });
});
