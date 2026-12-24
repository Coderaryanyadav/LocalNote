import { useState, type FormEvent } from "react";
import { CalendarPlus, CheckCircle2, Circle, Plus, Trash2 } from "lucide-react";
import type { TaskItem } from "../../types/screens";

export type MatrixQuadrant = "do_now" | "decide" | "delegate" | "delete";

export const MATRIX_META: Record<
  MatrixQuadrant,
  {
    label: string;
    short: string;
    bg: string;
    border: string;
    accent: string;
    priority: TaskItem["priority"];
  }
> = {
  do_now: {
    label: "DO NOW",
    short: "Do Now",
    bg: "color-mix(in srgb, #16a34a 14%, var(--ln-color-surface))",
    border: "color-mix(in srgb, #16a34a 35%, var(--ln-color-border))",
    accent: "#15803d",
    priority: "high",
  },
  decide: {
    label: "DECIDE",
    short: "Decide",
    bg: "color-mix(in srgb, #2563eb 13%, var(--ln-color-surface))",
    border: "color-mix(in srgb, #2563eb 35%, var(--ln-color-border))",
    accent: "#1d4ed8",
    priority: "medium",
  },
  delegate: {
    label: "DELEGATE (SOMEONE ELSE)",
    short: "Delegate",
    bg: "color-mix(in srgb, #eab308 16%, var(--ln-color-surface))",
    border: "color-mix(in srgb, #eab308 40%, var(--ln-color-border))",
    accent: "#a16207",
    priority: "medium",
  },
  delete: {
    label: "DELETE",
    short: "Delete",
    bg: "color-mix(in srgb, #7c3aed 13%, var(--ln-color-surface))",
    border: "color-mix(in srgb, #7c3aed 35%, var(--ln-color-border))",
    accent: "#6d28d9",
    priority: "low",
  },
};

export function getTaskQuadrant(task: TaskItem): MatrixQuadrant {
  const tag = (task.attachments ?? []).find((a) => a.startsWith("matrix:"));
  if (tag === "matrix:do_now") return "do_now";
  if (tag === "matrix:decide") return "decide";
  if (tag === "matrix:delegate") return "delegate";
  if (tag === "matrix:delete") return "delete";
  if (task.priority === "high") return "do_now";
  if (task.priority === "low") return "delete";
  return "decide";
}

function setQuadrantAttachment(attachments: string[] | undefined, q: MatrixQuadrant): string[] {
  const cleaned = (attachments ?? []).filter((a) => !a.startsWith("matrix:"));
  return [...cleaned, `matrix:${q}`];
}

interface EisenhowerMatrixViewProps {
  tasks: TaskItem[];
  selectedDate: string;
  onAddTask: (task: Omit<TaskItem, "id">) => void;
  onUpdateTask: (task: TaskItem) => void;
  onToggleTask: (id: string) => void;
  onDeleteTask: (id: string) => void;
  onEditTask: (task: TaskItem) => void;
}

