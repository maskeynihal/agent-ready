import type { Project } from "@taskboard/shared";
import { useState } from "react";
import { api } from "../api/client";
import { useAsync } from "../hooks/useAsync";
import { ErrorMessage } from "./ui/ErrorMessage";
import { Switch } from "./ui/Switch";

interface Props {
  selectedId?: string;
  onSelect: (id: string | undefined) => void;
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
      setActionError(undefined);
      if (project.archivedAt) {
        await api.unarchiveProject(project.id);
      } else {
        await api.archiveProject(project.id);
        // An archived project drops out of the list, so don't leave it open behind the user.
        if (project.id === selectedId && !showArchived) onSelect(undefined);
      }
      await reload();
    } catch (e) {
      setActionError(e as Error);
    }
  }

  return (
    <aside>
      <h2>Projects</h2>
      <Switch label="Show archived" checked={showArchived} onChange={setShowArchived} />
      <ErrorMessage error={error ?? actionError} />
      {loading && <p>Loading…</p>}
      <ul>
        {projects?.map((p) => (
          <li key={p.id} className={p.archivedAt ? "archived" : undefined}>
            <button
              aria-current={p.id === selectedId}
              onClick={() => {
                onSelect(p.id);
              }}
            >
              {p.name}
            </button>
            {p.archivedAt && <small className="badge">Archived</small>}
            <button
              type="button"
              aria-label={`${p.archivedAt ? "Unarchive" : "Archive"} ${p.name}`}
              onClick={() => void toggleArchived(p)}
            >
              {p.archivedAt ? "Unarchive" : "Archive"}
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
