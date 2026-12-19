import { describe, expect, it } from "vitest";
import { buildUpdate } from "./update-expression";

describe("buildUpdate", () => {
  it("sets only defined fields", () => {
    expect(buildUpdate({ name: "A", description: undefined, updatedAt: "t" })).toEqual({
      UpdateExpression: "SET #name = :name, #updatedAt = :updatedAt",
      ExpressionAttributeNames: { "#name": "name", "#updatedAt": "updatedAt" },
      ExpressionAttributeValues: { ":name": "A", ":updatedAt": "t" },
    });
  });

  it("throws when there is nothing to set", () => {
    expect(() => buildUpdate({ a: undefined })).toThrow();
  });
});
