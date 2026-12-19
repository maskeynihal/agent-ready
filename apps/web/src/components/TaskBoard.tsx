import {
  TASK_STATUSES,
  formatDueDate,
  isOverdue,
  type Task,
  type TaskStatus,
} from "@taskboard/shared";
import { useState } from "react";
import { api } from "../api/client";
import { useAsync } from "../hooks/useAsync";
import { ErrorMessage } from "./ui/ErrorMessage";
import { Switch } from "./ui/Switch";

const LABELS: Record<TaskStatus, string> = { todo: "To do", doing: "Doing", done: "Done" };

export function TaskBoard({ projectId }: { projectId: string }) {
  const { data: tasks, error, reload } = useAsync(() => api.listTasks(projectId), [projectId]);
  const [hideDone, setHideDone] = useState(false);
  const [title, setTitle] = useState("");

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    await api.createTask(projectId, { title: title.trim() });
    setTitle("");
    await reload();
  }

  async function move(task: Task, status: TaskStatus) {
    await api.updateTask(projectId, task.id, { status });
    await reload();
  }

  const columns = hideDone ? TASK_STATUSES.filter((s) => s !== "done") : TASK_STATUSES;

  return (
    <section>
      <ErrorMessage error={error} />
      <Switch label="Hide done" checked={hideDone} onChange={setHideDone} />
      <div className="board">
        {columns.map((status) => (
          <div key={status} className="column">
            <h3>{LABELS[status]}</h3>
            {tasks
              ?.filter((t) => t.status === status)
              .map((t) => (
                <article key={t.id} className="card">
                  <p>{t.title}</p>
                  {t.dueDate && <small>Due {formatDueDate(t.dueDate)}</small>}
                  {isOverdue(t) && <strong className="overdue">Overdue</strong>}
                  <select
                    aria-label="Status"
                    value={t.status}
                    onChange={(e) => move(t, e.target.value as TaskStatus)}
                  >
                    {TASK_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {LABELS[s]}
                      </option>
                    ))}
                  </select>
                </article>
              ))}
          </div>
        ))}
      </div>
      <form onSubmit={add}>
        <input
          aria-label="New task title"
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
          }}
        />
        <button type="submit">Add task</button>
      </form>
    </section>
  );
}
