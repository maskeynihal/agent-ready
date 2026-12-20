// The setup file registers jest-dom at runtime, but apps/web/tsconfig.json doesn't
// include its types, so import them here for the matchers to typecheck.
import "@testing-library/jest-dom/vitest";
import type { Project } from "@taskboard/shared";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../api/client";
import { ProjectList } from "./ProjectList";

// MSW isn't installed, so the API client module is replaced with a small in-memory
// fake that behaves like the server: archived projects are hidden unless asked for.
vi.mock("../api/client", () => ({ api: {} }));

let store: Project[];

function makeProject(name: string, archivedAt?: string): Project {
  const ts = "2026-01-01T00:00:00.000Z";
  return {
    id: crypto.randomUUID(),
    name,
    createdAt: ts,
    updatedAt: ts,
    ...(archivedAt ? { archivedAt } : {}),
  };
}

function setArchived(id: string, archivedAt: string | undefined): Promise<Project> {
  store = store.map((p) => {
    if (p.id !== id) return p;
    const updated: Project = { ...p };
    if (archivedAt) updated.archivedAt = archivedAt;
    else delete updated.archivedAt;
    return updated;
  });
  const updated = store.find((p) => p.id === id);
  return updated ? Promise.resolve(updated) : Promise.reject(new Error("Project not found"));
}

beforeEach(() => {
  store = [makeProject("Active"), makeProject("Old", "2026-01-02T00:00:00.000Z")];
  Object.assign(api, {
    listProjects: ({ includeArchived = false }: { includeArchived?: boolean } = {}) =>
      Promise.resolve(store.filter((p) => includeArchived || !p.archivedAt)),
    archiveProject: (id: string) => setArchived(id, "2026-01-03T00:00:00.000Z"),
    unarchiveProject: (id: string) => setArchived(id, undefined),
  });
});

function renderList() {
  render(<ProjectList onSelect={vi.fn()} />);
}

const list = () => screen.getByRole("list");
const showArchived = () => screen.getByRole("switch", { name: "Show archived" });

describe("ProjectList archiving", () => {
  it("hides archived projects by default", async () => {
    renderList();
    expect(await within(list()).findByRole("button", { name: "Active" })).toBeInTheDocument();
    expect(within(list()).queryByRole("button", { name: "Old" })).not.toBeInTheDocument();
    expect(showArchived()).not.toBeChecked();
  });

  it("shows archived projects, labelled, when the toggle is on", async () => {
    renderList();
    await within(list()).findByRole("button", { name: "Active" });

    fireEvent.click(showArchived());

    const old = await within(list()).findByRole("button", { name: "Old" });
    const row = old.closest("li");
    expect(row).not.toBeNull();
    expect(within(row as HTMLElement).getByText("Archived")).toBeInTheDocument();
  });

  it("archiving a project removes it from the default list", async () => {
    renderList();
    fireEvent.click(await screen.findByRole("button", { name: "Archive Active" }));

    await waitFor(() => {
      expect(within(list()).queryByRole("button", { name: "Active" })).not.toBeInTheDocument();
    });
  });

  it("unarchiving a project brings it back to the default list", async () => {
    renderList();
    fireEvent.click(showArchived());
    fireEvent.click(await screen.findByRole("button", { name: "Unarchive Old" }));
    await screen.findByRole("button", { name: "Archive Old" });

    fireEvent.click(showArchived());

    expect(await within(list()).findByRole("button", { name: "Old" })).toBeInTheDocument();
    expect(within(list()).queryByText("Archived")).not.toBeInTheDocument();
  });

  it("shows an error when archiving fails", async () => {
    Object.assign(api, {
      archiveProject: () => Promise.reject(new Error("Project not found")),
    });
    renderList();
    fireEvent.click(await screen.findByRole("button", { name: "Archive Active" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Project not found");
  });
});
