import { useState, type SubmitEvent } from "react";
import type { Bookmark } from "@bookmarks/shared";
import { ApiError, createBookmark, listBookmarks } from "./api/client";

export function App() {
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [tag, setTag] = useState("reading");
  const [errors, setErrors] = useState<string[]>([]);

  async function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      const saved = await createBookmark({ title, url, tag });
      setErrors([]);
      setTitle("");
      setUrl("");
      setBookmarks(await listBookmarks(saved.tag));
    } catch (err) {
      setErrors(err instanceof ApiError ? err.messages : ["Could not save the bookmark"]);
    }
  }

  return (
    <main>
      <h1>Bookmarks</h1>
      <form
        onSubmit={(e) => {
          void onSubmit(e);
        }}
      >
        <label>
          Title{" "}
          <input
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
            }}
          />
        </label>
        <label>
          Link{" "}
          <input
            value={url}
            onChange={(e) => {
              setUrl(e.target.value);
            }}
          />
        </label>
        <label>
          Tag{" "}
          <input
            value={tag}
            onChange={(e) => {
              setTag(e.target.value);
            }}
          />
        </label>
        <button type="submit">Add</button>
      </form>
      {errors.length > 0 && (
        <ul role="alert">
          {errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
      <ul aria-label="Bookmarks">
        {bookmarks.map((b) => (
          <li key={b.id}>
            <a href={b.url}>{b.title}</a>
          </li>
        ))}
      </ul>
    </main>
  );
}
