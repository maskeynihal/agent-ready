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

  // Due dates are calendar days. "now" is built from local-time parts so these
  // hold in any time zone the tests (or the user's browser) run in.
  it("is not overdue on the day it is due, even late in the day", () => {
    const task = { dueDate: "2026-12-19", status: "todo" } as const;
    expect(isOverdue(task, new Date(2026, 11, 19, 0, 1))).toBe(false);
    expect(isOverdue(task, new Date(2026, 11, 19, 12, 0))).toBe(false);
    expect(isOverdue(task, new Date(2026, 11, 19, 23, 59))).toBe(false);
  });

  it("is not overdue the evening before it is due", () => {
    expect(
      isOverdue({ dueDate: "2026-12-19", status: "todo" }, new Date(2026, 11, 18, 23, 0)),
    ).toBe(false);
  });

  it("becomes overdue at the start of the day after it is due", () => {
    expect(
      isOverdue({ dueDate: "2026-12-19", status: "doing" }, new Date(2026, 11, 20, 0, 0)),
    ).toBe(true);
  });
});
