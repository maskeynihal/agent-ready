import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import type { Project } from "@taskboard/shared";
import { afterAll, beforeAll, describe, expect, inject, it, vi } from "vitest";
import { createTestTable, type TestTable } from "../../../../test/dynamodb/helpers";

// HTTP-level check of the archive endpoints and the list filter, against DynamoDB Local.
let table: TestTable;
let server: Server;
let base: string;

beforeAll(async () => {
  table = await createTestTable();
  vi.stubEnv("TABLE_NAME", table.tableName);
  vi.stubEnv("DYNAMODB_ENDPOINT", inject("dynamoEndpoint"));
  vi.stubEnv("AWS_REGION", "local");
  vi.stubEnv("AWS_ACCESS_KEY_ID", "local");
  vi.stubEnv("AWS_SECRET_ACCESS_KEY", "local");
  vi.resetModules();
  const { createApp } = await import("../app");
  server = createApp().listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://localhost:${String((server.address() as AddressInfo).port)}`;
});

afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
  await table.drop();
  vi.unstubAllEnvs();
});

async function call(method: string, path: string, body?: unknown) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: (await res.json()) as unknown };
}

const names = (body: unknown) => (body as Project[]).map((p) => p.name);

describe("project archiving over HTTP", () => {
  it("archives, hides, shows on request and unarchives a project", async () => {
    const created = (await call("POST", "/projects", { name: "Old launch" })).body as Project;
    await call("POST", "/projects", { name: "Current" });

    const archived = await call("POST", `/projects/${created.id}/archive`);
    expect(archived.status).toBe(200);
    expect((archived.body as Project).archivedAt).toEqual(expect.any(String));

    expect(names((await call("GET", "/projects")).body)).toEqual(["Current"]);
    expect(names((await call("GET", "/projects?includeArchived=false")).body)).toEqual(["Current"]);
    expect(names((await call("GET", "/projects?includeArchived=true")).body).sort()).toEqual([
      "Current",
      "Old launch",
    ]);

    const restored = await call("POST", `/projects/${created.id}/unarchive`);
    expect(restored.status).toBe(200);
    expect(restored.body).not.toHaveProperty("archivedAt");
    expect(names((await call("GET", "/projects")).body).sort()).toEqual(["Current", "Old launch"]);
  });

  it("rejects an unknown includeArchived value", async () => {
    expect((await call("GET", "/projects?includeArchived=yes")).status).toBe(400);
  });

  it("returns 404 when archiving or unarchiving a missing project", async () => {
    const missing = "00000000-0000-4000-8000-000000000000";
    expect((await call("POST", `/projects/${missing}/archive`)).status).toBe(404);
    expect((await call("POST", `/projects/${missing}/unarchive`)).status).toBe(404);
  });
});
