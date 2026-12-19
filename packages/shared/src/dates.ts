import type { Task } from "./schemas";

/** True when a task is past its due date and not done. */
export function isOverdue(task: Pick<Task, "dueDate" | "status">, now: Date = new Date()): boolean {
  if (!task.dueDate || task.status === "done") return false;
  return new Date(task.dueDate) < now;
}

/** "Mon 3 Mar" style label for a due date. */
export function formatDueDate(dueDate: string): string {
  const [y, m, d] = dueDate.split("-").map(Number);
  const date = new Date(y!, m! - 1, d!);
  return date.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}