export function EisenhowerMatrixView({
  tasks,
  selectedDate,
  onAddTask,
  onUpdateTask,
  onToggleTask,
  onDeleteTask,
  onEditTask,
}: EisenhowerMatrixViewProps) {
  const [drafts, setDrafts] = useState<Record<MatrixQuadrant, string>>({
    do_now: "",
    decide: "",
    delegate: "",
    delete: "",
  });

  function handleAdd(e: FormEvent, q: MatrixQuadrant) {
    e.preventDefault();
    const title = drafts[q].trim();
    if (!title) return;
    onAddTask({
      title,
      description: "",
      group: q === "do_now" ? "today" : "upcoming",
      priority: MATRIX_META[q].priority,
      dueLabel: selectedDate,
      dueDate: q === "do_now" ? selectedDate : undefined,
      allDay: true,
      category: "internal",
      status: "todo",
      done: false,
      attachments: [`matrix:${q}`],
    });
    setDrafts((prev) => ({ ...prev, [q]: "" }));
  }

  function moveTask(task: TaskItem, q: MatrixQuadrant) {
    onUpdateTask({
      ...task,
      priority: MATRIX_META[q].priority,
      attachments: setQuadrantAttachment(task.attachments, q),
    });
  }

  function scheduleToday(task: TaskItem, q: MatrixQuadrant) {
    onUpdateTask({
      ...task,
      dueDate: selectedDate,
      dueLabel: selectedDate,
      allDay: task.startTime ? false : true,
      priority: MATRIX_META[q].priority,
      attachments: setQuadrantAttachment(task.attachments, q),
    });
  }

  function renderQuadrant(q: MatrixQuadrant) {
    const meta = MATRIX_META[q];
    const items = tasks.filter((t) => getTaskQuadrant(t) === q);

    return (
      <div
        style={{
          background: meta.bg,
          border: `1px solid ${meta.border}`,
          display: "flex",
          flexDirection: "column",
          minHeight: 240,
          overflow: "hidden",
        }}
      >
        <div
          style={{
            padding: "8px 12px",
            borderBottom: `1px solid ${meta.border}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            fontWeight: 700,
            fontSize: 12,
            letterSpacing: "0.04em",
            color: meta.accent,
          }}
        >
          <span>{meta.label}</span>
          <span style={{ fontFamily: "var(--ln-font-mono)", fontSize: 11 }}>{items.length}</span>
        </div>

        <form
          onSubmit={(e) => handleAdd(e, q)}
          style={{
            display: "flex",
            gap: 6,
            padding: "6px 10px",
            borderBottom: `1px solid ${meta.border}`,
          }}
        >
          <input
            className="ln-input"
            style={{ height: 28, fontSize: 12, background: "var(--ln-color-surface)" }}
            placeholder={`+ Add to ${meta.short}…`}
            value={drafts[q]}
            onChange={(e) => setDrafts((prev) => ({ ...prev, [q]: e.target.value }))}
          />
          <button
            type="submit"
            className="ln-btn ln-btn--secondary ln-btn--icon ln-btn--sm"
            style={{ height: 28, width: 28 }}
            disabled={!drafts[q].trim()}
            aria-label={`Add task to ${meta.short}`}
          >
            <Plus size={13} />
          </button>
        </form>

        <div style={{ flex: 1, overflowY: "auto", display: "flex", flexDirection: "column" }}>
          {items.length === 0 ? (
            <div
              style={{
                padding: 16,
                fontSize: 12,
                color: "var(--ln-color-text-tertiary)",
                fontStyle: "italic",
              }}
            >
              No items in {meta.short}.
            </div>
          ) : (
            items.map((t) => (
              <div
                key={t.id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  padding: "6px 10px",
                  borderBottom: `1px solid ${meta.border}`,
                  fontSize: 12.5,
                }}
              >
                <button
                  type="button"
                  onClick={() => onToggleTask(t.id)}
                  style={{
                    background: "none",
                    border: 0,
                    padding: 0,
                    cursor: "pointer",
                    display: "flex",
                    color: t.done ? meta.accent : "var(--ln-color-text-tertiary)",
                  }}
                  aria-label={t.done ? "Mark incomplete" : "Mark complete"}
                >
                  {t.done ? <CheckCircle2 size={14} /> : <Circle size={14} />}
                </button>
                <button
                  type="button"
                  onClick={() => onEditTask(t)}
                  style={{
                    flex: 1,
                    minWidth: 0,
                    textAlign: "left",
                    background: "none",
                    border: 0,
                    padding: 0,
                    cursor: "pointer",
                    color: "var(--ln-color-text-primary)",
                    textDecoration: t.done ? "line-through" : "none",
                    opacity: t.done ? 0.55 : 1,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {t.title}
                </button>
                {t.dueDate ? (
                  <span
                    style={{
                      fontFamily: "var(--ln-font-mono)",
                      fontSize: 10,
                      color: meta.accent,
                      flex: "none",
                    }}
                  >
                    {t.dueDate.slice(5)}
                  </span>
                ) : (
                  <button
                    type="button"
                    className="ln-btn ln-btn--ghost ln-btn--sm"
                    style={{ height: 22, fontSize: 10, padding: "0 5px", gap: 3, flex: "none" }}
                    title={`Schedule on ${selectedDate}`}
                    onClick={() => scheduleToday(t, q)}
                  >
                    <CalendarPlus size={11} /> Plan
                  </button>
                )}
                <select
                  aria-label="Move quadrant"
                  value={q}
                  onChange={(e) => moveTask(t, e.target.value as MatrixQuadrant)}
                  style={{
                    height: 22,
                    fontSize: 10,
                    borderRadius: 4,
                    border: `1px solid ${meta.border}`,
                    background: "var(--ln-color-surface)",
                    color: "var(--ln-color-text-secondary)",
                  }}
                >
                  <option value="do_now">Do Now</option>
                  <option value="decide">Decide</option>
                  <option value="delegate">Delegate</option>
                  <option value="delete">Delete</option>
                </select>
                <button
                  type="button"
                  className="ln-btn ln-btn--ghost ln-btn--icon ln-btn--sm"
                  style={{ width: 22, height: 22, flex: "none" }}
                  aria-label="Delete task"
                  onClick={() => onDeleteTask(t.id)}
                >
                  <Trash2 size={11} />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  return (
    <div style={{ flex: 1, overflow: "auto", padding: 14 }}>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "34px minmax(0, 1fr) minmax(0, 1fr)",
          gridTemplateRows: "auto minmax(240px, 1fr) minmax(240px, 1fr)",
          border: "1px solid var(--ln-color-border)",
          borderRadius: "var(--ln-radius-md)",
          overflow: "hidden",
          minHeight: 520,
        }}
      >
        <div style={{ background: "var(--ln-color-surface-sunken)", borderRight: "1px solid var(--ln-color-border)", borderBottom: "1px solid var(--ln-color-border)" }} />
        <div
          style={{
            padding: "10px 12px",
            textAlign: "center",
            fontWeight: 700,
            fontSize: 14,
            letterSpacing: "0.08em",
            background: "var(--ln-color-surface-sunken)",
            borderRight: "1px solid var(--ln-color-border)",
            borderBottom: "1px solid var(--ln-color-border)",
          }}
        >
          URGENT
        </div>
        <div
          style={{
            padding: "10px 12px",
            textAlign: "center",
            fontWeight: 700,
            fontSize: 14,
            letterSpacing: "0.08em",
            background: "var(--ln-color-surface-sunken)",
            borderBottom: "1px solid var(--ln-color-border)",
          }}
        >
          NOT URGENT
        </div>

        <div
          style={{
            writingMode: "vertical-rl",
            transform: "rotate(180deg)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontWeight: 700,
            fontSize: 12,
            letterSpacing: "0.14em",
            background: "var(--ln-color-surface-sunken)",
            borderLeft: "1px solid var(--ln-color-border)",
          }}
        >
          IMPORTANT
        </div>
        {renderQuadrant("do_now")}
        {renderQuadrant("decide")}

        <div
          style={{
            writingMode: "vertical-rl",
            transform: "rotate(180deg)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontWeight: 700,
            fontSize: 11,
            letterSpacing: "0.12em",
            background: "var(--ln-color-surface-sunken)",
            borderLeft: "1px solid var(--ln-color-border)",
          }}
        >
          NOT IMPORTANT
        </div>
        {renderQuadrant("delegate")}
        {renderQuadrant("delete")}
      </div>
    </div>
  );
}
