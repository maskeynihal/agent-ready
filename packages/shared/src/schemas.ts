import { z } from "zod";

export const TASK_STATUSES = ["todo", "doing", "done"] as const;
export const TaskStatus = z.enum(TASK_STATUSES);
export type TaskStatus = z.infer<typeof TaskStatus>;

export const Project = z.object({
  id: z.string().uuid(),
  name: z.string().min(1).max(100),
  description: z.string().max(500).optional(),
  /** Set when the project is archived; archived projects are hidden from the list by default. */
  archivedAt: z.string().datetime().optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type Project = z.infer<typeof Project>;

export const CreateProjectInput = Project.pick({ name: true, description: true });
export type CreateProjectInput = z.infer<typeof CreateProjectInput>;

export const UpdateProjectInput = CreateProjectInput.partial();
export type UpdateProjectInput = z.infer<typeof UpdateProjectInput>;

/** Query string for GET /projects. Values arrive as strings, so "true" / "false" only. */
export const ListProjectsQuery = z.object({
  includeArchived: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
});
export type ListProjectsQuery = z.infer<typeof ListProjectsQuery>;

/** Due dates are calendar days, "YYYY-MM-DD", with no time zone. */
export const DueDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");

export const Task = z.object({
  id: z.string().uuid(),
  projectId: z.string().uuid(),
  title: z.string().min(1).max(200),
  status: TaskStatus,
  dueDate: DueDate.optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type Task = z.infer<typeof Task>;

export const CreateTaskInput = Task.pick({ title: true, dueDate: true }).extend({
  status: TaskStatus.default("todo"),
});
export type CreateTaskInput = z.infer<typeof CreateTaskInput>;

export const UpdateTaskInput = Task.pick({ title: true, status: true, dueDate: true }).partial();
export type UpdateTaskInput = z.infer<typeof UpdateTaskInput>;
