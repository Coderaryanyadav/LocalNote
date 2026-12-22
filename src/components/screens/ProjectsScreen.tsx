import { useState } from "react";
import { FileText, FolderPlus, Layers } from "lucide-react";
import type { Doc } from "../../data/sample";
import type { ProjectItem } from "../../data/sampleScreens";

interface ProjectsScreenProps {
  projects: ProjectItem[];
  docs: Doc[];
  onOpenDoc: (id: string) => void;
  onToast: (message: string) => void;
}

export function ProjectsScreen({ projects, docs, onOpenDoc, onToast }: ProjectsScreenProps) {
  const [filter, setFilter] = useState<"all" | "active" | "paused">("all");
  const [selectedId, setSelectedId] = useState<string>(projects[0]?.id ?? "");

  const visible = projects.filter((p) => (filter === "all" ? true : p.status === filter));
  const selected = visible.find((p) => p.id === selectedId) ?? visible[0];

  return (
    <div className="screen-scroll">
      <div className="screen-inner">
        <div className="screen-header">
          <div>
            <h1 className="screen-title">Projects &amp; Knowledge</h1>
            <p className="screen-subtitle">Group linked notes, milestones, and research threads locally.</p>
          </div>
          <div className="screen-actions">
            <div className="ln-tabs" role="tablist" aria-label="Filter projects">
              {(["all", "active", "paused"] as const).map((key) => (
                <button
                  key={key}
                  type="button"
                  className={`ln-tab${filter === key ? " is-active" : ""}`}
                  onClick={() => setFilter(key)}
                >
                  {key[0].toUpperCase() + key.slice(1)}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="ln-btn ln-btn--primary"
              onClick={() => onToast("New project creation uses sample state in this preview.")}
            >
              <FolderPlus size={14} />
              <span>New project</span>
            </button>
          </div>
        </div>

        <div className="ln-grid-main">
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {visible.length === 0 ? (
              <div className="ln-empty">
                <Layers size={20} />
                <div>No projects match this filter.</div>
              </div>
            ) : (
              visible.map((project) => (
                <button
                  key={project.id}
                  type="button"
                  className="ln-card"
                  style={{
                    textAlign: "left",
                    borderColor: selected?.id === project.id ? "var(--ln-color-accent-border)" : undefined,
                  }}
                  onClick={() => setSelectedId(project.id)}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center" }}>
                    <h2 className="ln-card-title">{project.name}</h2>
                    <span className={`ln-badge${project.status === "active" ? " ln-badge--accent" : ""}`}>
                      {project.status}
                    </span>
                  </div>
                  <p className="ln-card-desc" style={{ marginBottom: 12 }}>{project.description}</p>
                  <div className="ln-progress">
                    <div
                      className={`ln-progress-bar ${project.color === "accent" ? "" : project.color}`}
                      style={{ width: `${project.progress}%` }}
                    />
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8 }} className="ln-stat-label">
                    <span>{project.milestonesDone}/{project.milestones} milestones</span>
                    <span>Updated {project.updatedLabel}</span>
                  </div>
                </button>
              ))
            )}
          </div>

          {selected ? (
            <aside className="ln-card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div>
                <h2 className="ln-card-title">{selected.name}</h2>
                <p className="ln-card-desc">{selected.description}</p>
              </div>
              <div className="ln-stat-label" style={{ textTransform: "uppercase", letterSpacing: "0.05em" }}>
                Linked documents
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                {selected.docIds.map((docId) => {
                  const doc = docs.find((d) => d.id === docId);
                  if (!doc) return null;
                  return (
                    <button key={doc.id} type="button" className="ln-list-row" onClick={() => onOpenDoc(doc.id)}>
                      <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <FileText size={14} style={{ color: "var(--ln-color-text-tertiary)" }} />
                        <span>{doc.title}</span>
                      </span>
                      <span className="ln-stat-label">Open</span>
                    </button>
                  );
                })}
              </div>
            </aside>
          ) : null}
        </div>
      </div>
    </div>
  );
}
