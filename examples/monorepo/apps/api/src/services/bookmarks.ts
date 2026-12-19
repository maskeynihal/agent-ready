import { randomUUID } from "node:crypto";
import { newBookmarkSchema, normaliseTag, type Bookmark } from "@bookmarks/shared";
import type { BookmarkRepo } from "../db/bookmarks.js";
import { ValidationError } from "../lib/errors.js";

/** Check the input, give it an id and a time, and save it. */
export async function addBookmark(
  repo: Pick<BookmarkRepo, "put">,
  input: unknown,
  now: () => Date = () => new Date(),
): Promise<Bookmark> {
  const parsed = newBookmarkSchema.safeParse(input);
  if (!parsed.success) throw new ValidationError(parsed.error.issues.map((i) => i.message));
  const bookmark: Bookmark = { id: randomUUID(), createdAt: now().toISOString(), ...parsed.data };
  await repo.put(bookmark);
  return bookmark;
}

export async function listBookmarks(
  repo: Pick<BookmarkRepo, "listByTag">,
  tag: string,
): Promise<Bookmark[]> {
  const normalised = normaliseTag(tag);
  if (!normalised) throw new ValidationError(["Tag is required"]);
  return repo.listByTag(normalised);
}
