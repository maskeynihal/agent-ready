import type { Task } from "./schemas";

/** Today's calendar day as "YYYY-MM-DD", in the local time zone of `now`. */
function localDay(now: Date): string {
  const y = String(now.getFullYear()).padStart(4, "0");
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * True when a task is past its due date and not done.
 *
 * Due dates are calendar days with no time zone, so a task stays on time for
 * the whole of its due day and becomes overdue only from the next local day.
 */
export function isOverdue(task: Pick<Task, "dueDate" | "status">, now: Date = new Date()): boolean {
  if (!task.dueDate || task.status === "done") return false;
  // "YYYY-MM-DD" strings sort in calendar order.
  return task.dueDate < localDay(now);
}

/** "Mon 3 Mar" style label for a due date. */
export function formatDueDate(dueDate: string): string {
  const [y, m, d] = dueDate.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}
