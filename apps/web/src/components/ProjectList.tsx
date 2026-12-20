import type { Project } from "@taskboard/shared";
import { useState } from "react";
import { api } from "../api/client";
import { useAsync } from "../hooks/useAsync";
import { ErrorMessage } from "./ui/ErrorMessage";
import { Switch } from "./ui/Switch";

interface Props {
  selectedId?: string;
  onSelect: (id: string) => void;
}

export function ProjectList({ selectedId, onSelect }: Props) {
  const [showArchived, setShowArchived] = useState(false);
  const {
    data: projects,
    error,
    loading,
    reload,
  } = useAsync(() => api.listProjects({ includeArchived: showArchived }), [showArchived]);
  const [name, setName] = useState("");
  const [actionError, setActionError] = useState<Error>();

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    const project = await api.createProject({ name: name.trim() });
    setName("");
    await reload();
    onSelect(project.id);
  }

  async function toggleArchived(project: Project) {
    try {
      await (project.archivedAt
        ? api.unarchiveProject(project.id)
        : api.archiveProject(project.id));
      setActionError(undefined);
      await reload();
    } catch (e) {
      setActionError(e instanceof Error ? e : new Error(String(e)));
    }
  }

  return (
    <aside>
      <h2>Projects</h2>
      <Switch label="Show archived" checked={showArchived} onChange={setShowArchived} />
      <ErrorMessage error={error ?? actionError} />
      {loading && <p>Loading…</p>}
      <ul>
        {projects?.map((p) => {
          const action = p.archivedAt ? "Unarchive" : "Archive";
          return (
            <li key={p.id}>
              <button
                aria-current={p.id === selectedId}
                onClick={() => {
                  onSelect(p.id);
                }}
              >
                {p.name}
              </button>
              {p.archivedAt && <small>Archived</small>}
              <button
                aria-label={`${action} ${p.name}`}
                onClick={() => {
                  void toggleArchived(p);
                }}
              >
                {action}
              </button>
            </li>
          );
        })}
      </ul>
      <form onSubmit={create}>
        <input
          aria-label="New project name"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
          }}
        />
        <button type="submit">Add project</button>
      </form>
    </aside>
  );
}
