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

  describe("archiving", () => {
    const active = {
      id: "p1",
      name: "Launch",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    };
    const archived = { ...active, archivedAt: "2026-01-01T12:00:00.000Z" };

    it("archives an active project, stamping archivedAt and updatedAt", async () => {
      vi.mocked(repo.getProject).mockResolvedValue(active);
      vi.mocked(repo.setProjectArchivedAt).mockResolvedValue({
        ...active,
        archivedAt: NOW.toISOString(),
        updatedAt: NOW.toISOString(),
      });
      const result = await archiveProject("p1", NOW);
      expect(result.archivedAt).toBe(NOW.toISOString());
      expect(repo.setProjectArchivedAt).toHaveBeenCalledWith(
        "p1",
        NOW.toISOString(),
        NOW.toISOString(),
      );
    });

    it("leaves an already archived project unchanged", async () => {
      vi.mocked(repo.getProject).mockResolvedValue(archived);
      await expect(archiveProject("p1", NOW)).resolves.toEqual(archived);
      expect(repo.setProjectArchivedAt).not.toHaveBeenCalled();
    });

    it("unarchives an archived project, clearing archivedAt", async () => {
      vi.mocked(repo.getProject).mockResolvedValue(archived);
      vi.mocked(repo.setProjectArchivedAt).mockResolvedValue({
        ...active,
        updatedAt: NOW.toISOString(),
      });
      const result = await unarchiveProject("p1", NOW);
      expect(result.archivedAt).toBeUndefined();
      expect(repo.setProjectArchivedAt).toHaveBeenCalledWith("p1", undefined, NOW.toISOString());
    });

    it("leaves an active project unchanged when unarchiving", async () => {
      vi.mocked(repo.getProject).mockResolvedValue(active);
      await expect(unarchiveProject("p1", NOW)).resolves.toEqual(active);
      expect(repo.setProjectArchivedAt).not.toHaveBeenCalled();
    });

    it("throws NotFoundError when archiving or unarchiving a missing project", async () => {
      vi.mocked(repo.getProject).mockResolvedValue(undefined);
      await expect(archiveProject("nope")).rejects.toBeInstanceOf(NotFoundError);
      await expect(unarchiveProject("nope")).rejects.toBeInstanceOf(NotFoundError);
    });

    it("passes includeArchived through to the repository", async () => {
      vi.mocked(repo.listProjects).mockResolvedValue([archived]);
      await expect(listProjects({ includeArchived: true })).resolves.toEqual([archived]);
      expect(repo.listProjects).toHaveBeenCalledWith({ includeArchived: true });
    });
  });
});
