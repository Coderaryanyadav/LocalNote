import { useCallback, type Dispatch, type SetStateAction } from "react";
import type { TaskItem } from "../types/screens";
import { backend, isDesktopRuntime } from "../lib/backend";

function toLocalIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function taskToBackend(task: TaskItem, workspaceId: string) {
  return {
    id: task.id,
    workspace_id: workspaceId,
    project_id: task.projectId ?? null,
    doc_id: task.docId ?? null,
    title: task.title,
    description: task.description ?? "",
    priority: task.priority,
    due_date: task.dueDate ?? null,
    start_time: task.allDay ? null : (task.startTime ?? null),
    end_time: task.allDay ? null : (task.endTime ?? null),
    all_day: Boolean(task.allDay),
    assignee: task.assignee ?? "",
    category: task.category ?? "internal",
    status: task.done ? "done" : (task.status ?? "todo"),
    reminder: task.reminder ? task.reminder : null,
    recurrence: task.recurrence ?? "none",
    attachments: JSON.stringify(task.attachments ?? []),
    done: task.done,
  };
}

export function useTasks(
  workspaceId: string,
  setTasks: Dispatch<SetStateAction<TaskItem[]>>,
  showToast: (message: string) => void,
) {
  const toggleTask = useCallback(
    (id: string) => {
      setTasks((prev) =>
        prev.map((t) =>
          t.id === id ? { ...t, done: !t.done, status: !t.done ? "done" : "todo" } : t,
        ),
      );
      if (isDesktopRuntime()) {
        backend.toggleTask(id).catch((err) => {
          setTasks((prev) =>
            prev.map((t) =>
              t.id === id ? { ...t, done: !t.done, status: !t.done ? "done" : "todo" } : t,
            ),
          );
          showToast(
            `Failed to persist task toggle: ${err instanceof Error ? err.message : String(err)}`,
          );
        });
      }
    },
    [setTasks, showToast],
  );

  const addTask = useCallback(
    (input: string | Omit<TaskItem, "id">) => {
      const id = `t-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      const todayIso = toLocalIsoDate(new Date());
      const newTask: TaskItem =
        typeof input === "string"
          ? {
              id,
              title: input,
              description: "",
              group: "today",
              priority: "medium",
              dueLabel: todayIso,
              dueDate: todayIso,
              allDay: true,
              category: "internal",
              status: "todo",
              recurrence: "none",
              attachments: [],
              done: false,
            }
          : {
              ...input,
              id,
              dueLabel: input.dueDate ?? "Unscheduled",
              done: input.done || input.status === "done",
            };
      setTasks((prev) => [newTask, ...prev]);
      if (isDesktopRuntime()) {
        backend
          .createTask(taskToBackend(newTask, workspaceId))
          .then(() => showToast("Task saved to SQLite."))
          .catch((err) => {
            setTasks((prev) => prev.filter((t) => t.id !== id));
            showToast(
              `Failed to save task: ${err instanceof Error ? err.message : String(err)}`,
            );
          });
      } else {
        showToast(
          "Task added (browser preview state — run `npm run tauri dev` for SQLite persistence).",
        );
      }
    },
    [workspaceId, setTasks, showToast],
  );

  const updateTask = useCallback(
    (updated: TaskItem) => {
      const normalized: TaskItem = {
        ...updated,
        dueLabel: updated.dueDate ?? "Unscheduled",
        done: updated.done || updated.status === "done",
        status: updated.done ? "done" : (updated.status ?? "todo"),
      };
      let previous: TaskItem | undefined;
      setTasks((prev) =>
        prev.map((t) => {
          if (t.id === normalized.id) {
            previous = t;
            return normalized;
          }
          return t;
        }),
      );
      if (isDesktopRuntime()) {
        backend.updateTask(taskToBackend(normalized, workspaceId)).catch((err) => {
          if (previous) {
            const rollback = previous;
            setTasks((prev) => prev.map((t) => (t.id === rollback.id ? rollback : t)));
          }
          showToast(
            `Failed to update task: ${err instanceof Error ? err.message : String(err)}`,
          );
        });
      }
    },
    [workspaceId, setTasks, showToast],
  );

  const deleteTask = useCallback(
    (id: string) => {
      let removed: TaskItem | undefined;
      setTasks((prev) => {
        removed = prev.find((t) => t.id === id);
        return prev.filter((t) => t.id !== id);
      });
      if (isDesktopRuntime()) {
        backend
          .deleteTask(id)
          .then(() => showToast("Task deleted."))
          .catch((err) => {
            if (removed) {
              const restore = removed;
              setTasks((prev) => [restore, ...prev]);
            }
            showToast(
              `Failed to delete task: ${err instanceof Error ? err.message : String(err)}`,
            );
          });
      } else {
        showToast("Task deleted (browser preview state).");
      }
    },
    [setTasks, showToast],
  );

  return { toggleTask, addTask, updateTask, deleteTask };
}
