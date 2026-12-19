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

  it("lists only active projects by default", async () => {
    await listProjects();
    expect(repo.listProjects).toHaveBeenCalledWith({ includeArchived: false });
  });

  it("lists archived projects too when asked", async () => {
    await listProjects({ includeArchived: true });
    expect(repo.listProjects).toHaveBeenCalledWith({ includeArchived: true });
  });

  it("archives an active project", async () => {
    vi.mocked(repo.getProject).mockResolvedValue({ id: "p1" } as never);
    await archiveProject("p1", NOW);
    expect(repo.setProjectArchivedAt).toHaveBeenCalledWith(
      "p1",
      NOW.toISOString(),
      NOW.toISOString(),
    );
  });

  it("leaves an already archived project as it was", async () => {
    const archived = { id: "p1", archivedAt: "2025-01-01T00:00:00.000Z" };
    vi.mocked(repo.getProject).mockResolvedValue(archived as never);
    await expect(archiveProject("p1", NOW)).resolves.toBe(archived);
    expect(repo.setProjectArchivedAt).not.toHaveBeenCalled();
  });

  it("unarchives an archived project", async () => {
    vi.mocked(repo.getProject).mockResolvedValue({
      id: "p1",
      archivedAt: "2025-01-01T00:00:00.000Z",
    } as never);
    await unarchiveProject("p1", NOW);
    expect(repo.setProjectArchivedAt).toHaveBeenCalledWith("p1", null, NOW.toISOString());
  });

  it("leaves an active project as it was on unarchive", async () => {
    const active = { id: "p1" };
    vi.mocked(repo.getProject).mockResolvedValue(active as never);
    await expect(unarchiveProject("p1", NOW)).resolves.toBe(active);
    expect(repo.setProjectArchivedAt).not.toHaveBeenCalled();
  });

  it("throws NotFoundError when archiving a missing project", async () => {
    vi.mocked(repo.getProject).mockResolvedValue(undefined);
    await expect(archiveProject("nope")).rejects.toBeInstanceOf(NotFoundError);
    await expect(unarchiveProject("nope")).rejects.toBeInstanceOf(NotFoundError);
  });
});
