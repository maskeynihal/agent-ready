import { describe, expect, it } from "vitest";
import { isOverdue } from "./dates";

/** A local wall-clock time on 19 Dec 2026, whatever the machine's time zone. */
const onDueDay = (hours: number, minutes = 0) => new Date(2026, 11, 19, hours, minutes);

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

  it.each([
    ["just after midnight", onDueDay(0, 1)],
    ["at midday", onDueDay(12)],
    ["just before midnight", onDueDay(23, 59)],
  ])("is not overdue on the due day itself, %s", (_label, now) => {
    expect(isOverdue({ dueDate: "2026-12-19", status: "todo" }, now)).toBe(false);
  });

  it("is not overdue the evening before the due day", () => {
    expect(isOverdue({ dueDate: "2026-12-20", status: "doing" }, onDueDay(20))).toBe(false);
  });

  it("is overdue from the first minute of the day after", () => {
    expect(isOverdue({ dueDate: "2026-12-18", status: "todo" }, onDueDay(0, 0))).toBe(true);
  });

  it("compares across month and year boundaries", () => {
    const newYearsDay = new Date(2027, 0, 1, 9);
    expect(isOverdue({ dueDate: "2026-12-31", status: "todo" }, newYearsDay)).toBe(true);
    expect(isOverdue({ dueDate: "2027-01-01", status: "todo" }, newYearsDay)).toBe(false);
  });
});
