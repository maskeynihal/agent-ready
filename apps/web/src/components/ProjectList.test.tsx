import type { Project } from "@taskboard/shared";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
// Already loaded by test/setup-web.ts at runtime; imported here so apps/web's tsconfig
// sees the jest-dom matcher types without adding test types to the app build.
import "@testing-library/jest-dom/vitest";
import { api } from "../api/client";
import { ProjectList } from "./ProjectList";

// The API client is the component's only boundary; replace it rather than stubbing fetch.
vi.mock("../api/client", () => ({
  api: {
    listProjects: vi.fn(),
    createProject: vi.fn(),
    archiveProject: vi.fn(),
    unarchiveProject: vi.fn(),
  },
}));

const TS = "2026-01-01T00:00:00.000Z";
const launch: Project = { id: "p1", name: "Launch", createdAt: TS, updatedAt: TS };
const old: Project = { id: "p2", name: "Old site", archivedAt: TS, createdAt: TS, updatedAt: TS };

/** Fakes the server: archived projects only come back when asked for. */
function serve(projects: Project[]) {
  vi.mocked(api.listProjects).mockImplementation(({ includeArchived = false } = {}) =>
    Promise.resolve(projects.filter((p) => includeArchived || !p.archivedAt)),
  );
}

describe("ProjectList", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("hides archived projects by default", async () => {
    serve([launch, old]);
    render(<ProjectList onSelect={vi.fn()} />);

    expect(await screen.findByRole("button", { name: "Launch" })).toBeInTheDocument();
    expect(screen.queryByText("Old site")).not.toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Show archived" })).not.toBeChecked();
  });

  it("shows archived projects, marked as archived, when the switch is on", async () => {
    serve([launch, old]);
    render(<ProjectList onSelect={vi.fn()} />);
    await screen.findByRole("button", { name: "Launch" });

    fireEvent.click(screen.getByRole("switch", { name: "Show archived" }));

    expect(await screen.findByRole("button", { name: /^Old site/ })).toHaveTextContent("Archived");
    expect(screen.getByRole("button", { name: "Unarchive Old site" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Archive Launch" })).toBeInTheDocument();
  });

  it("archives a project and drops it from the list", async () => {
    serve([launch, old]);
    vi.mocked(api.archiveProject).mockImplementation((id) => {
      serve([{ ...launch, archivedAt: TS }, old]);
      return Promise.resolve({ ...launch, id, archivedAt: TS });
    });
    render(<ProjectList onSelect={vi.fn()} />);

    fireEvent.click(await screen.findByRole("button", { name: "Archive Launch" }));

    expect(api.archiveProject).toHaveBeenCalledWith("p1");
    await screen.findByText("No projects.");
    expect(screen.queryByRole("button", { name: "Launch" })).not.toBeInTheDocument();
  });

  it("unarchives a project", async () => {
    serve([launch, old]);
    vi.mocked(api.unarchiveProject).mockImplementation((id) => {
      const restored = { ...old, id, archivedAt: undefined };
      serve([launch, restored]);
      return Promise.resolve(restored);
    });
    render(<ProjectList onSelect={vi.fn()} />);
    await screen.findByRole("button", { name: "Launch" });
    fireEvent.click(screen.getByRole("switch", { name: "Show archived" }));

    fireEvent.click(await screen.findByRole("button", { name: "Unarchive Old site" }));

    expect(api.unarchiveProject).toHaveBeenCalledWith("p2");
    expect(await screen.findByRole("button", { name: "Archive Old site" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Old site" })).not.toHaveTextContent("Archived");
  });

  it("shows an error when archiving fails", async () => {
    serve([launch]);
    vi.mocked(api.archiveProject).mockRejectedValue(new Error("Project not found"));
    render(<ProjectList onSelect={vi.fn()} />);

    fireEvent.click(await screen.findByRole("button", { name: "Archive Launch" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Project not found");
    expect(screen.getByRole("button", { name: "Launch" })).toBeInTheDocument();
  });
});
