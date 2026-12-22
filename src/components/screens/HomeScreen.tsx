import { useMemo } from "react";
import {
  AlertTriangle,
  BookOpen,
  Calendar,
  CheckCircle2,
  Circle,
  FileText,
  PenTool,
  Plus,
  Search,
  Sparkles,
} from "lucide-react";
import type { Doc } from "../../types/models";
import type { TaskItem } from "../../types/screens";
import { formatDocTitle } from "../../lib/format";
import { ResizableSplit } from "../ResizeHandle";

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

function toLocalIso(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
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
  const today = useMemo(() => new Date(), []);
  const todayIso = toLocalIso(today);

  const stats = useMemo(() => {
    const open = tasks.filter((t) => !t.done);
    const done = tasks.filter((t) => t.done);
    const overdue = open.filter((t) => t.dueDate && t.dueDate < todayIso);
    const dueToday = open.filter((t) => t.dueDate === todayIso || (!t.dueDate && t.group === "today"));
    const upcoming = open
      .filter((t) => t.dueDate && t.dueDate > todayIso)
      .sort((a, b) => (a.dueDate ?? "").localeCompare(b.dueDate ?? ""));
    const unscheduled = open.filter((t) => !t.dueDate);
    const completionPct = tasks.length > 0 ? Math.round((done.length / tasks.length) * 100) : 0;

    const prioHigh = open.filter((t) => t.priority === "high").length;
    const prioMed = open.filter((t) => t.priority === "medium").length;
    const prioLow = open.filter((t) => t.priority === "low").length;

    const statusCounts = {
      todo: tasks.filter((t) => !t.done && (t.status ?? "todo") === "todo").length,
      in_progress: tasks.filter((t) => !t.done && t.status === "in_progress").length,
      waiting: tasks.filter((t) => !t.done && t.status === "waiting").length,
      done: done.length,
    };

    const next7 = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i);
      const iso = toLocalIso(d);
      const count = open.filter((t) => t.dueDate === iso).length;
      return {
        iso,
        label: i === 0 ? "Today" : d.toLocaleDateString(undefined, { weekday: "short" }),
        day: d.getDate(),
        count,
        isToday: i === 0,
      };
    });
    const maxDayCount = Math.max(1, ...next7.map((d) => d.count));

    const privateCount = docs.filter((d) => d.isPrivate).length;

    return {
      open,
      done,
      overdue,
      dueToday,
      upcoming,
      unscheduled,
      completionPct,
      prioHigh,
      prioMed,
      prioLow,
      statusCounts,
      next7,
      maxDayCount,
      privateCount,
    };
  }, [tasks, docs, today, todayIso]);

  const recentDocs = docs.slice(0, 5);
  const attentionItems = [...stats.overdue, ...stats.dueToday].slice(0, 6);
  const prioTotal = Math.max(1, stats.prioHigh + stats.prioMed + stats.prioLow);
  const statusMax = Math.max(
    1,
    stats.statusCounts.todo,
    stats.statusCounts.in_progress,
    stats.statusCounts.waiting,
    stats.statusCounts.done,
  );

  return (
    <div className="screen-scroll">
      <div className="screen-inner">
        {/* Header */}
        <div className="screen-header">
          <div>
            <h1 className="screen-title">Home &amp; Briefing</h1>
            <p className="screen-subtitle">
              {today.toLocaleDateString(undefined, {
                weekday: "long",
                year: "numeric",
                month: "long",
                day: "numeric",
              })}{" "}
              · Live local data
            </p>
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

        {/* Clickable KPI Strip */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12 }}>
          <button
            type="button"
            className="ln-card"
            style={{ textAlign: "left", display: "flex", flexDirection: "column", gap: 6, cursor: "pointer" }}
            onClick={() => onNavigate("tasks")}
          >
            <span className="ln-stat-label">Open tasks</span>
            <span className="ln-stat-value">{stats.open.length}</span>
            <span className="ln-stat-label">
              {stats.completionPct}% completed · {stats.dueToday.length} due today
            </span>
          </button>

          <button
            type="button"
            className="ln-card"
            style={{
              textAlign: "left",
              display: "flex",
              flexDirection: "column",
              gap: 6,
              cursor: "pointer",
              borderColor: stats.overdue.length > 0 ? "var(--ln-color-warning-border)" : undefined,
            }}
            onClick={() => onNavigate("tasks")}
          >
            <span className="ln-stat-label">Overdue</span>
            <span className="ln-stat-value" style={stats.overdue.length > 0 ? { color: "#dc2626" } : undefined}>
              {stats.overdue.length}
            </span>
            <span className="ln-stat-label">{stats.unscheduled.length} unscheduled</span>
          </button>

          <button
            type="button"
            className="ln-card"
            style={{ textAlign: "left", display: "flex", flexDirection: "column", gap: 6, cursor: "pointer" }}
            onClick={() => onNavigate("workspace")}
          >
            <span className="ln-stat-label">Notes in vault</span>
            <span className="ln-stat-value">{docs.length}</span>
            <span className="ln-stat-label">{stats.privateCount} private excluded from AI</span>
          </button>

          <button
            type="button"
            className="ln-card"
            style={{ textAlign: "left", display: "flex", flexDirection: "column", gap: 6, cursor: "pointer" }}
            onClick={() => onNavigate("flashcards")}
          >
            <span className="ln-stat-label">Cards to review</span>
            <span className="ln-stat-value">{flashcardDueCount}</span>
            <span className="ln-stat-label">
              {flashcardDueCount > 0 ? "Open Study & Flashcards" : "All caught up"}
            </span>
          </button>
        </div>

        {/* Real Interactive Analytics Row */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 14 }}>
          {/* 7-Day Schedule Bar Chart */}
          <section className="ln-card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <h2 className="ln-card-title">Next 7 days</h2>
                <p className="ln-card-desc">Scheduled open tasks by day</p>
              </div>
              <button type="button" className="ln-btn ln-btn--ghost ln-btn--sm" onClick={() => onNavigate("tasks")}>
                <Calendar size={13} /> Calendar
              </button>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 6, alignItems: "end", height: 112, paddingTop: 10 }}>
              {stats.next7.map((d) => {
                const hPct = d.count > 0 ? Math.max(14, Math.round((d.count / stats.maxDayCount) * 100)) : 4;
                return (
                  <button
                    key={d.iso}
                    type="button"
                    title={`${d.iso}: ${d.count} ${d.count === 1 ? "task" : "tasks"}`}
                    onClick={() => onNavigate("tasks")}
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      gap: 4,
                      height: "100%",
                      justifyContent: "flex-end",
                      border: 0,
                      background: "transparent",
                      padding: 0,
                    }}
                  >
                    <span className="ln-stat-label" style={{ fontSize: 10 }}>
                      {d.count > 0 ? d.count : ""}
                    </span>
                    <div
                      style={{
                        width: "100%",
                        maxWidth: 28,
                        height: `${hPct}%`,
                        borderRadius: "4px 4px 2px 2px",
                        background: d.count === 0
                          ? "var(--ln-color-border)"
                          : d.isToday
                            ? "var(--ln-color-accent)"
                            : "color-mix(in srgb, var(--ln-color-accent) 62%, var(--ln-color-surface))",
                        transition: "height 180ms ease",
                      }}
                    />
                    <span
                      style={{
                        fontSize: 10,
                        fontWeight: d.isToday ? 600 : 400,
                        color: d.isToday ? "var(--ln-color-accent-text)" : "var(--ln-color-text-tertiary)",
                      }}
                    >
                      {d.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Task Status & Priority Breakdown */}
          <section className="ln-card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div>
              <h2 className="ln-card-title">Task breakdown</h2>
              <p className="ln-card-desc">Status counts &amp; open priority mix</p>
            </div>

            {tasks.length === 0 ? (
              <div className="ln-empty" style={{ padding: 18 }}>No tasks yet. Add tasks in Calendar &amp; Tasks.</div>
            ) : (
              <>
                {/* Stacked priority bar */}
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <div style={{ display: "flex", height: 10, borderRadius: 999, overflow: "hidden", background: "var(--ln-color-surface-hover)" }}>
                    {stats.prioHigh > 0 ? (
                      <div
                        title={`High: ${stats.prioHigh}`}
                        style={{ width: `${(stats.prioHigh / prioTotal) * 100}%`, background: "#dc2626" }}
                      />
                    ) : null}
                    {stats.prioMed > 0 ? (
                      <div
                        title={`Medium: ${stats.prioMed}`}
                        style={{ width: `${(stats.prioMed / prioTotal) * 100}%`, background: "#d97706" }}
                      />
                    ) : null}
                    {stats.prioLow > 0 ? (
                      <div
                        title={`Low: ${stats.prioLow}`}
                        style={{ width: `${(stats.prioLow / prioTotal) * 100}%`, background: "var(--ln-color-accent)" }}
                      />
                    ) : null}
                  </div>
                  <div style={{ display: "flex", gap: 12, fontSize: 11, color: "var(--ln-color-text-secondary)", flexWrap: "wrap" }}>
                    <span>● High: <strong>{stats.prioHigh}</strong></span>
                    <span>● Medium: <strong>{stats.prioMed}</strong></span>
                    <span>● Low: <strong>{stats.prioLow}</strong></span>
                  </div>
                </div>

                {/* Status bars */}
                <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8, alignItems: "end", height: 64 }}>
                  {(
                    [
                      ["To Do", stats.statusCounts.todo, "var(--ln-color-text-tertiary)"],
                      ["Active", stats.statusCounts.in_progress, "var(--ln-color-accent)"],
                      ["Waiting", stats.statusCounts.waiting, "#d97706"],
                      ["Done", stats.statusCounts.done, "#16a34a"],
                    ] as const
                  ).map(([label, val, color]) => (
                    <div key={label} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 3, height: "100%", justifyContent: "flex-end" }}>
                      <span style={{ fontSize: 10, fontWeight: 600 }}>{val}</span>
                      <div
                        style={{
                          width: "100%",
                          height: `${val > 0 ? Math.max(16, Math.round((val / statusMax) * 100)) : 6}%`,
                          borderRadius: 3,
                          background: color,
                          opacity: val > 0 ? 0.85 : 0.25,
                        }}
                      />
                      <span className="ln-stat-label" style={{ fontSize: 10 }}>{label}</span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </section>
        </div>

        {/* Actionable Attention + Quick Actions */}
        <ResizableSplit
          storageKey="ln:split:home"
          defaultRatio={0.64}
          minRatio={0.32}
          maxRatio={0.82}
          label="Resize attention queue and quick actions"
          first={
            <section className="ln-card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <h2 className="ln-card-title">Needs attention</h2>
                <button type="button" className="ln-btn ln-btn--ghost ln-btn--sm" onClick={() => onNavigate("tasks")}>
                  View all tasks
                </button>
              </div>
              {attentionItems.length === 0 ? (
                <div className="ln-empty">No overdue or due-today tasks. You’re all caught up!</div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  {attentionItems.map((task) => {
                    const isOverdue = Boolean(task.dueDate && task.dueDate < todayIso);
                    return (
                      <button
                        key={task.id}
                        type="button"
                        className="ln-list-row"
                        onClick={() => onToggleTask(task.id)}
                      >
                        <span style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                          {task.done ? (
                            <CheckCircle2 size={16} style={{ color: "var(--ln-color-success)" }} />
                          ) : isOverdue ? (
                            <AlertTriangle size={15} style={{ color: "#dc2626" }} />
                          ) : (
                            <Circle size={16} style={{ color: "var(--ln-color-text-tertiary)" }} />
                          )}
                          <span
                            style={{
                              textDecoration: task.done ? "line-through" : "none",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {task.title}
                          </span>
                        </span>
                        <span className={`ln-badge${isOverdue || task.priority === "high" ? " ln-badge--warning" : ""}`}>
                          {isOverdue ? `Overdue · ${task.dueDate}` : task.dueDate ?? "Today"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          }
          second={
            <section className="ln-card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <h2 className="ln-card-title">Quick actions</h2>
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <button type="button" className="ln-btn ln-btn--secondary" style={{ justifyContent: "flex-start" }} onClick={() => onNavigate("study-workspace")}>
                  <BookOpen size={15} />
                  <span>Open Study Workspace</span>
                </button>
                <button type="button" className="ln-btn ln-btn--secondary" style={{ justifyContent: "flex-start" }} onClick={() => onNavigate("whiteboard")}>
                  <PenTool size={15} />
                  <span>Open Whiteboard</span>
                </button>
                <button type="button" className="ln-btn ln-btn--secondary" style={{ justifyContent: "flex-start" }} onClick={() => onNavigate("context-inspector")}>
                  <Sparkles size={15} />
                  <span>Inspect AI Context</span>
                </button>
              </div>
            </section>
          }
        />

        {/* Recent Notes */}
        <section className="ln-card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h2 className="ln-card-title">Recent notes</h2>
            <button type="button" className="ln-btn ln-btn--ghost ln-btn--sm" onClick={() => onNavigate("workspace")}>
              Open editor
            </button>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            {recentDocs.length === 0 ? (
              <div className="ln-empty">No notes yet. Click <strong>New note</strong> to create one.</div>
            ) : (
              recentDocs.map((doc) => (
                <button key={doc.id} type="button" className="ln-list-row" onClick={() => onOpenDoc(doc.id)}>
                  <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <FileText size={15} style={{ color: "var(--ln-color-text-tertiary)" }} />
                    <span>{formatDocTitle(doc.title)}</span>
                    {doc.isPrivate ? <span className="ln-badge">Private</span> : null}
                  </span>
                  <span className="ln-stat-label">{doc.updatedLabel}</span>
                </button>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
