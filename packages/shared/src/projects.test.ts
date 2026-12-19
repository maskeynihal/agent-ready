import { describe, expect, it } from "vitest";
import { isArchived } from "./projects";
import { ListProjectsQuery } from "./schemas";

describe("isArchived", () => {
  it("is archived when archivedAt is set", () => {
    expect(isArchived({ archivedAt: "2026-01-02T03:04:05.000Z" })).toBe(true);
  });

  it("is active when archivedAt is missing", () => {
    expect(isArchived({})).toBe(false);
  });
});

describe("ListProjectsQuery", () => {
  it("defaults to hiding archived projects", () => {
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
