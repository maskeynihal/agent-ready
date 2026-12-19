import type { Task } from "./schemas";

/**
 * True when a task is past its due date and not done.
 * Due dates are calendar days, so a task is overdue only once the due day has
 * ended in the viewer's local time: never on the day it is due.
 */
export function isOverdue(task: Pick<Task, "dueDate" | "status">, now: Date = new Date()): boolean {
  if (!task.dueDate || task.status === "done") return false;
  // "YYYY-MM-DD" strings sort in date order, so compare them as strings.
  return task.dueDate < localCalendarDay(now);
}

/** The local calendar day of `date` as "YYYY-MM-DD". */
function localCalendarDay(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${String(date.getFullYear())}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** "Mon 3 Mar" style label for a due date. */
export function formatDueDate(dueDate: string): string {
  const [y, m, d] = dueDate.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}
