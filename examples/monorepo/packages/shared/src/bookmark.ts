// The contract between the web app and the API. Both sides import it from here,
// so a change to the shape of a bookmark is one change, checked on both sides.
import { z } from "zod";

/** Lower-case, trimmed, words joined by hyphens: " Dev Tools " -> "dev-tools". */
export function normaliseTag(tag: string): string {
  return tag.trim().toLowerCase().replace(/\s+/g, "-");
}

export const newBookmarkSchema = z.object({
  title: z.string().trim().min(1, "Title is required"),
  url: z.url("Enter a full link, starting with https://"),
  tag: z.string().transform(normaliseTag).pipe(z.string().min(1, "Tag is required")),
});

export const bookmarkSchema = z.object({
  id: z.string(),
  title: z.string(),
  url: z.url(),
  tag: z.string(),
  createdAt: z.iso.datetime(),
});

export type NewBookmark = z.input<typeof newBookmarkSchema>;
export type Bookmark = z.infer<typeof bookmarkSchema>;
