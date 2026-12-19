import { isArchived, type Project } from "@taskboard/shared";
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
  const [actionError, setActionError] = useState<Error>();
  const [name, setName] = useState("");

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
      if (isArchived(project)) await api.unarchiveProject(project.id);
      else await api.archiveProject(project.id);
      setActionError(undefined);
      await reload();
    } catch (e) {
      setActionError(e as Error);
    }
  }

  return (
    <aside>
      <h2>Projects</h2>
      <ErrorMessage error={error ?? actionError} />
      <Switch label="Show archived" checked={showArchived} onChange={setShowArchived} />
      {loading && <p>Loading…</p>}
      <ul>
        {projects?.map((p) => (
          <li key={p.id}>
            <button
              aria-current={p.id === selectedId}
              onClick={() => {
                onSelect(p.id);
              }}
            >
              {isArchived(p) ? `${p.name} (archived)` : p.name}
            </button>
            <button
              aria-label={`${isArchived(p) ? "Unarchive" : "Archive"} ${p.name}`}
              onClick={() => {
                void toggleArchived(p);
              }}
            >
              {isArchived(p) ? "Unarchive" : "Archive"}
            </button>
          </li>
        ))}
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
