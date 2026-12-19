import { describe, expect, it } from "vitest";
import { ListProjectsQuery, UpdateProjectInput } from "./schemas";

describe("ListProjectsQuery", () => {
  it("leaves archived projects out by default", () => {
    expect(ListProjectsQuery.parse({})).toEqual({ includeArchived: false });
  });

  it("reads includeArchived=true and false", () => {
    expect(ListProjectsQuery.parse({ includeArchived: "true" })).toEqual({ includeArchived: true });
    expect(ListProjectsQuery.parse({ includeArchived: "false" })).toEqual({
      includeArchived: false,
    });
  });

  it("rejects other values", () => {
    expect(() => ListProjectsQuery.parse({ includeArchived: "yes" })).toThrow();
  });
});

describe("UpdateProjectInput", () => {
  it("does not let a PATCH set archivedAt", () => {
    expect(UpdateProjectInput.parse({ archivedAt: "2026-01-01T00:00:00.000Z" })).toEqual({});
  });
});
