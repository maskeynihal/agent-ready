import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestTable, type TestTable } from "../../../../test/dynamodb/helpers.js";
import { bookmarkRepo } from "./bookmarks.js";
import { keys } from "./keys.js";

let table: TestTable;
beforeAll(async () => {
  table = await createTestTable();
});
afterAll(async () => {
  await table.drop();
});

const bookmark = (id: string, tag: string, createdAt: string) => ({
  id,
  title: `Bookmark ${id}`,
  url: "https://example.com",
  tag,
  createdAt,
});

describe("bookmarkRepo", () => {
  it("round-trips a bookmark by id", async () => {
    const repo = bookmarkRepo(table.doc, table.tableName);
    const saved = bookmark("b1", "docs", "2026-01-01T00:00:00.000Z");
    await repo.put(saved);
    expect(await repo.get("b1")).toEqual(saved);
    expect(await repo.get("missing")).toBeUndefined();
  });

  it("lists one tag, newest first, from seeded data", async () => {
    const seed = (id: string, tag: string, createdAt: string) => ({
      ...keys.bookmark(id),
      ...keys.byTag(tag, createdAt),
      ...bookmark(id, tag, createdAt),
    });
    await table.seed([
      seed("old", "tools", "2026-01-01T00:00:00.000Z"),
      seed("new", "tools", "2026-03-01T00:00:00.000Z"),
      seed("other", "music", "2026-02-01T00:00:00.000Z"),
    ]);
    const repo = bookmarkRepo(table.doc, table.tableName);
    expect((await repo.listByTag("tools")).map((b) => b.id)).toEqual(["new", "old"]);
  });
});
