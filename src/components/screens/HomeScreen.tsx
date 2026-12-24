import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Activity,
  ArrowRight,
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  Circle,
  FilePlus,
  Layers,
  Lock,
  Plus,
  Search,
  Server,
  SlidersHorizontal,
  Star,
  Target,
} from "lucide-react";
import type { Doc, Folder } from "../../types/models";
import type { TaskItem } from "../../types/screens";
import { backend, isDesktopRuntime } from "../../lib/backend";
import { formatDocTitle } from "../../lib/format";

interface HomeScreenProps {
  workspaceId?: string;
  docs: Doc[];
  folders?: Folder[];
  tasks: TaskItem[];
  flashcardDueCount: number;
  onToggleTask: (id: string) => void;
  onAddTask?: (input: string | Omit<TaskItem, "id">) => void;
  onOpenDoc: (id: string) => void;
  onCreateDoc: () => void;
  onNavigate: (view: string) => void;
  onOpenSearch: () => void;
  onOpenPlanner?: () => void;
}

function toLocalIso(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getGreeting(hour: number): string {
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

function stripMarkdown(md: string): string {
  return md
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, target, alias) => alias || target)
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^[#>*\-\d.]+\s+/gm, "")
    .replace(/[*_~]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

export function HomeScreen({
  workspaceId = "",
  docs,
  folders = [],
  tasks,
  flashcardDueCount,
  onToggleTask,
  onAddTask,
  onOpenDoc,
  onCreateDoc,
  onNavigate,
  onOpenSearch,
  onOpenPlanner,
}: HomeScreenProps) {
  const [now, setNow] = useState(() => new Date());
  const [quickTask, setQuickTask] = useState("");
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const prefsKey = `ln:home:prefs:${workspaceId || "default"}`;
  const [visibleSections, setVisibleSections] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem(prefsKey);
      if (saved) return JSON.parse(saved) as Record<string, boolean>;
    } catch {
      // ignore storage errors
    }
    return { weekStrip: true, focusRow: true, glance: true, recentNotes: true, knowledge: true };
  });

  function toggleSection(key: string) {
    setVisibleSections((prev) => {
      const next = { ...prev, [key]: prev[key] === false };
      try {
        localStorage.setItem(prefsKey, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }

  function resetSections() {
    const defaults = { weekStrip: true, focusRow: true, glance: true, recentNotes: true, knowledge: true };
    setVisibleSections(defaults);
    try {
      localStorage.setItem(prefsKey, JSON.stringify(defaults));
    } catch {
      // ignore
    }
  }
  const [goalAlerts, setGoalAlerts] = useState<{ id: string; title: string; pct: number }[]>([]);
  const [overview, setOverview] = useState({
    goalsCount: 0,
    goalsAvgPct: 0,
    attCount: 0,
    attBelowCount: 0,
    attLowestPct: 100,
    vmCount: 0,
    errCount: 0,
  });

  useEffect(() => {
    if (!isDesktopRuntime() || !workspaceId) return;
    let cancelled = false;
    Promise.all([
      backend.getSetting(`goals_data:${workspaceId}`).catch(() => null),
      backend.getSetting(`monitor_attendance:${workspaceId}`).catch(() => null),
      backend.getSetting(`lab_vms:${workspaceId}`).catch(() => null),
      backend.getSetting(`lab_errors:${workspaceId}`).catch(() => null),
    ]).then(([rawGoals, rawAtt, rawVms, rawErrs]) => {
      if (cancelled) return;
      const goals = rawGoals
        ? (JSON.parse(rawGoals) as {
            id: string;
            title: string;
            minConsistencyPct: number;
            items?: { status: string }[];
            logs?: { status: string }[];
          }[])
        : [];
      const safeGoals = Array.isArray(goals) ? goals : [];
      const alerts = safeGoals
        .map((g) => {
          const logs = g.logs ?? [];
          const done = logs.filter((l) => l.status === "done").length;
          const missed = logs.filter((l) => l.status === "missed").length;
          const total = done + missed;
          const pct = total > 0 ? Math.round((done / total) * 100) : 100;
          return { id: g.id, title: g.title, pct, min: g.minConsistencyPct ?? 75, total };
        })
        .filter((a) => a.total > 0 && a.pct < a.min)
        .map(({ id, title, pct }) => ({ id, title, pct }));
      const goalsAvgPct = safeGoals.length
        ? Math.round(
            safeGoals.reduce((sum, g) => {
              const items = g.items ?? [];
              const done = items.filter((i) => i.status === "completed").length;
              return sum + (items.length > 0 ? (done / items.length) * 100 : 0);
            }, 0) / safeGoals.length,
          )
        : 0;

      const att = rawAtt
        ? (JSON.parse(rawAtt) as { present: number; absent: number; minThreshold?: number }[])
        : [];
      const safeAtt = Array.isArray(att) ? att : [];
      let attBelowCount = 0;
      let attLowestPct = 100;
      for (const s of safeAtt) {
        const total = (s.present || 0) + (s.absent || 0);
        const pct = total > 0 ? Math.round((s.present / total) * 100) : 100;
        if (pct < (s.minThreshold ?? 75) && total > 0) attBelowCount++;
        if (total > 0 && pct < attLowestPct) attLowestPct = pct;
      }

      const vms = rawVms ? (JSON.parse(rawVms) as unknown[]) : [];
      const errs = rawErrs ? (JSON.parse(rawErrs) as unknown[]) : [];

      setGoalAlerts(alerts);
      setOverview({
        goalsCount: safeGoals.length,
        goalsAvgPct,
        attCount: safeAtt.length,
        attBelowCount,
        attLowestPct,
        vmCount: Array.isArray(vms) ? vms.length : 0,
        errCount: Array.isArray(errs) ? errs.length : 0,
      });
    });
    return () => {
      cancelled = true;
    };
  }, [workspaceId]);

  // Refresh greeting & date automatically if the app stays open past midnight.
  useEffect(() => {
    const t = window.setInterval(() => {
      const next = new Date();
      if (toLocalIso(next) !== toLocalIso(now) || next.getHours() !== now.getHours()) {
        setNow(next);
      }
    }, 60_000);
    return () => window.clearInterval(t);
  }, [now]);

  const todayIso = toLocalIso(now);
  const greeting = getGreeting(now.getHours());
  const dateLabel = now.toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });

  const folderMap = useMemo(() => new Map(folders.map((f) => [f.id, f.name])), [folders]);

  const stats = useMemo(() => {
    const open = tasks.filter((t) => !t.done);
    const overdue = open.filter((t) => t.dueDate && t.dueDate < todayIso);
    const dueToday = open.filter(
      (t) => t.dueDate === todayIso || (!t.dueDate && t.group === "today"),
    );

    const next7 = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(now);
      d.setDate(now.getDate() + i);
      const iso = toLocalIso(d);
      const count = open.filter((t) => t.dueDate === iso).length;
      return {
        iso,
        weekday: i === 0 ? "Today" : d.toLocaleDateString(undefined, { weekday: "short" }),
        day: d.getDate(),
        count,
        isToday: i === 0,
      };
    });

    return { overdue, dueToday, next7 };
  }, [tasks, now, todayIso]);

  const focusTasks = useMemo(
    () => [...stats.overdue, ...stats.dueToday].slice(0, 8),
    [stats.overdue, stats.dueToday],
  );
  const recentDocs = useMemo(() => docs.slice(0, 6), [docs]);
  const lastDoc = recentDocs[0];

  function handleQuickAdd(e: FormEvent) {
    e.preventDefault();
    const title = quickTask.trim();
    if (!title || !onAddTask) return;
    onAddTask(title);
    setQuickTask("");
  }

  return (
    <div className="screen-scroll">
      <div
        className="screen-inner"
        style={{
          maxWidth: 1040,
          margin: "0 auto",
          padding: "32px 40px 48px",
          gap: 28,
        }}
      >
        {/* 1. Editorial Header + Inline Status Strip */}
        <header style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div
            style={{
              display: "flex",
              alignItems: "flex-end",
              justifyContent: "space-between",
              gap: 16,
              flexWrap: "wrap",
            }}
          >
            <div>
              <div
                style={{
                  fontFamily: "var(--ln-font-mono)",
                  fontSize: 11,
                  letterSpacing: "0.04em",
                  textTransform: "uppercase",
                  color: "var(--ln-color-text-tertiary)",
                  marginBottom: 4,
                }}
              >
                {dateLabel}
              </div>
              <h1
                style={{
                  margin: 0,
                  fontFamily: "var(--ln-font-serif, Georgia, serif)",
                  fontSize: 30,
                  fontWeight: 500,
                  letterSpacing: "-0.02em",
                  lineHeight: 1.15,
                  color: "var(--ln-color-text-primary)",
                }}
              >
                {greeting}
              </h1>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 8, position: "relative" }}>
              <button
                type="button"
                className="ln-btn ln-btn--ghost ln-btn--sm"
                aria-expanded={customizeOpen}
                onClick={() => setCustomizeOpen((v) => !v)}
              >
                <SlidersHorizontal size={13} />
                <span>Customize</span>
              </button>
              {customizeOpen ? (
                <div
                  className="ln-card"
                  style={{
                    position: "absolute",
                    top: "calc(100% + 6px)",
                    right: 0,
                    zIndex: 50,
                    width: 220,
                    padding: 12,
                    display: "flex",
                    flexDirection: "column",
                    gap: 8,
                    boxShadow: "0 10px 30px rgba(0,0,0,0.12)",
                  }}
                >
                  <div className="ln-stat-label" style={{ textTransform: "uppercase", letterSpacing: "0.04em", fontSize: 10.5 }}>
                    Dashboard Sections
                  </div>
                  {[
                    { key: "weekStrip", label: "7-Day Strip" },
                    { key: "focusRow", label: "Today's Focus" },
                    { key: "glance", label: "At a Glance" },
                    { key: "recentNotes", label: "Recent Notes" },
                    { key: "knowledge", label: "Knowledge Activity" },
                  ].map((item) => (
                    <label key={item.key} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, cursor: "pointer" }}>
                      <input
                        type="checkbox"
                        checked={visibleSections[item.key] !== false}
                        onChange={() => toggleSection(item.key)}
                      />
                      {item.label}
                    </label>
                  ))}
                  <div style={{ borderTop: "1px solid var(--ln-color-border-subtle)", paddingTop: 6 }}>
                    <button type="button" className="ln-btn ln-btn--ghost ln-btn--sm" style={{ width: "100%", height: 26, fontSize: 11.5 }} onClick={resetSections}>
                      Reset to default
                    </button>
                  </div>
                </div>
              ) : null}
              <button
                type="button"
                className="ln-btn ln-btn--secondary ln-btn--sm"
                onClick={onOpenSearch}
              >
                <Search size={13} />
                <span>Search</span>
                <kbd className="ln-kbd" style={{ marginLeft: 4 }}>⌘K</kbd>
              </button>
              {onOpenPlanner ? (
                <button
                  type="button"
                  className="ln-btn ln-btn--secondary ln-btn--sm"
                  onClick={onOpenPlanner}
                >
                  <Plus size={13} />
                  <span>Plan with AI</span>
                </button>
              ) : null}
              <button
                type="button"
                className="ln-btn ln-btn--primary ln-btn--sm"
                onClick={onCreateDoc}
              >
                <Plus size={14} />
                <span>New note</span>
              </button>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              flexWrap: "wrap",
              fontFamily: "var(--ln-font-mono)",
              fontSize: 12,
              color: "var(--ln-color-text-secondary)",
              paddingTop: 2,
            }}
          >
            <button
              type="button"
              onClick={() => onNavigate("tasks")}
              style={{ background: "none", border: 0, padding: 0, cursor: "pointer", color: "inherit", font: "inherit" }}
            >
              {stats.dueToday.length} due today
            </button>
            <span aria-hidden="true" style={{ opacity: 0.35 }}>·</span>
            <button
              type="button"
              onClick={() => onNavigate("tasks")}
              style={{
                background: "none",
                border: 0,
                padding: 0,
                cursor: "pointer",
                font: "inherit",
                color: stats.overdue.length > 0 ? "var(--ln-color-danger-text)" : "inherit",
                fontWeight: stats.overdue.length > 0 ? 600 : 400,
              }}
            >
              {stats.overdue.length} overdue
            </button>
            <span aria-hidden="true" style={{ opacity: 0.35 }}>·</span>
            <button
              type="button"
              onClick={() => onNavigate("workspace")}
              style={{ background: "none", border: 0, padding: 0, cursor: "pointer", color: "inherit", font: "inherit" }}
            >
              {docs.length} {docs.length === 1 ? "note" : "notes"} in vault
            </button>
          </div>

          {goalAlerts.length > 0 ? (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, paddingTop: 2 }}>
              {goalAlerts.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  className="ln-badge ln-badge--warning"
                  style={{ cursor: "pointer", border: "1px solid var(--ln-color-border)" }}
                  onClick={() => onNavigate("goals")}
                >
                  ⚠ {a.title}: {a.pct}% consistency — Open Goals →
                </button>
              ))}
            </div>
          ) : null}
        </header>

        {/* 2. Compact 7-Day Strip */}
        {visibleSections.weekStrip !== false ? (
        <section
          aria-label="Upcoming 7 days"
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(7, minmax(0, 1fr))",
            gap: 8,
          }}
        >
          {stats.next7.map((d) => (
            <button
              key={d.iso}
              type="button"
              onClick={() => onNavigate("tasks")}
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 4,
                padding: "10px 6px",
                borderRadius: "var(--ln-radius-md)",
                border: d.isToday
                  ? "1px solid var(--ln-color-accent-border, var(--ln-color-accent))"
                  : "1px solid var(--ln-color-border)",
                background: d.isToday
                  ? "var(--ln-color-accent-subtle, var(--ln-color-surface))"
                  : "var(--ln-color-surface)",
                cursor: "pointer",
                color: "var(--ln-color-text-primary)",
              }}
            >
              <span
                style={{
                  fontFamily: "var(--ln-font-mono)",
                  fontSize: 10,
                  textTransform: "uppercase",
                  letterSpacing: "0.04em",
                  color: d.isToday ? "var(--ln-color-accent)" : "var(--ln-color-text-tertiary)",
                }}
              >
                {d.weekday}
              </span>
              <span style={{ fontSize: 15, fontWeight: d.isToday ? 650 : 500 }}>{d.day}</span>
              <span
                style={{
                  height: 14,
                  fontSize: 10,
                  fontFamily: "var(--ln-font-mono)",
                  color: d.count > 0 ? "var(--ln-color-accent)" : "transparent",
                }}
              >
                {d.count > 0 ? `${d.count} task${d.count === 1 ? "" : "s"}` : "·"}
              </span>
            </button>
          ))}
        </section>
        ) : null}

        {/* 3. Hero Focus Row (2-column asymmetric: 1.5fr / 1fr) */}
        {visibleSections.focusRow !== false ? (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "minmax(0, 1.5fr) minmax(0, 1fr)",
            gap: 16,
            alignItems: "start",
          }}
        >
          {/* Left: Today's Focus */}
          <section
            style={{
              background: "var(--ln-color-surface)",
              border: "1px solid var(--ln-color-border)",
              borderRadius: "var(--ln-radius-lg)",
              padding: 18,
              display: "flex",
              flexDirection: "column",
              gap: 12,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <h2 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>Today&apos;s Focus</h2>
              <button
                type="button"
                className="ln-btn ln-btn--ghost ln-btn--sm"
                style={{ height: 24, fontSize: 12 }}
                onClick={() => onNavigate("tasks")}
              >
                Plan week <ArrowRight size={12} />
              </button>
            </div>

            {onAddTask ? (
              <form onSubmit={handleQuickAdd} style={{ display: "flex", gap: 6 }}>
                <input
                  className="ln-input"
                  placeholder="+ Add a task for today…"
                  value={quickTask}
                  onChange={(e) => setQuickTask(e.target.value)}
                  style={{ height: 32, fontSize: 13 }}
                />
                {quickTask.trim() ? (
                  <button type="submit" className="ln-btn ln-btn--primary ln-btn--sm" style={{ height: 32 }}>
                    Add
                  </button>
                ) : null}
              </form>
            ) : null}

            {focusTasks.length === 0 ? (
              <div
                style={{
                  padding: "18px 0",
                  fontSize: 13,
                  color: "var(--ln-color-text-tertiary)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                }}
              >
                <span>Clear schedule for today.</span>
                <button
                  type="button"
                  onClick={() => onNavigate("tasks")}
                  style={{
                    background: "none",
                    border: 0,
                    padding: 0,
                    cursor: "pointer",
                    fontSize: 12,
                    color: "var(--ln-color-accent)",
                  }}
                >
                  Open calendar →
                </button>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                {focusTasks.map((task) => {
                  const isOverdue = Boolean(task.dueDate && task.dueDate < todayIso && !task.done);
                  return (
                    <div
                      key={task.id}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 10,
                        padding: "7px 6px",
                        borderRadius: "var(--ln-radius-sm)",
                        borderBottom: "1px solid var(--ln-color-border-subtle)",
                      }}
                    >
                      <button
                        type="button"
                        aria-label={task.done ? `Mark ${task.title} incomplete` : `Complete ${task.title}`}
                        onClick={() => onToggleTask(task.id)}
                        style={{
                          background: "none",
                          border: 0,
                          padding: 0,
                          display: "flex",
                          cursor: "pointer",
                          color: task.done ? "var(--ln-color-accent)" : "var(--ln-color-text-tertiary)",
                        }}
                      >
                        {task.done ? <CheckCircle2 size={16} /> : <Circle size={16} />}
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigate("tasks")}
                        style={{
                          flex: 1,
                          minWidth: 0,
                          textAlign: "left",
                          background: "none",
                          border: 0,
                          padding: 0,
                          cursor: "pointer",
                          fontSize: 13,
                          color: task.done ? "var(--ln-color-text-tertiary)" : "var(--ln-color-text-primary)",
                          textDecoration: task.done ? "line-through" : "none",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {task.title}
                      </button>
                      {isOverdue ? (
                        <span
                          style={{
                            fontFamily: "var(--ln-font-mono)",
                            fontSize: 10,
                            padding: "2px 6px",
                            borderRadius: 4,
                            background: "rgba(220, 38, 38, 0.1)",
                            color: "var(--ln-color-danger-text, #dc2626)",
                            flex: "none",
                          }}
                        >
                          {task.dueDate}
                        </span>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Right: Continue Studying */}
          <section
            style={{
              background: "var(--ln-color-surface)",
              border: "1px solid var(--ln-color-border)",
              borderRadius: "var(--ln-radius-lg)",
              padding: 18,
              display: "flex",
              flexDirection: "column",
              gap: 10,
            }}
          >
            <h2 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>Continue Studying</h2>

            <button
              type="button"
              onClick={() => onNavigate("study-workspace")}
              className="ln-btn ln-btn--primary"
              style={{
                justifyContent: "space-between",
                height: "auto",
                padding: "10px 12px",
                textAlign: "left",
              }}
            >
              <span style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                <BookOpen size={15} />
                <span style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
                  <span style={{ fontSize: 13, fontWeight: 600 }}>Study Workspace</span>
                  <span
                    style={{
                      fontSize: 11,
                      opacity: 0.85,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {lastDoc ? `Resume ${formatDocTitle(lastDoc.title)}` : "PDF, Video, Notes & AI"}
                  </span>
                </span>
              </span>
              <ArrowRight size={14} />
            </button>

            <button
              type="button"
              onClick={() => onNavigate("flashcards")}
              className="ln-list-row"
              style={{ padding: "10px 12px" }}
            >
              <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <Layers size={15} style={{ color: "var(--ln-color-text-tertiary)" }} />
                <span style={{ fontSize: 13, fontWeight: 500 }}>FSRS Review</span>
              </span>
              <span
                style={{
                  fontFamily: "var(--ln-font-mono)",
                  fontSize: 11,
                  color: flashcardDueCount > 0 ? "var(--ln-color-accent)" : "var(--ln-color-text-tertiary)",
                }}
              >
                {flashcardDueCount > 0 ? `${flashcardDueCount} due →` : "All caught up"}
              </span>
            </button>

            <button
              type="button"
              onClick={onCreateDoc}
              className="ln-list-row"
              style={{ padding: "10px 12px" }}
            >
              <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <FilePlus size={15} style={{ color: "var(--ln-color-text-tertiary)" }} />
                <span style={{ fontSize: 13, fontWeight: 500 }}>Quick Capture</span>
              </span>
              <span
                style={{
                  fontFamily: "var(--ln-font-mono)",
                  fontSize: 11,
                  color: "var(--ln-color-text-tertiary)",
                }}
              >
                New note →
              </span>
            </button>
          </section>
        </div>
        ) : null}

        {/* 3b. Everything at a Glance (Bird's-Eye Row) */}
        {visibleSections.glance !== false ? (
        <section
          aria-label="Everything at a glance"
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
            gap: 12,
          }}
        >
          {[
            {
              key: "goals",
              label: "Goals & CART",
              icon: Target,
              value: overview.goalsCount > 0 ? `${overview.goalsCount} active` : "None yet",
              meta: overview.goalsCount > 0 ? `${overview.goalsAvgPct}% roadmap avg` : "Add a goal →",
              warn: goalAlerts.length > 0,
              onClick: () => onNavigate("goals"),
            },
            {
              key: "monitor",
              label: "Attendance",
              icon: Activity,
              value: overview.attCount > 0 ? `${overview.attLowestPct}% min` : "No subjects",
              meta:
                overview.attBelowCount > 0
                  ? `${overview.attBelowCount} below 75%`
                  : overview.attCount > 0
                    ? `${overview.attCount} tracked · safe`
                    : "Track 75% →",
              warn: overview.attBelowCount > 0,
              onClick: () => onNavigate("monitor"),
            },
            {
              key: "tasks",
              label: "Tasks & Calendar",
              icon: CalendarCheck,
              value: `${tasks.filter((t) => !t.done).length} open`,
              meta:
                stats.overdue.length > 0
                  ? `${stats.overdue.length} overdue`
                  : `${tasks.filter((t) => t.done).length} completed`,
              warn: stats.overdue.length > 0,
              onClick: () => onNavigate("tasks"),
            },
            {
              key: "lab",
              label: "Lab & Systems",
              icon: Server,
              value: `${overview.vmCount} VMs`,
              meta: `${overview.errCount} error ${overview.errCount === 1 ? "log" : "logs"}`,
              warn: false,
              onClick: () => onNavigate("lab"),
            },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.key}
                type="button"
                onClick={card.onClick}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "flex-start",
                  gap: 6,
                  padding: "14px 16px",
                  textAlign: "left",
                  background: "var(--ln-color-surface)",
                  border: card.warn
                    ? "1px solid var(--ln-color-warning-border)"
                    : "1px solid var(--ln-color-border)",
                  borderRadius: "var(--ln-radius-lg)",
                  cursor: "pointer",
                  color: "var(--ln-color-text-primary)",
                }}
              >
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    fontFamily: "var(--ln-font-mono)",
                    fontSize: 10.5,
                    letterSpacing: "0.04em",
                    textTransform: "uppercase",
                    color: "var(--ln-color-text-tertiary)",
                  }}
                >
                  <Icon size={12} />
                  {card.label}
                </span>
                <span style={{ fontSize: 16, fontWeight: 600, letterSpacing: "-0.01em" }}>
                  {card.value}
                </span>
                <span
                  style={{
                    fontFamily: "var(--ln-font-mono)",
                    fontSize: 11,
                    color: card.warn
                      ? "var(--ln-color-warning-text)"
                      : "var(--ln-color-text-secondary)",
                  }}
                >
                  {card.meta}
                </span>
              </button>
            );
          })}
        </section>
        ) : null}

        {/* 4. Recent Notes Grid */}
        {visibleSections.recentNotes !== false ? (
        <section style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <h2 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>Recent notes</h2>
            <button
              type="button"
              className="ln-btn ln-btn--ghost ln-btn--sm"
              style={{ height: 24, fontSize: 12 }}
              onClick={() => onNavigate("workspace")}
            >
              Open editor <ArrowRight size={12} />
            </button>
          </div>

          {recentDocs.length === 0 ? (
            <div className="ln-empty" style={{ padding: 28 }}>
              No notes in this vault yet. Click <strong>New note</strong> to start writing.
            </div>
          ) : (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
                gap: 12,
              }}
            >
              {recentDocs.map((doc) => {
                const ext = (doc.contentPath ?? doc.title).split(".").pop()?.toLowerCase() ?? "";
                const isBinary = /^(pdf|pptx|ppt|docx|doc|xlsx|xls|csv|png|jpg|jpeg|webp|svg)$/.test(ext);
                const typeLabel =
                  ext === "pdf"
                    ? "PDF Document"
                    : ext === "pptx" || ext === "ppt"
                      ? "PowerPoint Deck"
                      : ext === "docx" || ext === "doc"
                        ? "Word Document"
                        : ext === "xlsx" || ext === "xls" || ext === "csv"
                          ? "Spreadsheet"
                          : isBinary
                            ? `${ext.toUpperCase()} File`
                            : "";
                const excerpt = isBinary ? typeLabel : stripMarkdown(doc.content);
                const words = countWords(doc.content);
                const folderName = doc.folderId ? folderMap.get(doc.folderId) : undefined;
                return (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => onOpenDoc(doc.id)}
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "flex-start",
                      gap: 8,
                      padding: 16,
                      textAlign: "left",
                      background: "var(--ln-color-surface)",
                      border: "1px solid var(--ln-color-border)",
                      borderRadius: "var(--ln-radius-lg)",
                      cursor: "pointer",
                      color: "var(--ln-color-text-primary)",
                      minHeight: 118,
                    }}
                  >
                    <div
                      style={{
                        width: "100%",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 8,
                      }}
                    >
                      <span
                        style={{
                          fontSize: 14,
                          fontWeight: 600,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {formatDocTitle(doc.title)}
                      </span>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 4, flex: "none", color: "var(--ln-color-text-tertiary)" }}>
                        {doc.starred ? <Star size={12} /> : null}
                        {doc.isPrivate ? <Lock size={12} /> : null}
                      </span>
                    </div>

                    <p
                      style={{
                        margin: 0,
                        fontSize: 12.5,
                        lineHeight: 1.5,
                        color: excerpt ? "var(--ln-color-text-secondary)" : "var(--ln-color-text-tertiary)",
                        fontStyle: excerpt ? "normal" : "italic",
                        display: "-webkit-box",
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: "vertical",
                        overflow: "hidden",
                      }}
                    >
                      {excerpt || "Empty note"}
                    </p>

                    <div
                      style={{
                        marginTop: "auto",
                        width: "100%",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 10,
                        fontFamily: "var(--ln-font-mono)",
                        fontSize: 11,
                        color: "var(--ln-color-text-tertiary)",
                      }}
                    >
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0 }}>
                        {folderName || "Vault root"}
                      </span>
                      <span style={{ flex: "none" }}>
                        {isBinary ? ext.toUpperCase() : `${words} ${words === 1 ? "word" : "words"}`}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
        ) : null}

        {/* 5. Knowledge Activity (Starred & Revisit) */}
        {visibleSections.knowledge !== false && docs.length > 6 ? (
          <section style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <h2 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>Revisit from vault</h2>
              <span className="ln-stat-label" style={{ fontFamily: "var(--ln-font-mono)", fontSize: 11 }}>
                {docs.filter((d) => d.starred).length} starred · {docs.length} total
              </span>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 10 }}>
              {[...docs.filter((d) => d.starred), ...docs.slice(6)]
                .filter((d, i, arr) => arr.findIndex((x) => x.id === d.id) === i)
                .slice(0, 4)
                .map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    className="ln-card"
                    style={{
                      padding: "12px 14px",
                      textAlign: "left",
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 8,
                    }}
                    onClick={() => onOpenDoc(d.id)}
                  >
                    <span style={{ fontSize: 13, fontWeight: 500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {formatDocTitle(d.title)}
                    </span>
                    <ArrowRight size={13} style={{ flex: "none", color: "var(--ln-color-text-tertiary)" }} />
                  </button>
                ))}
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}
