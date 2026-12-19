import { describe, expect, it } from "vitest";
import { isOverdue } from "./dates";

describe("isOverdue", () => {
  it("is overdue when the due date has passed", () => {
    expect(isOverdue({ dueDate: "2020-01-01", status: "todo" })).toBe(true);
  });

  it("is not overdue when the due date is in the future", () => {
    expect(isOverdue({ dueDate: "2999-01-01", status: "todo" })).toBe(false);
  });

  it("is never overdue once done", () => {
    expect(isOverdue({ dueDate: "2020-01-01", status: "done" })).toBe(false);
  });

  it("is not overdue without a due date", () => {
    expect(isOverdue({ status: "todo" })).toBe(false);
  });
});
