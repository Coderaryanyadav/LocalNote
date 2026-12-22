import { useState, type FormEvent } from "react";
import { Calendar, CheckCircle2, Circle, Plus } from "lucide-react";
import type { CalendarEvent, TaskItem } from "../../data/sampleScreens";

interface TasksCalendarScreenProps {
  tasks: TaskItem[];
  events: CalendarEvent[];
  onToggleTask: (id: string) => void;
  onAddTask: (title: string) => void;
  onOpenDoc: (id: string) => void;
}

const WEEK_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const DEC_DAYS = [21, 22, 23, 24, 25, 26, 27];

export function TasksCalendarScreen({
  tasks,
  events,
  onToggleTask,
  onAddTask,
  onOpenDoc,
}: TasksCalendarScreenProps) {
  const [tab, setTab] = useState<"tasks" | "calendar">("tasks");
  const [newTitle, setNewTitle] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "open" | "done">("all");

  const filtered = tasks.filter((t) =>
    statusFilter === "all" ? true : statusFilter === "done" ? t.done : !t.done,
  );

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = newTitle.trim();
    if (!trimmed) return;
    onAddTask(trimmed);
    setNewTitle("");
  }

  return (
    <div className="screen-scroll">
      <div className="screen-inner">
        <div className="screen-header">
          <div>
            <h1 className="screen-title">Tasks &amp; Calendar</h1>
            <p className="screen-subtitle">Local task queue paired with your weekly schedule.</p>
          </div>
          <div className="ln-tabs" role="tablist">
            <button type="button" className={`ln-tab${tab === "tasks" ? " is-active" : ""}`} onClick={() => setTab("tasks")}>
              Tasks ({tasks.filter((t) => !t.done).length})
            </button>
            <button type="button" className={`ln-tab${tab === "calendar" ? " is-active" : ""}`} onClick={() => setTab("calendar")}>
              Calendar
            </button>
          </div>
        </div>

        {tab === "tasks" ? (
          <>
            <form onSubmit={handleSubmit} className="ln-card" style={{ display: "flex", gap: 8 }}>
              <input
                className="ln-input"
                placeholder="Add a local task…"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
              />
              <button type="submit" className="ln-btn ln-btn--primary" disabled={!newTitle.trim()}>
                <Plus size={14} />
                <span>Add</span>
              </button>
            </form>

            <div style={{ display: "flex", gap: 6 }}>
              {(["all", "open", "done"] as const).map((key) => (
                <button
                  key={key}
                  type="button"
                  className={`ln-btn ln-btn--sm ${statusFilter === key ? "ln-btn--secondary" : "ln-btn--ghost"}`}
                  onClick={() => setStatusFilter(key)}
                >
                  {key[0].toUpperCase() + key.slice(1)}
                </button>
              ))}
            </div>

            <div className="ln-card" style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              {filtered.length === 0 ? (
                <div className="ln-empty">No tasks match this filter.</div>
              ) : (
                filtered.map((task) => (
                  <div key={task.id} className="ln-list-row">
                    <button
                      type="button"
                      style={{ display: "flex", alignItems: "center", gap: 10, border: 0, background: "transparent", padding: 0, textAlign: "left", flex: 1 }}
                      onClick={() => onToggleTask(task.id)}
                    >
                      {task.done ? (
                        <CheckCircle2 size={16} style={{ color: "var(--ln-color-success)" }} />
                      ) : (
                        <Circle size={16} style={{ color: "var(--ln-color-text-tertiary)" }} />
                      )}
                      <span style={{ textDecoration: task.done ? "line-through" : "none" }}>{task.title}</span>
                    </button>
                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      {task.docId ? (
                        <button type="button" className="ln-btn ln-btn--ghost ln-btn--sm" onClick={() => onOpenDoc(task.docId!)}>
                          Note
                        </button>
                      ) : null}
                      <span className={`ln-badge${task.priority === "high" ? " ln-badge--warning" : ""}`}>
                        {task.dueLabel}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </>
        ) : (
          <div className="ln-card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <span style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 600 }}>
                <Calendar size={15} />
                Week of Dec 21–27, 2026
              </span>
              <button type="button" className="ln-btn ln-btn--secondary ln-btn--sm" onClick={() => onOpenDoc("daily-22")}>
                Open today’s daily note
              </button>
            </div>
            <div className="cal-grid">
              {DEC_DAYS.map((day, i) => {
                const dayEvents = events.filter((ev) => ev.day === day);
                const isToday = day === 22;
                return (
                  <div key={day} className={`cal-cell${isToday ? " is-today" : ""}`}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 600 }}>
                      <span>{WEEK_DAYS[i]}</span>
                      <span>{day}</span>
                    </div>
                    {dayEvents.map((ev) => (
                      <div key={ev.id} className={`ln-badge${ev.kind === "deadline" ? " ln-badge--warning" : " ln-badge--accent"}`} style={{ height: "auto", padding: "3px 5px", whiteSpace: "normal" }}>
                        {ev.time} · {ev.title}
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
