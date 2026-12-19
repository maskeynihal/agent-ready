import type { Project } from "@taskboard/shared";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../api/client";
import { ProjectList } from "./ProjectList";

vi.mock("../api/client");

const TS = "2026-01-01T00:00:00.000Z";
const active: Project = { id: "a", name: "Website", createdAt: TS, updatedAt: TS };
const archived: Project = {
  id: "b",
  name: "Old launch",
  archivedAt: TS,
  createdAt: TS,
  updatedAt: TS,
};

describe("ProjectList archiving", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(api.listProjects).mockImplementation((options) =>
      Promise.resolve(options?.includeArchived ? [active, archived] : [active]),
    );
  });

  it("hides archived projects until Show archived is on", async () => {
    render(<ProjectList onSelect={vi.fn()} />);

    await screen.findByRole("button", { name: "Website" });
    expect(screen.queryByRole("button", { name: "Old launch (archived)" })).toBeNull();
    expect(api.listProjects).toHaveBeenLastCalledWith({ includeArchived: false });

    fireEvent.click(screen.getByRole("switch", { name: "Show archived" }));

    await screen.findByRole("button", { name: "Old launch (archived)" });
    expect(api.listProjects).toHaveBeenLastCalledWith({ includeArchived: true });
    // getByRole throws if the button is missing.
    screen.getByRole("button", { name: "Unarchive Old launch" });
    screen.getByRole("button", { name: "Archive Website" });
  });

  it("archives a project and reloads the list", async () => {
    vi.mocked(api.archiveProject).mockResolvedValue({ ...active, archivedAt: TS });
    render(<ProjectList onSelect={vi.fn()} />);

    fireEvent.click(await screen.findByRole("button", { name: "Archive Website" }));

    await vi.waitFor(() => {
      expect(api.archiveProject).toHaveBeenCalledWith("a");
      expect(api.listProjects).toHaveBeenCalledTimes(2);
    });
  });

  it("unarchives a project and reloads the list", async () => {
    vi.mocked(api.unarchiveProject).mockResolvedValue(active);
    render(<ProjectList onSelect={vi.fn()} />);
    fireEvent.click(await screen.findByRole("switch", { name: "Show archived" }));

    fireEvent.click(await screen.findByRole("button", { name: "Unarchive Old launch" }));

    await vi.waitFor(() => {
      expect(api.unarchiveProject).toHaveBeenCalledWith("b");
      expect(api.listProjects).toHaveBeenCalledTimes(3);
    });
  });

  it("shows an error when archiving fails", async () => {
    vi.mocked(api.archiveProject).mockRejectedValue(new Error("Project not found"));
    render(<ProjectList onSelect={vi.fn()} />);

    fireEvent.click(await screen.findByRole("button", { name: "Archive Website" }));

    expect((await screen.findByRole("alert")).textContent).toBe("Project not found");
  });
});
