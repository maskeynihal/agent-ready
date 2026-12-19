import { describe, expect, it, vi } from "vitest";
import { addBookmark, listBookmarks } from "./bookmarks.js";

describe("addBookmark", () => {
  const now = () => new Date("2026-05-01T10:00:00.000Z");

  it("saves a cleaned-up bookmark with an id and a time", async () => {
    const repo = { put: vi.fn(() => Promise.resolve()) };
    const saved = await addBookmark(
      repo,
      { title: " Docs ", url: "https://example.com", tag: "Dev Tools" },
      now,
    );
    expect(saved).toMatchObject({
      title: "Docs",
      tag: "dev-tools",
      createdAt: "2026-05-01T10:00:00.000Z",
    });
    expect(saved.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(repo.put).toHaveBeenCalledWith(saved);
  });

  it("rejects bad input without saving", async () => {
    const repo = { put: vi.fn(() => Promise.resolve()) };
    await expect(addBookmark(repo, { title: "", url: "nope", tag: "x" }, now)).rejects.toThrow(
      "Title is required",
    );
    expect(repo.put).not.toHaveBeenCalled();
  });
});

describe("listBookmarks", () => {
  it("normalises the tag before asking the repository", async () => {
    const repo = { listByTag: vi.fn(() => Promise.resolve([])) };
    await listBookmarks(repo, " Dev Tools ");
    expect(repo.listByTag).toHaveBeenCalledWith("dev-tools");
  });

  it("rejects a blank tag", async () => {
    const repo = { listByTag: vi.fn(() => Promise.resolve([])) };
    await expect(listBookmarks(repo, "  ")).rejects.toThrow("Tag is required");
  });
});
