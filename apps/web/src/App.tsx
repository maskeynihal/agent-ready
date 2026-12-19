import { useState } from "react";
import { ProjectList } from "./components/ProjectList";
import { TaskBoard } from "./components/TaskBoard";

export function App() {
  const [projectId, setProjectId] = useState<string>();
  return (
    <main className="layout">
      <ProjectList selectedId={projectId} onSelect={setProjectId} />
      {projectId ? <TaskBoard projectId={projectId} /> : <p>Pick a project.</p>}
    </main>
  );
}
