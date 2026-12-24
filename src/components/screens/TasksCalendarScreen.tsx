import { useEffect, useMemo, useRef, useState, type DragEvent, type FormEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import {
  AlertTriangle,
  Calendar as CalendarIcon,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  ExternalLink,
  PanelLeft,
  Paperclip,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Settings2,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type { Doc } from "../../types/models";
import type {
  CalendarEvent,
  TaskCategory,
  ProjectItem,
  TaskItem,
  TaskRecurrence,
  TaskStatus,
} from "../../types/screens";
import {
  useCalendarLayout,
  WIDGET_MAP,
  WIDGET_REGISTRY,
  type CalendarWidgetId,
} from "../../hooks/useCalendarLayout";
import { clamp, usePersistentState } from "../../lib/hooks";
import { getLucideIcon, IconPicker } from "../IconPicker";
import { ResizeHandle } from "../ResizeHandle";
import { EisenhowerMatrixView } from "./EisenhowerMatrixView";

type CalendarView = "day" | "week" | "month" | "matrix";
type OverviewKey = "all" | "today" | "upcoming" | "overdue" | "completed" | "unscheduled";

interface TasksCalendarScreenProps {
  workspaceId?: string;
  tasks: TaskItem[];
  events: CalendarEvent[];
  projects: ProjectItem[];
  docs: Doc[];
  onToggleTask: (id: string) => void;
  onAddTask: (task: Omit<TaskItem, "id">) => void;
  onUpdateTask: (task: TaskItem) => void;
  onDeleteTask: (id: string) => void;
  onOpenDoc: (id: string) => void;
  onOpenCase: (projectId: string) => void;
  onOpenPlanner?: () => void;
}

const HOUR_HEIGHT = 52;

const CATEGORY_META: Record<
  TaskCategory,
  { label: string; short: string; critical?: boolean }
> = {
  hearing: { label: "Class / Lesson", short: "Class" },
  filing_deadline: { label: "Due Date", short: "Due", critical: true },
  limitation: { label: "Exam / Test", short: "Exam", critical: true },
  client_meeting: { label: "Group Study", short: "Group" },
  document_prep: { label: "Writing / Essay", short: "Writing" },
  research: { label: "Reading", short: "Reading" },
  follow_up: { label: "Review", short: "Review" },
  internal: { label: "Personal", short: "Personal" },
};

const STATUS_LABELS: Record<TaskStatus, string> = {
  todo: "To Do",
  in_progress: "In Progress",
  waiting: "Waiting",
  done: "Completed",
};

const REMINDER_OPTIONS = [
  { value: "", label: "No reminder" },
  { value: "15m", label: "15 minutes before" },
  { value: "1h", label: "1 hour before" },
  { value: "1d", label: "1 day before" },
  { value: "1w", label: "1 week before" },
];

/* ---------- Local-timezone date helpers ---------- */
function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function addDays(date: Date, delta: number): Date {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate() + delta);
  return next;
}

function startOfWeek(date: Date, weekStartsMonday: boolean): Date {
  const day = date.getDay(); // 0=Sun..6=Sat
  const diff = weekStartsMonday ? (day === 0 ? -6 : 1 - day) : -day;
  return addDays(date, diff);
}

function minutesFromTime(hhmm?: string): number {
  if (!hhmm) return 9 * 60;
  const [h, m] = hhmm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

function timeFromMinutes(total: number): string {
  const clamped = clamp(Math.round(total), 0, 23 * 60 + 55);
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function formatHour(hour: number): string {
  if (hour === 0) return "12 AM";
  if (hour < 12) return `${hour} AM`;
  if (hour === 12) return "12 PM";
  return `${hour - 12} PM`;
}

function formatMonthYear(date: Date): string {
  return date.toLocaleDateString(undefined, { month: "long", year: "numeric" });
}

function formatShortDate(iso: string): string {
  const d = parseIsoDate(iso);
  return d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

function buildMonthCells(anchor: Date, weekStartsMonday: boolean): { date: Date; outside: boolean }[] {
  const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  const gridStart = startOfWeek(first, weekStartsMonday);
  return Array.from({ length: 42 }, (_, idx) => {
    const d = addDays(gridStart, idx);
    return { date: d, outside: d.getMonth() !== anchor.getMonth() };
  });
}

function getCategory(task: TaskItem): TaskCategory {
  return task.category && task.category in CATEGORY_META ? task.category : "internal";
}

function getStatus(task: TaskItem): TaskStatus {
  if (task.done) return "done";
  return task.status ?? "todo";
}

interface ModalDraft {
  id: string | null;
  title: string;
  description: string;
  dueDate: string;
  startTime: string;
  endTime: string;
  allDay: boolean;
  projectId: string;
  docId: string;
  assignee: string;
  priority: "high" | "medium" | "low";
  category: TaskCategory;
  status: TaskStatus;
  reminder: string;
  recurrence: TaskRecurrence;
  attachments: string[];
  done: boolean;
}

export function TasksCalendarScreen({
  workspaceId = "studio",
  tasks,
  events,
  projects,
  docs,
  onToggleTask,
  onAddTask,
  onUpdateTask,
  onDeleteTask,
  onOpenDoc,
  onOpenCase,
  onOpenPlanner,
}: TasksCalendarScreenProps) {
  const {
    layout,
    reorder,
    addWidget,
    removeWidget,
    setWidgetIcon,
    setDensity,
    setSidebarVisible,
    resetLayout,
    persistCurrent,
  } = useCalendarLayout(workspaceId);
  const [editMode, setEditMode] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [iconPickerWidgetId, setIconPickerWidgetId] = useState<CalendarWidgetId | null>(null);
  const [dragWidgetId, setDragWidgetId] = useState<CalendarWidgetId | null>(null);
  const [widgetDrop, setWidgetDrop] = useState<{ id: CalendarWidgetId; pos: "above" | "below" } | null>(null);
  const longPressTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (longPressTimerRef.current) {
        window.clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = null;
      }
    };
  }, []);
  const longPressStartRef = useRef<{ x: number; y: number } | null>(null);
  const todayIso = toIsoDate(new Date());
  const [sidebarWidth, setSidebarWidth] = usePersistentState<number>("ln:cal-sidebar-w", 268);
  const [view, setView] = usePersistentState<CalendarView>("ln:cal-view", "week");
  const [weekStartsMonday, setWeekStartsMonday] = usePersistentState<boolean>("ln:cal-mon-start", true);
  const [showCompleted, setShowCompleted] = usePersistentState<boolean>("ln:cal-show-done", true);
  const [startHour, setStartHour] = usePersistentState<number>("ln:cal-start-hr", 7);
  const [endHour, setEndHour] = usePersistentState<number>("ln:cal-end-hr", 23);

  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  const [miniMonth, setMiniMonth] = useState<Date>(() => new Date());
  const [overview, setOverview] = useState<OverviewKey>("all");
  const [search, setSearch] = useState("");
  const [quickTitle, setQuickTitle] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Filters
  const [filterAssignee, setFilterAssignee] = useState("");
  const [filterCase, setFilterCase] = useState("");
  const [filterPriority, setFilterPriority] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [filterCategory, setFilterCategory] = useState("");

  // Drag / Resize / Modal
  const [dragTaskId, setDragTaskId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [modalDraft, setModalDraft] = useState<ModalDraft | null>(null);
  const [attachmentInput, setAttachmentInput] = useState("");
  const [nowMinutes, setNowMinutes] = useState(() => {
    const n = new Date();
    return n.getHours() * 60 + n.getMinutes();
  });

  const resizingRef = useRef<{
    task: TaskItem;
    startY: number;
    origEndMin: number;
    startMin: number;
  } | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const n = new Date();
      setNowMinutes(n.getHours() * 60 + n.getMinutes());
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  // Keyboard shortcuts: Cmd/Ctrl+Shift+E edit mode; t=Today; d/w/m/a views; ArrowLeft/Right navigate.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const inInput = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "e") {
        e.preventDefault();
        setEditMode((prev) => !prev);
        return;
      }
      if (e.key === "Escape" && editMode && !libraryOpen && !iconPickerWidgetId) {
        setEditMode(false);
        persistCurrent();
        return;
      }
      if (inInput || modalDraft || libraryOpen || iconPickerWidgetId || e.metaKey || e.ctrlKey || e.altKey) {
        return;
      }
      const k = e.key.toLowerCase();
      if (k === "t") {
        goToday();
      } else if (k === "d") {
        setView("day");
      } else if (k === "w") {
        setView("week");
      } else if (k === "m") {
        setView("month");
      } else if (k === "a") {
        setView("matrix");
      } else if (e.key === "ArrowLeft") {
        navigatePeriod(-1);
      } else if (e.key === "ArrowRight") {
        navigatePeriod(1);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [editMode, libraryOpen, iconPickerWidgetId, modalDraft, persistCurrent, view, selectedDate]); // eslint-disable-line react-hooks/exhaustive-deps

  function cancelLongPress() {
    if (longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    longPressStartRef.current = null;
  }

  function handleWidgetPointerDown(e: ReactPointerEvent) {
    if (editMode) return;
    const tag = (e.target as HTMLElement).tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    longPressStartRef.current = { x: e.clientX, y: e.clientY };
    cancelLongPress();
    longPressStartRef.current = { x: e.clientX, y: e.clientY };
    longPressTimerRef.current = window.setTimeout(() => {
      setEditMode(true);
      longPressTimerRef.current = null;
    }, 650);
  }

  function handleWidgetPointerMove(e: ReactPointerEvent) {
    if (!longPressStartRef.current || !longPressTimerRef.current) return;
    const dx = Math.abs(e.clientX - longPressStartRef.current.x);
    const dy = Math.abs(e.clientY - longPressStartRef.current.y);
    if (dx > 8 || dy > 8) cancelLongPress();
  }

  useEffect(() => {
    function onPointerMove(e: PointerEvent) {
      const r = resizingRef.current;
      if (!r) return;
      const deltaMin = Math.round(((e.clientY - r.startY) / HOUR_HEIGHT) * 60 / 15) * 15;
      const nextEnd = clamp(r.origEndMin + deltaMin, r.startMin + 15, 23 * 60 + 55);
      onUpdateTask({
        ...r.task,
        endTime: timeFromMinutes(nextEnd),
      });
    }
    function onPointerUp() {
      if (resizingRef.current) {
        resizingRef.current = null;
        document.body.classList.remove("is-resizing-row");
      }
    }
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
    };
  }, [onUpdateTask]);

  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);

  const assignees = useMemo(() => {
    const set = new Set<string>();
    tasks.forEach((t) => {
      if (t.assignee?.trim()) set.add(t.assignee.trim());
    });
    return Array.from(set).sort();
  }, [tasks]);

  const counts = useMemo(() => {
    let today = 0;
    let upcoming = 0;
    let overdue = 0;
    let completed = 0;
    let unscheduled = 0;
    for (const t of tasks) {
      if (t.done) {
        completed++;
        continue;
      }
      if (!t.dueDate) {
        unscheduled++;
      } else if (t.dueDate < todayIso) {
        overdue++;
      } else if (t.dueDate === todayIso) {
        today++;
      } else {
        upcoming++;
      }
    }
    return { all: tasks.length, today, upcoming, overdue, completed, unscheduled };
  }, [tasks, todayIso]);

  const hasFilters = Boolean(
    filterAssignee || filterCase || filterPriority || filterStatus || filterCategory || search.trim(),
  );

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      if (!showCompleted && t.done && overview !== "completed") return false;
      if (overview === "today" && (t.done || t.dueDate !== todayIso)) return false;
      if (overview === "upcoming" && (t.done || !t.dueDate || t.dueDate <= todayIso)) return false;
      if (overview === "overdue" && (t.done || !t.dueDate || t.dueDate >= todayIso)) return false;
      if (overview === "completed" && !t.done) return false;
      if (overview === "unscheduled" && (t.done || Boolean(t.dueDate))) return false;
      if (filterAssignee && (t.assignee ?? "").trim() !== filterAssignee) return false;
      if (filterCase && t.projectId !== filterCase) return false;
      if (filterPriority && t.priority !== filterPriority) return false;
      if (filterStatus && getStatus(t) !== filterStatus) return false;
      if (filterCategory && getCategory(t) !== filterCategory) return false;
      if (q) {
        const projName = t.projectId ? (projectMap.get(t.projectId)?.name ?? "") : "";
        const hay = `${t.title} ${t.description ?? ""} ${t.assignee ?? ""} ${projName} ${getCategory(t)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    tasks,
    showCompleted,
    overview,
    todayIso,
    filterAssignee,
    filterCase,
    filterPriority,
    filterStatus,
    filterCategory,
    search,
    projectMap,
  ]);

  const unscheduledTasks = useMemo(
    () => filteredTasks.filter((t) => !t.dueDate && !t.done),
    [filteredTasks],
  );

  // Map date -> indicator info for Mini Calendar
  const dayIndicators = useMemo(() => {
    const map = new Map<string, { count: number; critical: boolean }>();
    for (const t of tasks) {
      if (!t.dueDate || t.done) continue;
      const cur = map.get(t.dueDate) ?? { count: 0, critical: false };
      cur.count += 1;
      if (CATEGORY_META[getCategory(t)].critical || t.priority === "high") cur.critical = true;
      map.set(t.dueDate, cur);
    }
    return map;
  }, [tasks]);

  const activeDateObj = parseIsoDate(selectedDate);
  const weekDays = useMemo(() => {
    const start = startOfWeek(activeDateObj, weekStartsMonday);
    return Array.from({ length: 7 }, (_, i) => addDays(start, i));
  }, [selectedDate, weekStartsMonday]); // eslint-disable-line react-hooks/exhaustive-deps

  const displayedDays = view === "day" ? [activeDateObj] : weekDays;
  const visibleHours = useMemo(() => {
    const s = clamp(startHour, 0, 22);
    const e = clamp(endHour, s + 2, 23);
    return Array.from({ length: e - s + 1 }, (_, i) => s + i);
  }, [startHour, endHour]);

  const monthCells = useMemo(
    () => buildMonthCells(activeDateObj, weekStartsMonday),
    [selectedDate, weekStartsMonday], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const miniCells = useMemo(
    () => buildMonthCells(miniMonth, weekStartsMonday),
    [miniMonth, weekStartsMonday],
  );

  const dowHeaders = weekStartsMonday
    ? ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    : ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  const headingLabel = useMemo(() => {
    if (view === "day") {
      return activeDateObj.toLocaleDateString(undefined, {
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric",
      });
    }
    if (view === "week") {
      const first = weekDays[0];
      const last = weekDays[6];
      const sameMonth = first.getMonth() === last.getMonth();
      if (sameMonth) {
        return `${first.toLocaleDateString(undefined, { month: "long" })} ${first.getDate()}–${last.getDate()}, ${last.getFullYear()}`;
      }
      return `${first.toLocaleDateString(undefined, { month: "short", day: "numeric" })} – ${last.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}`;
    }
    return formatMonthYear(activeDateObj);
  }, [view, activeDateObj, weekDays]);

  function navigatePeriod(dir: -1 | 1) {
    let next: Date;
    if (view === "day") next = addDays(activeDateObj, dir);
    else if (view === "week") next = addDays(activeDateObj, dir * 7);
    else next = new Date(activeDateObj.getFullYear(), activeDateObj.getMonth() + dir, 1);
    setSelectedDate(toIsoDate(next));
    setMiniMonth(new Date(next.getFullYear(), next.getMonth(), 1));
  }

  function goToday() {
    setSelectedDate(todayIso);
    setMiniMonth(new Date());
  }

  function openCreateModal(dateIso: string, hour?: number) {
    const startH = hour !== undefined ? clamp(hour, 0, 23) : 9;
    setAttachmentInput("");
    setModalDraft({
      id: null,
      title: "",
      description: "",
      dueDate: dateIso,
      startTime: hour !== undefined ? `${String(startH).padStart(2, "0")}:00` : "09:00",
      endTime: hour !== undefined ? (startH >= 23 ? "23:59" : `${String(startH + 1).padStart(2, "0")}:00`) : "10:00",
      allDay: hour === undefined,
      projectId: filterCase || "",
      docId: "",
      assignee: filterAssignee || "",
      priority: "medium",
      category: (filterCategory as TaskCategory) || "internal",
      status: "todo",
      reminder: "",
      recurrence: "none",
      attachments: [],
      done: false,
    });
  }

  function openEditModal(task: TaskItem) {
    setAttachmentInput("");
    setModalDraft({
      id: task.id,
      title: task.title,
      description: task.description ?? "",
      dueDate: task.dueDate ?? "",
      startTime: task.startTime ?? "09:00",
      endTime: task.endTime ?? "10:00",
      allDay: Boolean(task.allDay || !task.startTime),
      projectId: task.projectId ?? "",
      docId: task.docId ?? "",
      assignee: task.assignee ?? "",
      priority: task.priority,
      category: getCategory(task),
      status: getStatus(task),
      reminder: task.reminder ?? "",
      recurrence: task.recurrence ?? "none",
      attachments: task.attachments ?? [],
      done: task.done,
    });
  }

  function handleSaveModal(e: FormEvent) {
    e.preventDefault();
    if (!modalDraft || !modalDraft.title.trim()) return;
    const dueDate = modalDraft.dueDate || undefined;
    const group: TaskItem["group"] = !dueDate
      ? "backlog"
      : dueDate <= todayIso
        ? "today"
        : "upcoming";
    const done = modalDraft.status === "done" || modalDraft.done;
    const payload: Omit<TaskItem, "id"> = {
      title: modalDraft.title.trim(),
      description: modalDraft.description.trim(),
      group,
      priority: modalDraft.priority,
      dueLabel: dueDate ?? "Unscheduled",
      dueDate,
      startTime: modalDraft.allDay ? undefined : modalDraft.startTime || "09:00",
      endTime: modalDraft.allDay ? undefined : modalDraft.endTime || "10:00",
      allDay: modalDraft.allDay,
      projectId: modalDraft.projectId || undefined,
      docId: modalDraft.docId || undefined,
      assignee: modalDraft.assignee.trim(),
      category: modalDraft.category,
      status: done ? "done" : modalDraft.status,
      reminder: modalDraft.reminder || undefined,
      recurrence: modalDraft.recurrence,
      attachments: modalDraft.attachments,
      done,
    };
    if (modalDraft.id) {
      onUpdateTask({ ...payload, id: modalDraft.id });
    } else {
      onAddTask(payload);
    }
    setModalDraft(null);
  }

  function handleQuickAdd(e: FormEvent) {
    e.preventDefault();
    const trimmed = quickTitle.trim();
    if (!trimmed) return;
    onAddTask({
      title: trimmed,
      description: "",
      group: selectedDate <= todayIso ? "today" : "upcoming",
      priority: "medium",
      dueLabel: selectedDate,
      dueDate: selectedDate,
      allDay: true,
      category: (filterCategory as TaskCategory) || "internal",
      status: "todo",
      projectId: filterCase || undefined,
      assignee: filterAssignee || "",
      recurrence: "none",
      attachments: [],
      done: false,
    });
    setQuickTitle("");
  }

  function handleTaskDragStart(e: DragEvent, taskId: string) {
    setDragTaskId(taskId);
    e.dataTransfer.setData("text/plain", taskId);
    e.dataTransfer.effectAllowed = "move";
  }

  function handleDropOnDate(e: DragEvent, dateIso: string, hour?: number, makeAllDay?: boolean) {
    e.preventDefault();
    const id = e.dataTransfer.getData("text/plain") || dragTaskId;
    setDragTaskId(null);
    setDropTarget(null);
    if (!id) return;
    const task = tasks.find((t) => t.id === id);
    if (!task) return;

    const group: TaskItem["group"] = dateIso <= todayIso ? "today" : "upcoming";
    if (makeAllDay) {
      onUpdateTask({
        ...task,
        dueDate: dateIso,
        dueLabel: dateIso,
        allDay: true,
        startTime: undefined,
        endTime: undefined,
        group,
      });
      return;
    }

    if (hour !== undefined) {
      const durMin =
        task.startTime && task.endTime
          ? Math.max(30, minutesFromTime(task.endTime) - minutesFromTime(task.startTime))
          : 60;
      const startMin = hour * 60;
      const endMin = Math.min(startMin + durMin, 23 * 60 + 55);
      onUpdateTask({
        ...task,
        dueDate: dateIso,
        dueLabel: dateIso,
        allDay: false,
        startTime: timeFromMinutes(startMin),
        endTime: timeFromMinutes(endMin),
        group,
      });
      return;
    }

    // Month view drop — preserve existing time or default all-day
    onUpdateTask({
      ...task,
      dueDate: dateIso,
      dueLabel: dateIso,
      group,
    });
  }

  function renderOverviewItem(key: OverviewKey, label: string, count: number, danger = false) {
    return (
      <button
        key={key}
        type="button"
        className={`cal-overview-item${overview === key ? " is-active" : ""}${danger && count > 0 ? " is-danger" : ""}`}
        onClick={() => {
          setOverview(key);
          if (key === "overdue" || key === "unscheduled" || key === "completed") {
            setView("matrix");
          } else if (key === "today") {
            goToday();
          }
        }}
      >
        <span>{label}</span>
        <span className="cal-overview-count">{count}</span>
      </button>
    );
  }

  function clearFilters() {
    setFilterAssignee("");
    setFilterCase("");
    setFilterPriority("");
    setFilterStatus("");
    setFilterCategory("");
    setSearch("");
    setOverview("all");
  }

  const gridTemplateCols = `56px repeat(${displayedDays.length}, minmax(110px, 1fr))`;

  // Group tasks for Agenda view
  const agendaGroups = useMemo(() => {
    const overdueList: TaskItem[] = [];
    const byDate = new Map<string, TaskItem[]>();
    const unsched: TaskItem[] = [];

    for (const t of filteredTasks) {
      if (!t.dueDate) {
        unsched.push(t);
      } else if (!t.done && t.dueDate < todayIso) {
        overdueList.push(t);
      } else {
        const list = byDate.get(t.dueDate) ?? [];
        list.push(t);
        byDate.set(t.dueDate, list);
      }
    }

    const sortedDates = Array.from(byDate.keys()).sort();
    return { overdueList, sortedDates, byDate, unsched };
  }, [filteredTasks, todayIso]);

  // Derived legal widget datasets
  const upcomingDeadlines = useMemo(() => {
    const limit = toIsoDate(addDays(new Date(), 7));
    return tasks
      .filter(
        (t) =>
          !t.done &&
          t.dueDate &&
          t.dueDate >= todayIso &&
          t.dueDate <= limit &&
          (CATEGORY_META[getCategory(t)].critical || t.priority === "high"),
      )
      .sort((a, b) => (a.dueDate ?? "").localeCompare(b.dueDate ?? ""));
  }, [tasks, todayIso]);

  const courtHearings = useMemo(
    () =>
      tasks
        .filter((t) => !t.done && getCategory(t) === "hearing")
        .sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999")),
    [tasks],
  );

  const overdueItems = useMemo(
    () =>
      tasks
        .filter((t) => !t.done && t.dueDate && t.dueDate < todayIso)
        .sort((a, b) => (a.dueDate ?? "").localeCompare(b.dueDate ?? "")),
    [tasks, todayIso],
  );

  const reminderItems = useMemo(
    () => tasks.filter((t) => !t.done && Boolean(t.reminder)),
    [tasks],
  );

  function renderWidgetContent(id: CalendarWidgetId): ReactNode {
    const meta = WIDGET_MAP.get(id)!;
    const WIcon = getLucideIcon(layout.icons[id] ?? meta.defaultIcon);

    switch (id) {
      case "quick_create":
        return (
          <div className="cal-section">
            <button
              type="button"
              className="ln-btn ln-btn--primary cal-sidebar-create"
              onClick={() => openCreateModal(selectedDate, 9)}
            >
              <WIcon size={15} />
              <span>Create Task</span>
            </button>
            <form className="cal-quick-add" onSubmit={handleQuickAdd}>
              <input
                className="ln-input"
                placeholder={`Quick add (${selectedDate.slice(5)})…`}
                value={quickTitle}
                onChange={(e) => setQuickTitle(e.target.value)}
              />
              <button
                type="submit"
                className="ln-btn ln-btn--secondary ln-btn--sm"
                disabled={!quickTitle.trim()}
                aria-label="Quick add task"
              >
                <Plus size={13} />
              </button>
            </form>
          </div>
        );

      case "mini_calendar":
        return (
          <div className="mini-cal">
            <div className="mini-cal-head">
              <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                <WIcon size={12} style={{ color: "var(--ln-color-accent-text)" }} />
                {formatMonthYear(miniMonth)}
              </span>
              <div className="mini-cal-nav">
                <button
                  type="button"
                  className="ln-btn ln-btn--ghost ln-btn--icon ln-btn--sm"
                  style={{ width: 22, height: 22 }}
                  aria-label="Previous month"
                  onClick={() => setMiniMonth(new Date(miniMonth.getFullYear(), miniMonth.getMonth() - 1, 1))}
                >
                  <ChevronLeft size={13} />
                </button>
                <button
                  type="button"
                  className="ln-btn ln-btn--ghost ln-btn--icon ln-btn--sm"
                  style={{ width: 22, height: 22 }}
                  aria-label="Next month"
                  onClick={() => setMiniMonth(new Date(miniMonth.getFullYear(), miniMonth.getMonth() + 1, 1))}
                >
                  <ChevronRight size={13} />
                </button>
              </div>
            </div>
            <div className="mini-cal-grid">
              {dowHeaders.map((d) => (
                <div key={d} className="mini-cal-dow">
                  {d[0]}
                </div>
              ))}
              {miniCells.map(({ date, outside }) => {
                const iso = toIsoDate(date);
                const isToday = iso === todayIso;
                const isSelected = iso === selectedDate && !isToday;
                const ind = dayIndicators.get(iso);
                return (
                  <button
                    key={iso}
                    type="button"
                    className={`mini-cal-day${outside ? " is-outside" : ""}${isToday ? " is-today" : ""}${isSelected ? " is-selected" : ""}`}
                    onClick={() => {
                      setSelectedDate(iso);
                      if (outside) setMiniMonth(new Date(date.getFullYear(), date.getMonth(), 1));
                    }}
                  >
                    <span>{date.getDate()}</span>
                    {ind ? <span className={`mini-cal-dot${ind.critical ? " is-critical" : ""}`} /> : null}
                  </button>
                );
              })}
            </div>
          </div>
        );

      case "overview":
        return (
          <div className="cal-section">
            <div className="cal-section-label">
              <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                <WIcon size={10} /> Overview
              </span>
            </div>
            <div className="cal-overview-list">
              {renderOverviewItem("all", "My Tasks", counts.all)}
              {renderOverviewItem("today", "Today", counts.today)}
              {renderOverviewItem("upcoming", "Upcoming", counts.upcoming)}
              {renderOverviewItem("overdue", "Overdue", counts.overdue, true)}
              {renderOverviewItem("completed", "Completed", counts.completed)}
              {renderOverviewItem("unscheduled", "Unscheduled", counts.unscheduled)}
            </div>
          </div>
        );

      case "unscheduled":
        return (
          <div className="cal-section">
            <div className="cal-section-label">
              <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                <WIcon size={10} /> Unscheduled ({unscheduledTasks.length})
              </span>
            </div>
            {unscheduledTasks.length === 0 ? (
              <div className="ln-stat-label" style={{ padding: "2px 4px" }}>No unscheduled tasks.</div>
            ) : (
              <div className="cal-unscheduled-list">
                {unscheduledTasks.map((t) => (
                  <div
                    key={t.id}
                    draggable={!editMode}
                    onDragStart={(e) => handleTaskDragStart(e, t.id)}
                    onClick={() => openEditModal(t)}
                    className={`cal-unscheduled-item cat-${getCategory(t)}`}
                    style={{ borderLeftColor: "var(--cat-color)" }}
                    title="Drag onto the calendar to schedule"
                  >
                    <span className={`cal-prio-dot cal-prio-${t.priority}`} />
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1 }}>
                      {t.title}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        );

      case "upcoming_deadlines":
        return (
          <div className="cal-section">
            <div className="cal-section-label">
              <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                <WIcon size={10} /> Upcoming Due Dates ({upcomingDeadlines.length})
              </span>
            </div>
            <div className="cal-mini-list">
              {upcomingDeadlines.length === 0 ? (
                <div className="ln-stat-label" style={{ padding: "2px 4px" }}>No upcoming due dates in the next 7 days.</div>
              ) : (
                upcomingDeadlines.slice(0, 5).map((t) => (
                  <button key={t.id} type="button" className="cal-mini-item" onClick={() => openEditModal(t)}>
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{t.title}</span>
                    <span className="ln-badge ln-badge--warning">{t.dueDate?.slice(5)}</span>
                  </button>
                ))
              )}
            </div>
          </div>
        );

      case "court_hearings":
        return (
          <div className="cal-section">
            <div className="cal-section-label">
              <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                <WIcon size={10} /> Classes &amp; Lessons ({courtHearings.length})
              </span>
            </div>
            <div className="cal-mini-list">
              {courtHearings.length === 0 ? (
                <div className="ln-stat-label" style={{ padding: "2px 4px" }}>No classes scheduled.</div>
              ) : (
                courtHearings.slice(0, 5).map((t) => (
                  <button key={t.id} type="button" className="cal-mini-item" onClick={() => openEditModal(t)}>
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{t.title}</span>
                    <span className="ln-stat-label">{t.dueDate ? t.dueDate.slice(5) : "TBD"}</span>
                  </button>
                ))
              )}
            </div>
          </div>
        );

      case "overdue_tasks":
        return (
          <div className="cal-section">
            <div className="cal-section-label">
              <span style={{ display: "inline-flex", alignItems: "center", gap: 4, color: overdueItems.length > 0 ? "#dc2626" : undefined }}>
                <WIcon size={10} /> Overdue ({overdueItems.length})
              </span>
            </div>
            <div className="cal-mini-list">
              {overdueItems.length === 0 ? (
                <div className="ln-stat-label" style={{ padding: "2px 4px" }}>All caught up.</div>
              ) : (
                overdueItems.slice(0, 5).map((t) => (
                  <button key={t.id} type="button" className="cal-mini-item" onClick={() => openEditModal(t)}>
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{t.title}</span>
                    <span className="ln-stat-label" style={{ color: "#dc2626" }}>{t.dueDate?.slice(5)}</span>
                  </button>
                ))
              )}
            </div>
          </div>
        );

      case "recent_cases":
        return (
          <div className="cal-section">
            <div className="cal-section-label">
              <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                <WIcon size={10} /> Recent Projects ({projects.length})
              </span>
            </div>
            <div className="cal-mini-list">
              {projects.length === 0 ? (
                <div className="ln-stat-label" style={{ padding: "2px 4px" }}>No projects created yet.</div>
              ) : (
                projects.slice(0, 5).map((p) => (
                  <button key={p.id} type="button" className="cal-mini-item" onClick={() => onOpenCase(p.id)}>
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.name}</span>
                    <span className="ln-stat-label">{p.progress}%</span>
                  </button>
                ))
              )}
            </div>
          </div>
        );

      case "important_reminders":
        return (
          <div className="cal-section">
            <div className="cal-section-label">
              <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                <WIcon size={10} /> Reminders ({reminderItems.length})
              </span>
            </div>
            <div className="cal-mini-list">
              {reminderItems.length === 0 ? (
                <div className="ln-stat-label" style={{ padding: "2px 4px" }}>No reminders set.</div>
              ) : (
                reminderItems.slice(0, 5).map((t) => (
                  <button key={t.id} type="button" className="cal-mini-item" onClick={() => openEditModal(t)}>
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{t.title}</span>
                    <span className="ln-badge">{t.reminder}</span>
                  </button>
                ))
              )}
            </div>
          </div>
        );

      case "filters":
        return (
          <div className="cal-section">
            <div className="cal-section-label">
              <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                <WIcon size={10} /> Filters
              </span>
              {hasFilters || overview !== "all" ? (
                <button
                  type="button"
                  className="ln-btn ln-btn--ghost ln-btn--sm"
                  style={{ height: 18, padding: "0 4px", fontSize: 10 }}
                  onClick={clearFilters}
                >
                  Clear
                </button>
              ) : null}
            </div>

            <select
              className="ln-select cal-filter-select"
              aria-label="Filter by person"
              value={filterAssignee}
              onChange={(e) => setFilterAssignee(e.target.value)}
            >
              <option value="">All people</option>
              {assignees.map((a) => (
                <option key={a} value={a}>{a}</option>
              ))}
            </select>

            <select
              className="ln-select cal-filter-select"
              aria-label="Filter by priority"
              value={filterPriority}
              onChange={(e) => setFilterPriority(e.target.value)}
            >
              <option value="">All priorities</option>
              <option value="high">High / Critical</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>

            <select
              className="ln-select cal-filter-select"
              aria-label="Filter by status"
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
            >
              <option value="">All statuses</option>
              {(Object.keys(STATUS_LABELS) as TaskStatus[]).map((s) => (
                <option key={s} value={s}>{STATUS_LABELS[s]}</option>
              ))}
            </select>

            <select
              className="ln-select cal-filter-select"
              aria-label="Filter by category"
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
            >
              <option value="">All categories</option>
              {(Object.keys(CATEGORY_META) as TaskCategory[]).map((c) => (
                <option key={c} value={c}>{CATEGORY_META[c].label}</option>
              ))}
            </select>
          </div>
        );
    }
  }

  const hiddenWidgets = WIDGET_REGISTRY.filter((w) => !layout.order.includes(w.id));
  const iconPickerMeta = iconPickerWidgetId ? WIDGET_MAP.get(iconPickerWidgetId) : undefined;

  return (
    <div className="cal-ws">
      {/* ---------- Left Sidebar (~22%, resizable & iPhone-style customizable) ---------- */}
      {layout.sidebarVisible ? (
        <>
          <aside
            className={`cal-sidebar${editMode ? " is-editing" : ""}${layout.density === "compact" ? " cal-sidebar--compact" : ""}`}
            style={{ width: sidebarWidth }}
            aria-label="Calendar sidebar"
          >
            {editMode ? (
              <div className="cal-edit-bar">
                <span className="cal-edit-bar-label">Edit Layout</span>
                <div style={{ display: "flex", gap: 4 }}>
                  <button
                    type="button"
                    className="ln-btn ln-btn--secondary ln-btn--sm"
                    style={{ height: 24, fontSize: 11, padding: "0 7px" }}
                    onClick={() => setLibraryOpen(true)}
                  >
                    <Plus size={12} /> Widget
                  </button>
                  <button
                    type="button"
                    className="ln-btn ln-btn--ghost ln-btn--sm"
                    style={{ height: 24, fontSize: 11, padding: "0 6px" }}
                    title="Reset layout to default"
                    onClick={() => {
                      resetLayout();
                    }}
                  >
                    <RotateCcw size={12} />
                  </button>
                  <button
                    type="button"
                    className="ln-btn ln-btn--primary ln-btn--sm"
                    style={{ height: 24, fontSize: 11, padding: "0 8px" }}
                    onClick={() => {
                      setEditMode(false);
                      persistCurrent();
                    }}
                  >
                    <Check size={12} /> Done
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", padding: "0 2px" }}>
                <button
                  type="button"
                  className="ln-btn ln-btn--ghost ln-btn--sm"
                  style={{ height: 20, fontSize: 10, padding: "0 5px" }}
                  onClick={() => setEditMode(true)}
                >
                  <Pencil size={10} /> Edit
                </button>
              </div>
            )}

            {layout.order.map((widgetId) => {
              const meta = WIDGET_MAP.get(widgetId);
              if (!meta) return null;
              const isDropHere = widgetDrop?.id === widgetId;
              return (
                <div
                  key={widgetId}
                  className={`cal-widget${dragWidgetId === widgetId ? " is-dragging" : ""}`}
                  draggable={editMode}
                  onPointerDown={handleWidgetPointerDown}
                  onPointerMove={handleWidgetPointerMove}
                  onPointerUp={cancelLongPress}
                  onPointerCancel={cancelLongPress}
                  onDragStart={(e) => {
                    if (!editMode) return;
                    setDragWidgetId(widgetId);
                    e.dataTransfer.setData("application/x-cal-widget", widgetId);
                    e.dataTransfer.effectAllowed = "move";
                  }}
                  onDragOver={(e) => {
                    if (!editMode || !dragWidgetId || dragWidgetId === widgetId) return;
                    e.preventDefault();
                    const rect = e.currentTarget.getBoundingClientRect();
                    const pos = e.clientY < rect.top + rect.height / 2 ? "above" : "below";
                    setWidgetDrop({ id: widgetId, pos });
                  }}
                  onDragLeave={() => {
                    if (widgetDrop?.id === widgetId) setWidgetDrop(null);
                  }}
                  onDrop={(e) => {
                    if (!editMode) return;
                    e.preventDefault();
                    const fromId = (e.dataTransfer.getData("application/x-cal-widget") || dragWidgetId) as CalendarWidgetId | null;
                    if (fromId && fromId !== widgetId) {
                      reorder(fromId, widgetId, widgetDrop?.pos ?? "below");
                    }
                    setDragWidgetId(null);
                    setWidgetDrop(null);
                  }}
                  onDragEnd={() => {
                    setDragWidgetId(null);
                    setWidgetDrop(null);
                  }}
                  onClickCapture={(e) => {
                    if (editMode) {
                      e.preventDefault();
                      e.stopPropagation();
                    }
                  }}
                >
                  {isDropHere ? (
                    <div className={`cal-widget-drop-line is-${widgetDrop.pos}`} />
                  ) : null}
                  {editMode ? (
                    <div className="cal-widget-controls" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        className="cal-widget-icon-btn"
                        aria-label={`Change icon for ${meta.label}`}
                        title="Change icon"
                        onClick={() => setIconPickerWidgetId(widgetId)}
                      >
                        <Pencil size={10} />
                      </button>
                      <button
                        type="button"
                        className="cal-widget-remove"
                        aria-label={`Remove ${meta.label}`}
                        title="Remove widget"
                        onClick={() => removeWidget(widgetId)}
                      >
                        <X size={11} />
                      </button>
                    </div>
                  ) : null}
                  {renderWidgetContent(widgetId)}
                </div>
              );
            })}

            {editMode ? (
              <button
                type="button"
                className="ln-btn ln-btn--secondary"
                style={{ width: "100%", justifyContent: "center", borderStyle: "dashed" }}
                onClick={() => setLibraryOpen(true)}
              >
                <Plus size={14} /> Add Widget
              </button>
            ) : null}
          </aside>

          <ResizeHandle
            label="Resize calendar sidebar"
            onResize={(dx) => setSidebarWidth((prev) => clamp(prev + dx, 220, 360))}
            onReset={() => setSidebarWidth(268)}
          />
        </>
      ) : null}

      {/* ---------- Main Calendar Area (~78%) ---------- */}
      <main className="cal-main">
        <header className="cal-toolbar">
          <div className="cal-toolbar-left">
            <button
              type="button"
              className="ln-btn ln-btn--ghost ln-btn--icon ln-btn--sm"
              aria-label={layout.sidebarVisible ? "Hide sidebar" : "Show sidebar"}
              title={layout.sidebarVisible ? "Hide sidebar" : "Show sidebar"}
              onClick={() => setSidebarVisible(!layout.sidebarVisible)}
            >
              <PanelLeft size={15} />
            </button>
            <button type="button" className="ln-btn ln-btn--secondary ln-btn--sm" onClick={goToday}>
              Today
            </button>
            <div style={{ display: "flex", gap: 2 }}>
              <button
                type="button"
                className="ln-btn ln-btn--ghost ln-btn--icon ln-btn--sm"
                aria-label="Previous"
                onClick={() => navigatePeriod(-1)}
              >
                <ChevronLeft size={15} />
              </button>
              <button
                type="button"
                className="ln-btn ln-btn--ghost ln-btn--icon ln-btn--sm"
                aria-label="Next"
                onClick={() => navigatePeriod(1)}
              >
                <ChevronRight size={15} />
              </button>
            </div>
            <h1 className="cal-heading">{headingLabel}</h1>
          </div>

          <div className="cal-toolbar-right">
            {onOpenPlanner ? (
              <button
                type="button"
                className="ln-btn ln-btn--secondary ln-btn--sm"
                onClick={onOpenPlanner}
              >
                <Sparkles size={13} />
                <span>AI Planner</span>
              </button>
            ) : null}
            <div className="cal-search">
              <Search size={13} />
              <input
                className="ln-input"
                placeholder="Search tasks, projects…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <div className="ln-tabs" role="tablist" aria-label="Calendar view">
              {(["day", "week", "month", "matrix"] as CalendarView[]).map((v) => (
                <button
                  key={v}
                  type="button"
                  role="tab"
                  aria-selected={view === v}
                  className={`ln-tab${view === v ? " is-active" : ""}`}
                  onClick={() => setView(v)}
                >
                  {v === "matrix" ? "To-Do" : v[0].toUpperCase() + v.slice(1)}
                </button>
              ))}
            </div>

            <div style={{ position: "relative" }}>
              <button
                type="button"
                className={`ln-btn ln-btn--ghost ln-btn--icon ln-btn--sm${settingsOpen ? " is-on" : ""}`}
                aria-label="Calendar settings"
                onClick={() => setSettingsOpen((o) => !o)}
              >
                <Settings2 size={15} />
              </button>
              {settingsOpen ? (
                <div className="cal-settings-pop">
                  <div style={{ fontWeight: 600, fontSize: 12 }}>Calendar Settings</div>
                  <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}>
                    <input
                      type="checkbox"
                      checked={showCompleted}
                      onChange={(e) => setShowCompleted(e.target.checked)}
                    />
                    <span>Show completed tasks</span>
                  </label>
                  <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}>
                    <input
                      type="checkbox"
                      checked={weekStartsMonday}
                      onChange={(e) => setWeekStartsMonday(e.target.checked)}
                    />
                    <span>Week starts on Monday</span>
                  </label>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                    <label className="ln-field">
                      <span className="ln-label">Start hour</span>
                      <input
                        className="ln-input"
                        type="number"
                        min={0}
                        max={20}
                        value={startHour}
                        onChange={(e) => setStartHour(Number(e.target.value))}
                      />
                    </label>
                    <label className="ln-field">
                      <span className="ln-label">End hour</span>
                      <input
                        className="ln-input"
                        type="number"
                        min={startHour + 2}
                        max={23}
                        value={endHour}
                        onChange={(e) => setEndHour(Number(e.target.value))}
                      />
                    </label>
                  </div>
                  <div style={{ borderTop: "1px solid var(--ln-color-border-subtle)", paddingTop: 8, display: "flex", flexDirection: "column", gap: 6 }}>
                    <div className="ln-label">Sidebar density</div>
                    <div className="ln-tabs" style={{ width: "100%" }}>
                      {(["comfortable", "compact"] as const).map((d) => (
                        <button
                          key={d}
                          type="button"
                          className={`ln-tab${layout.density === d ? " is-active" : ""}`}
                          style={{ flex: 1 }}
                          onClick={() => setDensity(d)}
                        >
                          {d[0].toUpperCase() + d.slice(1)}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      className="ln-btn ln-btn--secondary ln-btn--sm"
                      onClick={() => {
                        setSettingsOpen(false);
                        setEditMode(true);
                      }}
                    >
                      <Pencil size={12} /> Customize sidebar
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </header>

        {/* ---------- WEEK / DAY VIEW ---------- */}
        {view === "week" || view === "day" ? (
          <div className="cal-time-wrap">
            {/* Day Headers */}
            <div className="cal-day-headers" style={{ gridTemplateColumns: gridTemplateCols }}>
              <div className="cal-gutter-head">ALL DAY</div>
              {displayedDays.map((d) => {
                const iso = toIsoDate(d);
                const isToday = iso === todayIso;
                return (
                  <div key={iso} className={`cal-day-head${isToday ? " is-today" : ""}`}>
                    <span className="cal-day-head-dow">
                      {d.toLocaleDateString(undefined, { weekday: "short" })}
                    </span>
                    <span className="cal-day-head-num">{d.getDate()}</span>
                  </div>
                );
              })}
            </div>

            {/* All-day / Deadline Strip */}
            <div className="cal-allday-row" style={{ gridTemplateColumns: gridTemplateCols }}>
              <div className="cal-gutter-head" />
              {displayedDays.map((d) => {
                const iso = toIsoDate(d);
                const allDayTasks = filteredTasks.filter(
                  (t) => t.dueDate === iso && (t.allDay || !t.startTime),
                );
                const dropKey = `allday-${iso}`;
                return (
                  <div
                    key={iso}
                    className={`cal-allday-cell${dropTarget === dropKey ? " is-drop-target" : ""}`}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDropTarget(dropKey);
                    }}
                    onDragLeave={() => {
                      if (dropTarget === dropKey) setDropTarget(null);
                    }}
                    onDrop={(e) => handleDropOnDate(e, iso, undefined, true)}
                    onDoubleClick={() => openCreateModal(iso)}
                  >
                    {allDayTasks.map((t) => {
                      const cat = getCategory(t);
                      const proj = t.projectId ? projectMap.get(t.projectId) : undefined;
                      return (
                        <div
                          key={t.id}
                          draggable
                          onDragStart={(e) => handleTaskDragStart(e, t.id)}
                          onClick={(e) => {
                            e.stopPropagation();
                            openEditModal(t);
                          }}
                          className={`cal-event-chip cat-${cat}${t.done ? " is-done" : ""}`}
                          title={`${t.title}${proj ? ` · ${proj.name}` : ""}`}
                        >
                          <button
                            type="button"
                            className="cal-event-check"
                            aria-label={t.done ? "Mark incomplete" : "Mark complete"}
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleTask(t.id);
                            }}
                          >
                            {t.done ? <CheckCircle2 size={11} /> : <Circle size={11} />}
                          </button>
                          <span className={`cal-prio-dot cal-prio-${t.priority}`} />
                          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {t.title}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>

            {/* Time Slots Body */}
            <div className="cal-scroll">
              <div className="cal-grid-body" style={{ gridTemplateColumns: gridTemplateCols }}>
                {/* Hour Gutter */}
                <div className="cal-time-gutter" style={{ height: visibleHours.length * HOUR_HEIGHT }}>
                  {visibleHours.map((h, idx) => (
                    <span
                      key={h}
                      className="cal-time-label"
                      style={{ top: idx * HOUR_HEIGHT }}
                    >
                      {idx === 0 ? "" : formatHour(h)}
                    </span>
                  ))}
                </div>

                {/* Day Columns */}
                {displayedDays.map((d) => {
                  const iso = toIsoDate(d);
                  const isToday = iso === todayIso;
                  const timedTasks = filteredTasks.filter(
                    (t) => t.dueDate === iso && !t.allDay && Boolean(t.startTime),
                  );
                  const gridStartMin = visibleHours[0] * 60;
                  const nowTop = ((nowMinutes - gridStartMin) / 60) * HOUR_HEIGHT;
                  const showNow =
                    isToday && nowMinutes >= gridStartMin && nowMinutes <= (visibleHours[visibleHours.length - 1] + 1) * 60;

                  return (
                    <div
                      key={iso}
                      className={`cal-day-col${isToday ? " is-today" : ""}`}
                      style={{ height: visibleHours.length * HOUR_HEIGHT }}
                    >
                      {visibleHours.map((h) => {
                        const slotKey = `${iso}-${h}`;
                        return (
                          <div
                            key={slotKey}
                            className={`cal-hour-slot${dropTarget === slotKey ? " is-drop-target" : ""}`}
                            onClick={() => openCreateModal(iso, h)}
                            onDragOver={(e) => {
                              e.preventDefault();
                              setDropTarget(slotKey);
                            }}
                            onDragLeave={() => {
                              if (dropTarget === slotKey) setDropTarget(null);
                            }}
                            onDrop={(e) => handleDropOnDate(e, iso, h, false)}
                          />
                        );
                      })}

                      {showNow ? <div className="cal-now-line" style={{ top: nowTop }} /> : null}

                      {timedTasks.map((t) => {
                        const startMin = minutesFromTime(t.startTime);
                        const endMin = Math.max(
                          startMin + 30,
                          t.endTime ? minutesFromTime(t.endTime) : startMin + 60,
                        );
                        const top = Math.max(0, ((startMin - gridStartMin) / 60) * HOUR_HEIGHT);
                        const height = Math.max(28, ((endMin - startMin) / 60) * HOUR_HEIGHT - 2);
                        const cat = getCategory(t);
                        const proj = t.projectId ? projectMap.get(t.projectId) : undefined;

                        return (
                          <div
                            key={t.id}
                            draggable
                            onDragStart={(e) => handleTaskDragStart(e, t.id)}
                            onClick={(e) => {
                              e.stopPropagation();
                              openEditModal(t);
                            }}
                            className={`cal-event-block cat-${cat}${t.done ? " is-done" : ""}`}
                            style={{ top, height }}
                          >
                            <div className="cal-event-top">
                              <button
                                type="button"
                                className="cal-event-check"
                                aria-label={t.done ? "Mark incomplete" : "Mark complete"}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onToggleTask(t.id);
                                }}
                              >
                                {t.done ? <CheckCircle2 size={12} /> : <Circle size={12} />}
                              </button>
                              <span className={`cal-prio-dot cal-prio-${t.priority}`} />
                              <span className="cal-event-title">{t.title}</span>
                              {CATEGORY_META[cat].critical ? (
                                <AlertTriangle size={10} style={{ color: "var(--cat-color)", flex: "none" }} />
                              ) : null}
                            </div>
                            <div className="cal-event-meta">
                              {t.startTime}–{t.endTime ?? ""}
                              {t.assignee ? ` · ${t.assignee}` : ""}
                            </div>
                            {proj && height >= 48 ? (
                              <div className="cal-event-meta" style={{ fontWeight: 500 }}>
                                {proj.name}
                              </div>
                            ) : null}
                            <div
                              className="cal-event-resize"
                              onPointerDown={(e) => {
                                e.stopPropagation();
                                e.preventDefault();
                                resizingRef.current = {
                                  task: t,
                                  startY: e.clientY,
                                  origEndMin: endMin,
                                  startMin,
                                };
                                document.body.classList.add("is-resizing-row");
                              }}
                              title="Drag to resize duration"
                            />
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : null}

        {/* ---------- MONTH VIEW ---------- */}
        {view === "month" ? (
          <div className="cal-month-wrap">
            <div className="cal-month-dows">
              {dowHeaders.map((d) => (
                <div key={d} className="cal-month-dow">{d}</div>
              ))}
            </div>
            <div className="cal-month-grid">
              {monthCells.map(({ date, outside }) => {
                const iso = toIsoDate(date);
                const isToday = iso === todayIso;
                const dayTasks = filteredTasks.filter((t) => t.dueDate === iso);
                const dropKey = `month-${iso}`;
                return (
                  <div
                    key={iso}
                    className={`cal-month-cell${outside ? " is-outside" : ""}${isToday ? " is-today" : ""}${dropTarget === dropKey ? " is-drop-target" : ""}`}
                    onClick={() => openCreateModal(iso)}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDropTarget(dropKey);
                    }}
                    onDragLeave={() => {
                      if (dropTarget === dropKey) setDropTarget(null);
                    }}
                    onDrop={(e) => handleDropOnDate(e, iso)}
                  >
                    <div className="cal-month-daynum">{date.getDate()}</div>
                    {dayTasks.slice(0, 4).map((t) => (
                      <div
                        key={t.id}
                        draggable
                        onDragStart={(e) => handleTaskDragStart(e, t.id)}
                        onClick={(e) => {
                          e.stopPropagation();
                          openEditModal(t);
                        }}
                        className={`cal-event-chip cat-${getCategory(t)}${t.done ? " is-done" : ""}`}
                      >
                        <span className={`cal-prio-dot cal-prio-${t.priority}`} />
                        {t.startTime && !t.allDay ? (
                          <span style={{ fontSize: 10, opacity: 0.8, flex: "none" }}>{t.startTime}</span>
                        ) : null}
                        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {t.title}
                        </span>
                      </div>
                    ))}
                    {dayTasks.length > 4 ? (
                      <button
                        type="button"
                        className="ln-btn ln-btn--ghost ln-btn--sm"
                        style={{ height: 18, fontSize: 10, padding: "0 4px", justifyContent: "flex-start" }}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedDate(iso);
                          setView("day");
                        }}
                      >
                        +{dayTasks.length - 4} more
                      </button>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}

        {/* ---------- AGENDA VIEW ---------- */}
        {view === "matrix" ? (
          <EisenhowerMatrixView
            tasks={filteredTasks}
            selectedDate={selectedDate}
            onAddTask={onAddTask}
            onUpdateTask={onUpdateTask}
            onToggleTask={onToggleTask}
            onDeleteTask={onDeleteTask}
            onEditTask={openEditModal}
          />
        ) : null}

        {false ? (
          <div className="cal-agenda">
            {agendaGroups.overdueList.length > 0 ? (
              <section className="cal-agenda-group">
                <div className="cal-agenda-date is-overdue">
                  <AlertTriangle size={13} />
                  <span>Overdue ({agendaGroups.overdueList.length})</span>
                </div>
                {agendaGroups.overdueList.map((t) => {
                  const cat = getCategory(t);
                  const proj = t.projectId ? projectMap.get(t.projectId) : undefined;
                  return (
                    <div
                      key={t.id}
                      className={`cal-agenda-row cat-${cat}`}
                      onClick={() => openEditModal(t)}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                        <button
                          type="button"
                          className="cal-event-check"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleTask(t.id);
                          }}
                        >
                          {t.done ? <CheckCircle2 size={15} /> : <Circle size={15} />}
                        </button>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 600 }}>{t.title}</div>
                          <div className="ln-stat-label">
                            Due {t.dueDate}
                            {proj ? ` · ${proj.name}` : ""}
                            {t.assignee ? ` · ${t.assignee}` : ""}
                          </div>
                        </div>
                      </div>
                      <span className="ln-badge ln-badge--warning">{CATEGORY_META[cat].short}</span>
                    </div>
                  );
                })}
              </section>
            ) : null}

            {agendaGroups.sortedDates.map((dateIso) => (
              <section key={dateIso} className="cal-agenda-group">
                <div className="cal-agenda-date">
                  <CalendarIcon size={13} />
                  <span>{dateIso === todayIso ? `Today — ${formatShortDate(dateIso)}` : formatShortDate(dateIso)}</span>
                </div>
                {(agendaGroups.byDate.get(dateIso) ?? []).map((t) => {
                  const cat = getCategory(t);
                  const proj = t.projectId ? projectMap.get(t.projectId) : undefined;
                  return (
                    <div
                      key={t.id}
                      className={`cal-agenda-row cat-${cat}`}
                      style={{ opacity: t.done ? 0.6 : 1 }}
                      onClick={() => openEditModal(t)}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                        <button
                          type="button"
                          className="cal-event-check"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleTask(t.id);
                          }}
                        >
                          {t.done ? <CheckCircle2 size={15} /> : <Circle size={15} />}
                        </button>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 600, textDecoration: t.done ? "line-through" : "none" }}>
                            {t.title}
                          </div>
                          <div className="ln-stat-label">
                            {t.allDay || !t.startTime ? "All day" : `${t.startTime}–${t.endTime ?? ""}`}
                            {proj ? ` · ${proj.name}` : ""}
                            {t.assignee ? ` · ${t.assignee}` : ""}
                          </div>
                        </div>
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        {proj ? (
                          <button
                            type="button"
                            className="ln-btn ln-btn--ghost ln-btn--sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenCase(proj.id);
                            }}
                          >
                            Case
                          </button>
                        ) : null}
                        <span className={`ln-badge${CATEGORY_META[cat].critical ? " ln-badge--warning" : ""}`}>
                          {CATEGORY_META[cat].short}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </section>
            ))}

            {agendaGroups.unsched.length > 0 ? (
              <section className="cal-agenda-group">
                <div className="cal-agenda-date">
                  <span>Unscheduled ({agendaGroups.unsched.length})</span>
                </div>
                {agendaGroups.unsched.map((t) => {
                  const cat = getCategory(t);
                  return (
                    <div
                      key={t.id}
                      className={`cal-agenda-row cat-${cat}`}
                      onClick={() => openEditModal(t)}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <button
                          type="button"
                          className="cal-event-check"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleTask(t.id);
                          }}
                        >
                          {t.done ? <CheckCircle2 size={15} /> : <Circle size={15} />}
                        </button>
                        <span style={{ fontWeight: 500 }}>{t.title}</span>
                      </div>
                      <span className="ln-badge">{CATEGORY_META[cat].short}</span>
                    </div>
                  );
                })}
              </section>
            ) : null}

            {events.length > 0 ? (
              <section className="cal-agenda-group">
                <div className="cal-agenda-date">
                  <CalendarIcon size={13} />
                  <span>Saved events ({events.length})</span>
                </div>
                {events.map((ev) => (
                  <div key={ev.id} className="cal-agenda-row cat-client_meeting">
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <span className="ln-badge">{ev.time}</span>
                      <span style={{ fontWeight: 600 }}>{ev.title}</span>
                    </div>
                    <span className="ln-stat-label">Day {ev.day} · {ev.kind}</span>
                  </div>
                ))}
              </section>
            ) : null}

            {filteredTasks.length === 0 && events.length === 0 ? (
              <div className="ln-empty">
                <CalendarIcon size={20} />
                <div>No tasks match your current filters. Click <strong>Create Task</strong> to schedule one.</div>
              </div>
            ) : null}
          </div>
        ) : null}
      </main>

      {/* ---------- Create / Edit Task Modal ---------- */}
      {modalDraft ? (
        <div
          className="modal-scrim"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setModalDraft(null);
          }}
        >
          <form className="ln-modal cal-modal" role="dialog" aria-modal="true" onSubmit={handleSaveModal}>
            <div className="ln-modal-head">
              <div>
                <h3 className="ln-modal-title">{modalDraft.id ? "Edit task" : "Create task"}</h3>
                <p className="ln-modal-desc">
                  Saved locally on your device in SQLite.
                </p>
              </div>
              <button
                type="button"
                className="ln-btn ln-btn--ghost ln-btn--icon ln-btn--sm"
                aria-label="Close"
                onClick={() => setModalDraft(null)}
              >
                <X size={15} />
              </button>
            </div>

            <div className="ln-modal-body">
              <label className="ln-field">
                <span className="ln-label">Title *</span>
                <input
                  className="ln-input cal-title-input"
                  autoFocus
                  required
                  placeholder="e.g. Finish science project poster"
                  value={modalDraft.title}
                  onChange={(e) => setModalDraft({ ...modalDraft, title: e.target.value })}
                />
              </label>

              <label className="ln-field">
                <span className="ln-label">Description</span>
                <textarea
                  className="ln-textarea"
                  rows={2}
                  style={{ padding: "8px 10px", resize: "vertical" }}
                  placeholder="Add notes, room number, or links…"
                  value={modalDraft.description}
                  onChange={(e) => setModalDraft({ ...modalDraft, description: e.target.value })}
                />
              </label>

              <div className="cal-meta-group">
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                  <span className="cal-section-label" style={{ padding: 0 }}>Schedule</span>
                  <label className={`cal-allday-toggle${modalDraft.allDay ? " is-on" : ""}`}>
                    <input
                      type="checkbox"
                      checked={modalDraft.allDay}
                      onChange={(e) => setModalDraft({ ...modalDraft, allDay: e.target.checked })}
                    />
                    <span>All-day task</span>
                  </label>
                </div>
                <div className="cal-schedule-row" style={modalDraft.allDay ? { gridTemplateColumns: "1fr" } : undefined}>
                  <label className="ln-field">
                    <span className="ln-label">Date</span>
                    <input
                      className="ln-input"
                      type="date"
                      value={modalDraft.dueDate}
                      onChange={(e) => setModalDraft({ ...modalDraft, dueDate: e.target.value })}
                    />
                  </label>
                  {!modalDraft.allDay ? (
                    <>
                      <label className="ln-field">
                        <span className="ln-label">Start time</span>
                        <input
                          className="ln-input"
                          type="time"
                          value={modalDraft.startTime}
                          onChange={(e) => setModalDraft({ ...modalDraft, startTime: e.target.value })}
                        />
                      </label>
                      <label className="ln-field">
                        <span className="ln-label">End time</span>
                        <input
                          className="ln-input"
                          type="time"
                          value={modalDraft.endTime}
                          onChange={(e) => setModalDraft({ ...modalDraft, endTime: e.target.value })}
                        />
                      </label>
                    </>
                  ) : null}
                </div>
              </div>

              <div className="cal-meta-group">
                <span className="cal-section-label" style={{ padding: 0 }}>Project &amp; Details</span>
                <div className="cal-form-grid">
                  <label className="ln-field">
                    <span className="ln-label">Category</span>
                    <select
                      className="ln-select"
                      value={modalDraft.category}
                      onChange={(e) => setModalDraft({ ...modalDraft, category: e.target.value as TaskCategory })}
                    >
                      {(Object.keys(CATEGORY_META) as TaskCategory[]).map((c) => (
                        <option key={c} value={c}>{CATEGORY_META[c].label}</option>
                      ))}
                    </select>
                  </label>

                  <label className="ln-field">
                    <span className="ln-label">Priority</span>
                    <select
                      className="ln-select"
                      value={modalDraft.priority}
                      onChange={(e) =>
                        setModalDraft({ ...modalDraft, priority: e.target.value as "high" | "medium" | "low" })
                      }
                    >
                      <option value="high">High / Critical</option>
                      <option value="medium">Medium</option>
                      <option value="low">Low</option>
                    </select>
                  </label>

                  <label className="ln-field">
                    <span className="ln-label">Project / Subject</span>
                    <select
                      className="ln-select"
                      value={modalDraft.projectId}
                      onChange={(e) => setModalDraft({ ...modalDraft, projectId: e.target.value })}
                    >
                      <option value="">None</option>
                      {projects.map((p) => (
                        <option key={p.id} value={p.id}>{p.name}</option>
                      ))}
                    </select>
                  </label>

                  <label className="ln-field">
                    <span className="ln-label">With / Partner</span>
                    <input
                      className="ln-input"
                      placeholder="e.g. Alex"
                      value={modalDraft.assignee}
                      onChange={(e) => setModalDraft({ ...modalDraft, assignee: e.target.value })}
                    />
                  </label>

                  <label className="ln-field">
                    <span className="ln-label">Status</span>
                    <select
                      className="ln-select"
                      value={modalDraft.status}
                      onChange={(e) => {
                        const next = e.target.value as TaskStatus;
                        setModalDraft({ ...modalDraft, status: next, done: next === "done" });
                      }}
                    >
                      {(Object.keys(STATUS_LABELS) as TaskStatus[]).map((s) => (
                        <option key={s} value={s}>{STATUS_LABELS[s]}</option>
                      ))}
                    </select>
                  </label>

                  <label className="ln-field">
                    <span className="ln-label">Linked note</span>
                    <select
                      className="ln-select"
                      value={modalDraft.docId}
                      onChange={(e) => setModalDraft({ ...modalDraft, docId: e.target.value })}
                    >
                      <option value="">None</option>
                      {docs.map((d) => (
                        <option key={d.id} value={d.id}>{d.title}</option>
                      ))}
                    </select>
                  </label>

                  <label className="ln-field">
                    <span className="ln-label">Reminder</span>
                    <select
                      className="ln-select"
                      value={modalDraft.reminder}
                      onChange={(e) => setModalDraft({ ...modalDraft, reminder: e.target.value })}
                    >
                      {REMINDER_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                      ))}
                    </select>
                  </label>

                  <label className="ln-field">
                    <span className="ln-label">Recurrence</span>
                    <select
                      className="ln-select"
                      value={modalDraft.recurrence}
                      onChange={(e) =>
                        setModalDraft({ ...modalDraft, recurrence: e.target.value as TaskRecurrence })
                      }
                    >
                      <option value="none">Does not repeat</option>
                      <option value="daily">Daily</option>
                      <option value="weekly">Weekly</option>
                      <option value="monthly">Monthly</option>
                    </select>
                  </label>
                </div>

                <div className="ln-field">
                  <span className="ln-label" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                    <Paperclip size={11} /> Attachments / references
                  </span>
                  <div style={{ display: "flex", gap: 8 }}>
                    <input
                      className="ln-input"
                      style={{ height: 32, fontSize: 12 }}
                      placeholder="Add file name, citation, or exhibit reference…"
                      value={attachmentInput}
                      onChange={(e) => setAttachmentInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          const val = attachmentInput.trim();
                          if (!val) return;
                          setModalDraft({
                            ...modalDraft,
                            attachments: [...modalDraft.attachments, val],
                          });
                          setAttachmentInput("");
                        }
                      }}
                    />
                    <button
                      type="button"
                      className="ln-btn ln-btn--secondary ln-btn--sm"
                      style={{ height: 32, padding: "0 12px" }}
                      disabled={!attachmentInput.trim()}
                      onClick={() => {
                        const val = attachmentInput.trim();
                        if (!val) return;
                        setModalDraft({
                          ...modalDraft,
                          attachments: [...modalDraft.attachments, val],
                        });
                        setAttachmentInput("");
                      }}
                    >
                      Add
                    </button>
                  </div>
                  {modalDraft.attachments.length > 0 ? (
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 4 }}>
                      {modalDraft.attachments.map((att, idx) => (
                        <span key={`${att}-${idx}`} className="ln-chip" style={{ height: 24 }}>
                          <span>{att}</span>
                          <button
                            type="button"
                            style={{ border: 0, background: "transparent", padding: 0, display: "inline-flex" }}
                            onClick={() =>
                              setModalDraft({
                                ...modalDraft,
                                attachments: modalDraft.attachments.filter((_, i) => i !== idx),
                              })
                            }
                          >
                            <X size={11} />
                          </button>
                        </span>
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="ln-modal-foot" style={{ justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {modalDraft.id ? (
                  <button
                    type="button"
                    className="ln-btn ln-btn--ghost ln-btn--sm"
                    style={{ color: "#dc2626" }}
                    onClick={() => {
                      onDeleteTask(modalDraft.id!);
                      setModalDraft(null);
                    }}
                  >
                    <Trash2 size={13} /> Delete
                  </button>
                ) : null}
                {modalDraft.projectId ? (
                  <button
                    type="button"
                    className="ln-btn ln-btn--secondary ln-btn--sm"
                    onClick={() => {
                      const pid = modalDraft.projectId;
                      setModalDraft(null);
                      onOpenCase(pid);
                    }}
                  >
                    <ExternalLink size={12} /> Open Project
                  </button>
                ) : null}
                {modalDraft.docId ? (
                  <button
                    type="button"
                    className="ln-btn ln-btn--secondary ln-btn--sm"
                    onClick={() => {
                      const did = modalDraft.docId;
                      setModalDraft(null);
                      onOpenDoc(did);
                    }}
                  >
                    <ExternalLink size={12} /> Open Note
                  </button>
                ) : null}
              </div>

              <div style={{ display: "flex", gap: 8 }}>
                <button type="button" className="ln-btn ln-btn--ghost" onClick={() => setModalDraft(null)}>
                  Cancel
                </button>
                <button type="submit" className="ln-btn ln-btn--primary" disabled={!modalDraft.title.trim()}>
                  {modalDraft.id ? "Save changes" : "Create task"}
                </button>
              </div>
            </div>
          </form>
        </div>
      ) : null}

      {/* ---------- Widget Library Modal ---------- */}
      {libraryOpen ? (
        <div
          className="modal-scrim"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setLibraryOpen(false);
          }}
        >
          <div className="ln-modal" role="dialog" aria-modal="true" aria-label="Widget library" style={{ width: "min(500px, calc(100vw - 32px))", maxWidth: 500 }}>
            <div className="ln-modal-head">
              <div>
                <h3 className="ln-modal-title">Add Widget</h3>
                <p className="ln-modal-desc">Add or restore sidebar widgets. Changes save locally.</p>
              </div>
              <button
                type="button"
                className="ln-btn ln-btn--ghost ln-btn--icon ln-btn--sm"
                aria-label="Close"
                onClick={() => setLibraryOpen(false)}
              >
                <X size={15} />
              </button>
            </div>
            <div className="ln-modal-body" style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: 360, overflowY: "auto" }}>
              {WIDGET_REGISTRY.map((w) => {
                const Icon = getLucideIcon(layout.icons[w.id] ?? w.defaultIcon);
                const installed = layout.order.includes(w.id);
                return (
                  <div key={w.id} className="ln-list-row" style={{ border: "1px solid var(--ln-color-border)" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                      <Icon size={16} style={{ color: "var(--ln-color-accent-text)" }} />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 600, fontSize: 13 }}>{w.label}</div>
                        <div className="ln-stat-label">{w.description}</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      className={`ln-btn ln-btn--sm ${installed ? "ln-btn--ghost" : "ln-btn--primary"}`}
                      disabled={installed}
                      onClick={() => addWidget(w.id)}
                    >
                      {installed ? "Added" : "Add"}
                    </button>
                  </div>
                );
              })}
            </div>
            <div className="ln-modal-foot" style={{ justifyContent: "space-between" }}>
              <span className="ln-stat-label">{hiddenWidgets.length} available to add</span>
              <button type="button" className="ln-btn ln-btn--secondary ln-btn--sm" onClick={() => setLibraryOpen(false)}>
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* ---------- Lucide Icon Picker Modal ---------- */}
      {iconPickerWidgetId && iconPickerMeta ? (
        <IconPicker
          widgetLabel={iconPickerMeta.label}
          selectedIcon={layout.icons[iconPickerWidgetId] ?? iconPickerMeta.defaultIcon}
          defaultIcon={iconPickerMeta.defaultIcon}
          onSelect={(iconId) => setWidgetIcon(iconPickerWidgetId, iconId)}
          onClose={() => setIconPickerWidgetId(null)}
        />
      ) : null}
    </div>
  );
}
