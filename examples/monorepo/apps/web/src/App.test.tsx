import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { App } from "./App";
import { ApiError, createBookmark, listBookmarks } from "./api/client";

vi.mock("./api/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./api/client")>()),
  createBookmark: vi.fn(),
  listBookmarks: vi.fn(),
}));

const saved = {
  id: "1",
  title: "Docs",
  url: "https://example.com",
  tag: "reading",
  createdAt: "2026-05-01T10:00:00.000Z",
};

describe("App", () => {
  it("adds a bookmark and shows the tag's list", async () => {
    vi.mocked(createBookmark).mockResolvedValue(saved);
    vi.mocked(listBookmarks).mockResolvedValue([saved]);
    render(<App />);
    await userEvent.type(screen.getByLabelText("Title"), "Docs");
    await userEvent.type(screen.getByLabelText("Link"), "https://example.com");
    await userEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(await screen.findByRole("link", { name: "Docs" })).toHaveAttribute(
      "href",
      "https://example.com",
    );
  });

  it("shows the API's reasons when it rejects the bookmark", async () => {
    vi.mocked(createBookmark).mockRejectedValue(new ApiError(["Title is required"]));
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Title is required");
  });
});
