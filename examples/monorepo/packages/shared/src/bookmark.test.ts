import { describe, expect, it } from "vitest";
import { newBookmarkSchema, normaliseTag } from "./bookmark.js";

describe("normaliseTag", () => {
  it("lower-cases, trims and hyphenates", () => {
    expect(normaliseTag("  Dev Tools ")).toBe("dev-tools");
  });
});

describe("newBookmarkSchema", () => {
  it("accepts a valid bookmark and normalises the tag", () => {
    const parsed = newBookmarkSchema.parse({
      title: " Docs ",
      url: "https://example.com",
      tag: "Reading List",
    });
    expect(parsed).toEqual({ title: "Docs", url: "https://example.com", tag: "reading-list" });
  });

  it("rejects a blank title, a bad link and a blank tag", () => {
    const result = newBookmarkSchema.safeParse({ title: " ", url: "example", tag: "  " });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((i) => i.message)).toEqual([
      "Title is required",
      "Enter a full link, starting with https://",
      "Tag is required",
    ]);
  });
});
