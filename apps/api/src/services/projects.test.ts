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

  it("lists active projects unless archived ones are asked for", async () => {
    await listProjects();
    expect(repo.listProjects).toHaveBeenLastCalledWith({ includeArchived: false });
    await listProjects({ includeArchived: true });
    expect(repo.listProjects).toHaveBeenLastCalledWith({ includeArchived: true });
  });

  it("archives an active project, stamping archivedAt and updatedAt", async () => {
    vi.mocked(repo.getProject).mockResolvedValue({ id: "p1" } as never);
    vi.mocked(repo.archiveProject).mockResolvedValue({ id: "p1", archivedAt: "x" } as never);
    await expect(archiveProject("p1", NOW)).resolves.toEqual({ id: "p1", archivedAt: "x" });
    expect(repo.archiveProject).toHaveBeenCalledWith("p1", {
      archivedAt: NOW.toISOString(),
      updatedAt: NOW.toISOString(),
    });
  });

  it("leaves an already archived project as it is", async () => {
    const archived = { id: "p1", archivedAt: "2026-01-01T00:00:00.000Z" };
    vi.mocked(repo.getProject).mockResolvedValue(archived as never);
    await expect(archiveProject("p1", NOW)).resolves.toEqual(archived);
    expect(repo.archiveProject).not.toHaveBeenCalled();
  });

  it("unarchives an archived project and bumps updatedAt", async () => {
    vi.mocked(repo.getProject).mockResolvedValue({ id: "p1", archivedAt: "x" } as never);
    vi.mocked(repo.unarchiveProject).mockResolvedValue({ id: "p1" } as never);
    await expect(unarchiveProject("p1", NOW)).resolves.toEqual({ id: "p1" });
    expect(repo.unarchiveProject).toHaveBeenCalledWith("p1", { updatedAt: NOW.toISOString() });
  });

  it("leaves an active project as it is when unarchiving", async () => {
    vi.mocked(repo.getProject).mockResolvedValue({ id: "p1" } as never);
    await expect(unarchiveProject("p1", NOW)).resolves.toEqual({ id: "p1" });
    expect(repo.unarchiveProject).not.toHaveBeenCalled();
  });

  it("throws NotFoundError when archiving or unarchiving a missing project", async () => {
    vi.mocked(repo.getProject).mockResolvedValue(undefined);
    await expect(archiveProject("nope")).rejects.toBeInstanceOf(NotFoundError);
    await expect(unarchiveProject("nope")).rejects.toBeInstanceOf(NotFoundError);
  });
});
