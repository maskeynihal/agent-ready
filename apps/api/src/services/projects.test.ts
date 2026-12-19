import type { Project } from "@taskboard/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as repo from "../db/projects";
import { NotFoundError } from "../lib/errors";
import {
  archiveProject,
  createProject,
  getProject,
  listProjects,
  unarchiveProject,
  updateProject,
} from "./projects";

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

  it("lists active projects only by default", async () => {
    vi.mocked(repo.listProjects).mockResolvedValue([]);
    await listProjects();
    expect(repo.listProjects).toHaveBeenCalledWith({ includeArchived: false });
  });

  it("lists archived projects too when asked", async () => {
    vi.mocked(repo.listProjects).mockResolvedValue([]);
    await listProjects({ includeArchived: true });
    expect(repo.listProjects).toHaveBeenCalledWith({ includeArchived: true });
  });

  describe("archiving", () => {
    const active = { id: "p1", name: "Launch" } as Project;
    const archived = { ...active, archivedAt: "2025-12-01T00:00:00.000Z" } as Project;

    it("archives an active project, stamping archivedAt and updatedAt", async () => {
      vi.mocked(repo.getProject).mockResolvedValue(active);
      vi.mocked(repo.setProjectArchived).mockResolvedValue(archived);
      await expect(archiveProject("p1", NOW)).resolves.toBe(archived);
      expect(repo.setProjectArchived).toHaveBeenCalledWith(
        "p1",
        NOW.toISOString(),
        NOW.toISOString(),
      );
    });

    it("leaves an already archived project as it was", async () => {
      vi.mocked(repo.getProject).mockResolvedValue(archived);
      await expect(archiveProject("p1", NOW)).resolves.toBe(archived);
      expect(repo.setProjectArchived).not.toHaveBeenCalled();
    });

    it("unarchives an archived project, clearing archivedAt", async () => {
      vi.mocked(repo.getProject).mockResolvedValue(archived);
      vi.mocked(repo.setProjectArchived).mockResolvedValue(active);
      await expect(unarchiveProject("p1", NOW)).resolves.toBe(active);
      expect(repo.setProjectArchived).toHaveBeenCalledWith("p1", undefined, NOW.toISOString());
    });

    it("leaves an active project as it was when unarchived", async () => {
      vi.mocked(repo.getProject).mockResolvedValue(active);
      await expect(unarchiveProject("p1", NOW)).resolves.toBe(active);
      expect(repo.setProjectArchived).not.toHaveBeenCalled();
    });

    it("throws NotFoundError for a missing project", async () => {
      vi.mocked(repo.getProject).mockResolvedValue(undefined);
      await expect(archiveProject("nope")).rejects.toBeInstanceOf(NotFoundError);
      await expect(unarchiveProject("nope")).rejects.toBeInstanceOf(NotFoundError);
    });
  });
});
