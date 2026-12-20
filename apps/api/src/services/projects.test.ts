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

  it("leaves archived projects out of the list by default", async () => {
    await listProjects();
    expect(repo.listProjects).toHaveBeenCalledWith({ includeArchived: false });
  });

  it("lists archived projects when asked", async () => {
    await listProjects({ includeArchived: true });
    expect(repo.listProjects).toHaveBeenCalledWith({ includeArchived: true });
  });

  it("archives an active project, setting archivedAt and updatedAt", async () => {
    vi.mocked(repo.getProject).mockResolvedValue({ id: "p1" } as never);
    await archiveProject("p1", NOW);
    expect(repo.archiveProject).toHaveBeenCalledWith("p1", {
      archivedAt: NOW.toISOString(),
      updatedAt: NOW.toISOString(),
    });
  });

  it("leaves an already archived project as it is", async () => {
    const archived = { id: "p1", archivedAt: "2025-12-01T00:00:00.000Z" };
    vi.mocked(repo.getProject).mockResolvedValue(archived as never);
    await expect(archiveProject("p1", NOW)).resolves.toBe(archived);
    expect(repo.archiveProject).not.toHaveBeenCalled();
  });

  it("unarchives an archived project and bumps updatedAt", async () => {
    vi.mocked(repo.getProject).mockResolvedValue({
      id: "p1",
      archivedAt: "2025-12-01T00:00:00.000Z",
    } as never);
    await unarchiveProject("p1", NOW);
    expect(repo.unarchiveProject).toHaveBeenCalledWith("p1", { updatedAt: NOW.toISOString() });
  });

  it("leaves an active project as it is when unarchived", async () => {
    const active = { id: "p1" };
    vi.mocked(repo.getProject).mockResolvedValue(active as never);
    await expect(unarchiveProject("p1", NOW)).resolves.toBe(active);
    expect(repo.unarchiveProject).not.toHaveBeenCalled();
  });

  it("throws NotFoundError when archiving or unarchiving a missing project", async () => {
    vi.mocked(repo.getProject).mockResolvedValue(undefined);
    await expect(archiveProject("nope")).rejects.toBeInstanceOf(NotFoundError);
    await expect(unarchiveProject("nope")).rejects.toBeInstanceOf(NotFoundError);
  });
});
