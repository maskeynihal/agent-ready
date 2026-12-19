import { describe, expect, it, vi } from "vitest";
import { createApp } from "./app.js";

function setup() {
  const repo = { put: vi.fn(() => Promise.resolve()), listByTag: vi.fn(() => Promise.resolve([])) };
  const app = createApp({ repo, webOrigin: "https://web.example.com" });
  return { app, repo };
}

describe("API routes", () => {
  it("answers the health check", async () => {
    const res = await setup().app.request("/health");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });

  it("creates a bookmark and answers 201", async () => {
    const { app, repo } = setup();
    const res = await app.request("/api/bookmarks", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: "Docs", url: "https://example.com", tag: "reading" }),
    });
    expect(res.status).toBe(201);
    expect(repo.put).toHaveBeenCalledOnce();
  });

  it("answers 400 with the reasons for bad input", async () => {
    const res = await setup().app.request("/api/bookmarks", {
      method: "POST",
      body: JSON.stringify({ title: "Docs", url: "https://example.com", tag: " " }),
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as { errors: string[] };
    expect(body.errors).toEqual(["Tag is required"]);
  });

  it("answers 400 when the body is not JSON", async () => {
    const res = await setup().app.request("/api/bookmarks", { method: "POST", body: "nope" });
    expect(res.status).toBe(400);
  });

  it("allows the configured web origin to call it", async () => {
    const res = await setup().app.request("/api/bookmarks?tag=reading", {
      headers: { origin: "https://web.example.com" },
    });
    expect(res.headers.get("access-control-allow-origin")).toBe("https://web.example.com");
  });
});
