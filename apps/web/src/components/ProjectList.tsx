import { useState } from "react";
import { api } from "../api/client";
import { useAsync } from "../hooks/useAsync";
import { ErrorMessage } from "./ui/ErrorMessage";

interface Props {
  selectedId?: string;
  onSelect: (id: string) => void;
}

export function ProjectList({ selectedId, onSelect }: Props) {
  const { data: projects, error, loading, reload } = useAsync(() => api.listProjects(), []);
  const [name, setName] = useState("");

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    const project = await api.createProject({ name: name.trim() });
    setName("");
    await reload();
    onSelect(project.id);
  }

  return (
    <aside>
      <h2>Projects</h2>
      <ErrorMessage error={error} />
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
              {p.name}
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
