import { useState } from "react";
import { CheckSquare, FileText, Folder, Search, X } from "lucide-react";
import type { Doc } from "../../data/sample";
import type { ProjectItem, TaskItem } from "../../data/sampleScreens";

interface SemanticSearchModalProps {
  open: boolean;
  docs: Doc[];
  tasks: TaskItem[];
  projects: ProjectItem[];
  onClose: () => void;
  onOpenDoc: (id: string) => void;
  onNavigate: (view: string) => void;
}

export function SemanticSearchModal({
  open,
  docs,
  tasks,
  projects,
  onClose,
  onOpenDoc,
  onNavigate,
}: SemanticSearchModalProps) {
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<"all" | "notes" | "tasks" | "projects">("all");

  if (!open) return null;

  const q = query.trim().toLowerCase();
  const docHits = scope === "all" || scope === "notes"
    ? docs.filter((d) => !q || d.title.toLowerCase().includes(q) || d.content.toLowerCase().includes(q)).slice(0, 5)
    : [];
  const taskHits = scope === "all" || scope === "tasks"
    ? tasks.filter((t) => !q || t.title.toLowerCase().includes(q)).slice(0, 4)
    : [];
  const projectHits = scope === "all" || scope === "projects"
    ? projects.filter((p) => !q || p.name.toLowerCase().includes(q)).slice(0, 3)
    : [];
  const hasAny = docHits.length + taskHits.length + projectHits.length > 0;

  return (
    <div
      className="modal-scrim"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="search-modal" role="dialog" aria-modal="true" aria-label="Global semantic search">
        <div className="search-modal-input-row">
          <Search size={16} style={{ color: "var(--ln-color-text-tertiary)" }} />
          <input
            className="search-modal-input"
            autoFocus
            placeholder="Search notes, tasks, and projects…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button type="button" className="ln-btn ln-btn--ghost ln-btn--icon ln-btn--sm" aria-label="Close search" onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        <div style={{ display: "flex", gap: 6, padding: "8px 14px", borderBottom: "1px solid var(--ln-color-border-subtle)" }}>
          {(["all", "notes", "tasks", "projects"] as const).map((key) => (
            <button
              key={key}
              type="button"
              className={`ln-btn ln-btn--sm ${scope === key ? "ln-btn--secondary" : "ln-btn--ghost"}`}
              onClick={() => setScope(key)}
            >
              {key[0].toUpperCase() + key.slice(1)}
            </button>
          ))}
        </div>

        <div style={{ overflowY: "auto", padding: 10, display: "flex", flexDirection: "column", gap: 4 }}>
          {!hasAny ? (
            <div className="ln-empty" style={{ margin: 8 }}>No matches found for “{query}”.</div>
          ) : null}

          {docHits.map((doc) => (
            <button
              key={doc.id}
              type="button"
              className="ln-list-row"
              onClick={() => {
                onOpenDoc(doc.id);
                onClose();
              }}
            >
              <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <FileText size={14} style={{ color: "var(--ln-color-text-tertiary)" }} />
                <span>{doc.title}</span>
              </span>
              <span className="ln-badge">Note</span>
            </button>
          ))}

          {taskHits.map((task) => (
            <button
              key={task.id}
              type="button"
              className="ln-list-row"
              onClick={() => {
                onNavigate("tasks");
                onClose();
              }}
            >
              <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <CheckSquare size={14} style={{ color: "var(--ln-color-text-tertiary)" }} />
                <span>{task.title}</span>
              </span>
              <span className="ln-badge">Task</span>
            </button>
          ))}

          {projectHits.map((project) => (
            <button
              key={project.id}
              type="button"
              className="ln-list-row"
              onClick={() => {
                onNavigate("projects");
                onClose();
              }}
            >
              <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <Folder size={14} style={{ color: "var(--ln-color-text-tertiary)" }} />
                <span>{project.name}</span>
              </span>
              <span className="ln-badge">Project</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
