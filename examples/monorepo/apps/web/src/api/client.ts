// The only place the web app talks to the API.
import { bookmarkSchema, type Bookmark, type NewBookmark } from "@bookmarks/shared";

const baseUrl = import.meta.env.VITE_API_URL ?? "";

export class ApiError extends Error {
  override readonly name = "ApiError";
  constructor(readonly messages: string[]) {
    super(messages.join("; "));
  }
}

async function request(path: string, init?: RequestInit): Promise<unknown> {
  const res = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: { "content-type": "application/json" },
  });
  const body: unknown = await res.json();
  if (!res.ok) {
    const errors = (body as { errors?: unknown }).errors;
    throw new ApiError(
      Array.isArray(errors) ? errors.map(String) : [`Request failed (${String(res.status)})`],
    );
  }
  return body;
}

export async function listBookmarks(tag: string): Promise<Bookmark[]> {
  const body = await request(`/api/bookmarks?tag=${encodeURIComponent(tag)}`);
  return bookmarkSchema.array().parse(body);
}

export async function createBookmark(input: NewBookmark): Promise<Bookmark> {
  return bookmarkSchema.parse(
    await request("/api/bookmarks", { method: "POST", body: JSON.stringify(input) }),
  );
}
