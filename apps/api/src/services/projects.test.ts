import { beforeEach, describe, expect, it, vi } from "vitest";
import * as repo from "../db/projects";
import { NotFoundError } from "../lib/errors";
import { createProject, getProject, updateProject } from "./projects";

vi.mock("../db/projects");

const NOW = new Date("2026-01-02T03:04:05.000Z");

describe("projects service", () => {
  beforeEach(() => vi.resetAllMocks());

  it("creates a project with timestamps", async () => {
    const project = await createProject({ name: "Launch" }, NOW);
    expect(project).toMatchObject({
      name: "Launch",
      createdAt: NOW.toISOString(),
      updatedAt: NOW.toISOString(),
    });
    expect(repo.putProject).toHaveBeenCalledWith(project);
  });

  it("throws NotFoundError for a missing project", async () => {
    vi.mocked(repo.getProject).mockResolvedValue(undefined);
    await expect(getProject("nope")).rejects.toBeInstanceOf(NotFoundError);
  });

  it("updates an existing project and bumps updatedAt", async () => {
    vi.mocked(repo.getProject).mockResolvedValue({ id: "p1" } as never);
    await updateProject("p1", { name: "New" }, NOW);
    expect(repo.updateProject).toHaveBeenCalledWith("p1", {
      name: "New",
      updatedAt: NOW.toISOString(),
    });
  });
});
