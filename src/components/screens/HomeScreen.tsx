import { BookOpen, CheckCircle2, Circle, FileText, Mic, Plus, Search, Sparkles } from "lucide-react";
import type { Doc } from "../../data/sample";
import type { TaskItem } from "../../data/sampleScreens";

interface HomeScreenProps {
  docs: Doc[];
  tasks: TaskItem[];
  flashcardDueCount: number;
  onToggleTask: (id: string) => void;
  onOpenDoc: (id: string) => void;
  onCreateDoc: () => void;
  onNavigate: (view: string) => void;
  onOpenSearch: () => void;
}

export function HomeScreen({
  docs,
  tasks,
  flashcardDueCount,
  onToggleTask,
  onOpenDoc,
  onCreateDoc,
  onNavigate,
  onOpenSearch,
}: HomeScreenProps) {
  const todayTasks = tasks.filter((t) => t.group === "today");
  const openCount = tasks.filter((t) => !t.done).length;
  const recentDocs = docs.slice(0, 5);

  return (
    <div className="screen-scroll">
      <div className="screen-inner">
        <div className="screen-header">
          <div>
            <h1 className="screen-title">Daily Briefing</h1>
            <p className="screen-subtitle">Tuesday, December 22, 2026 · LocalNote Studio</p>
          </div>
          <div className="screen-actions">
            <button type="button" className="ln-btn ln-btn--secondary" onClick={onOpenSearch}>
              <Search size={14} />
              <span>Search</span>
              <span className="ln-kbd">⌘K</span>
            </button>
            <button type="button" className="ln-btn ln-btn--primary" onClick={onCreateDoc}>
              <Plus size={14} />
              <span>New note</span>
            </button>
          </div>
        </div>

        <div className="ln-grid-3">
          <div className="ln-card">
            <div className="ln-stat-label">Open tasks</div>
            <div className="ln-stat-value" style={{ marginTop: 6 }}>{openCount}</div>
            <div className="ln-card-desc">{todayTasks.filter((t) => !t.done).length} due today</div>
          </div>
          <div className="ln-card">
            <div className="ln-stat-label">Notes in vault</div>
            <div className="ln-stat-value" style={{ marginTop: 6 }}>{docs.length}</div>
            <div className="ln-card-desc">{docs.filter((d) => d.isPrivate).length} private excluded from AI</div>
          </div>
          <div className="ln-card">
            <div className="ln-stat-label">Review queue</div>
            <div className="ln-stat-value" style={{ marginTop: 6 }}>{flashcardDueCount}</div>
            <button
              type="button"
              className="ln-btn ln-btn--ghost ln-btn--sm"
              style={{ marginTop: 6, paddingLeft: 0 }}
              onClick={() => onNavigate("flashcards")}
            >
              Start FSRS review →
            </button>
          </div>
        </div>

        <div className="ln-grid-main">
          <section className="ln-card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h2 className="ln-card-title">Due today</h2>
              <button type="button" className="ln-btn ln-btn--ghost ln-btn--sm" onClick={() => onNavigate("tasks")}>
                View all tasks
              </button>
            </div>
            {todayTasks.length === 0 ? (
              <div className="ln-empty">No tasks scheduled for today.</div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                {todayTasks.map((task) => (
                  <button
                    key={task.id}
                    type="button"
                    className="ln-list-row"
                    onClick={() => onToggleTask(task.id)}
                  >
                    <span style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                      {task.done ? (
                        <CheckCircle2 size={16} style={{ color: "var(--ln-color-success)" }} />
                      ) : (
                        <Circle size={16} style={{ color: "var(--ln-color-text-tertiary)" }} />
                      )}
                      <span
                        style={{
                          textDecoration: task.done ? "line-through" : "none",
                          color: task.done ? "var(--ln-color-text-tertiary)" : "var(--ln-color-text)",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {task.title}
                      </span>
                    </span>
                    <span className={`ln-badge${task.priority === "high" ? " ln-badge--warning" : ""}`}>
                      {task.dueLabel}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="ln-card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <h2 className="ln-card-title">Quick actions</h2>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <button type="button" className="ln-btn ln-btn--secondary" style={{ justifyContent: "flex-start" }} onClick={() => onNavigate("study-workspace")}>
                <BookOpen size={15} />
                <span>Open Study Workspace</span>
              </button>
              <button type="button" className="ln-btn ln-btn--secondary" style={{ justifyContent: "flex-start" }} onClick={() => onNavigate("audio")}>
                <Mic size={15} />
                <span>Audio Workspace</span>
              </button>
              <button type="button" className="ln-btn ln-btn--secondary" style={{ justifyContent: "flex-start" }} onClick={() => onNavigate("context-inspector")}>
                <Sparkles size={15} />
                <span>Inspect AI Context</span>
              </button>
            </div>
          </section>
        </div>

        <section className="ln-card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h2 className="ln-card-title">Recent documents</h2>
            <button type="button" className="ln-btn ln-btn--ghost ln-btn--sm" onClick={() => onNavigate("workspace")}>
              Open editor
            </button>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            {recentDocs.map((doc) => (
              <button key={doc.id} type="button" className="ln-list-row" onClick={() => onOpenDoc(doc.id)}>
                <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <FileText size={15} style={{ color: "var(--ln-color-text-tertiary)" }} />
                  <span>{doc.title}</span>
                  {doc.isPrivate ? <span className="ln-badge">Private</span> : null}
                </span>
                <span className="ln-stat-label">{doc.updatedLabel}</span>
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
