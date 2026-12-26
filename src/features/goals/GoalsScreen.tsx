import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Pencil,
  Plus,
  Target,
  Trash2,
} from "lucide-react";
import { backend, isDesktopRuntime } from "../../lib/backend";
import type { TaskItem } from "../../types/screens";
import { GoalWizardModal } from "./GoalWizardModal";

export type GoalCategory = "academic" | "course" | "roadmap" | "project" | "habit";

export interface GoalItem {
  id: string;
  groupName: string;
  title: string;
  estimatedMins: number;
  status: "not_started" | "in_progress" | "completed";
  cartConcept: boolean;
  cartAnswer: boolean;
  cartRevision: boolean;
  cartTest: boolean;
}

export interface GoalDailyLog {
  id: string;
  logDate: string;
  subLabel: string;
  status: "done" | "missed" | "skipped";
  actualHours: number;
}

export interface GoalReflection {
  id: string;
  entryType: "mistake" | "error_fix" | "insight";
  issue: string;
  rootCause: string;
  solution: string;
}

export interface GoalRecord {
  id: string;
  title: string;
  category: GoalCategory;
  targetDate: string;
  dailyTargetHours: number;
  minConsistencyPct: number;
  enableCart: boolean;
  enableAttendance: boolean;
  enableTimeLog: boolean;
  items: GoalItem[];
  logs: GoalDailyLog[];
  reflections: GoalReflection[];
}

function recoveryCount(done: number, missed: number, minPct: number): number {
  const total = done + missed;
  if (total <= 0) return 0;
  const ratio = minPct / 100;
  if (ratio >= 1 || (done / total) * 100 >= minPct) return 0;
  return Math.max(0, Math.ceil((ratio * total - done) / (1 - ratio)));
}

function goalStats(goal: GoalRecord) {
  const totalItems = goal.items.length;
  const completedItems = goal.items.filter((i) => i.status === "completed").length;
  const completionPct = totalItems > 0 ? Math.round((completedItems / totalItems) * 100) : 0;
  const doneLogs = goal.logs.filter((l) => l.status === "done").length;
  const missedLogs = goal.logs.filter((l) => l.status === "missed").length;
  const consTotal = doneLogs + missedLogs;
  const consistencyPct = consTotal > 0 ? Math.round((doneLogs / consTotal) * 100) : 100;
  const below = consTotal > 0 && consistencyPct < goal.minConsistencyPct;
  const needed = recoveryCount(doneLogs, missedLogs, goal.minConsistencyPct);
  const hoursLogged = goal.logs.reduce((s, l) => s + (l.actualHours || 0), 0);
  return { totalItems, completedItems, completionPct, consistencyPct, below, needed, hoursLogged };
}

interface GoalsScreenProps {
  workspaceId: string;
  selectedModelId?: string | null;
  onScheduleTasks?: (tasks: Omit<TaskItem, "id">[], replaceGoalId?: string) => void;
  onDeleteGoalTasks?: (goalTitle: string, goalId?: string) => void;
  onCreateGoalFolders?: (goalFolder: string, subFolders: string[]) => void;
  onToast?: (msg: string) => void;
}

export function GoalsScreen({
  workspaceId,
  selectedModelId,
  onScheduleTasks,
  onDeleteGoalTasks,
  onCreateGoalFolders,
  onToast,
}: GoalsScreenProps) {
  const [goals, setGoals] = useState<GoalRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tab, setTab] = useState<"roadmap" | "ltm" | "reflections" | "review">("roadmap");
  const [showNew, setShowNew] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);



  const [itemGroup, setItemGroup] = useState("Phase 1");
  const [itemTitle, setItemTitle] = useState("");
  const [itemMins, setItemMins] = useState(45);

  const [logSub, setLogSub] = useState("general");
  const [logHours, setLogHours] = useState(1);

  const [refIssue, setRefIssue] = useState("");
  const [refCause, setRefCause] = useState("");
  const [refSol, setRefSol] = useState("");

  useEffect(() => {
    if (!isDesktopRuntime()) return;
    let cancelled = false;
    backend
      .getSetting(`goals_data:${workspaceId}`)
      .then((raw) => {
        if (cancelled) return;
        const loaded = raw ? (JSON.parse(raw) as GoalRecord[]) : [];
        setGoals(loaded);
        if (loaded.length > 0) setSelectedId((prev) => prev ?? loaded[0].id);
      })
      .catch(() => {
        if (!cancelled) setGoals([]);
      });
    return () => {
      cancelled = true;
    };
  }, [workspaceId]);

  function persist(next: GoalRecord[]) {
    setGoals(next);
    if (isDesktopRuntime()) {
      backend.setSetting(`goals_data:${workspaceId}`, JSON.stringify(next)).catch(() => { });
    }
  }

  function updateGoal(id: string, fn: (g: GoalRecord) => GoalRecord) {
    persist(goals.map((g) => (g.id === id ? fn(g) : g)));
  }



  const activeGoal = useMemo(() => goals.find((g) => g.id === selectedId) ?? null, [goals, selectedId]);

  if (activeGoal) {
    const st = goalStats(activeGoal);
    return (
      <div className="screen-scroll">
        <div className="screen-inner" style={{ maxWidth: 1180, margin: "0 auto", gap: 16 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <button
                type="button"
                className="ln-btn ln-btn--ghost ln-btn--sm"
                onClick={() => {
                  setSelectedId(null);
                  setEditingTitle(false);
                  setConfirmDelete(false);
                }}
              >
                <ArrowLeft size={14} /> All Goals
              </button>
              <div>
                {editingTitle ? (
                  <form
                    style={{ display: "flex", alignItems: "center", gap: 6 }}
                    onSubmit={(e) => {
                      e.preventDefault();
                      const next = draftTitle.trim();
                      if (next) {
                        updateGoal(activeGoal.id, (g) => ({ ...g, title: next }));
                        onToast?.(`Renamed goal to “${next}”.`);
                      }
                      setEditingTitle(false);
                    }}
                  >
                    <input
                      className="ln-input"
                      style={{ height: 30, fontSize: 15, fontWeight: 600, minWidth: 200 }}
                      value={draftTitle}
                      onChange={(e) => setDraftTitle(e.target.value)}
                      autoFocus
                      onKeyDown={(e) => {
                        if (e.key === "Escape") setEditingTitle(false);
                      }}
                    />
                    <button type="submit" className="ln-btn ln-btn--primary ln-btn--icon ln-btn--sm" style={{ width: 28, height: 28 }} aria-label="Save goal title">
                      <Check size={14} />
                    </button>
                  </form>
                ) : (
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <h1 style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>{activeGoal.title}</h1>
                    <button
                      type="button"
                      className="ln-btn ln-btn--ghost ln-btn--icon ln-btn--sm"
                      style={{ width: 24, height: 24 }}
                      title="Rename goal"
                      aria-label="Rename goal"
                      onClick={() => {
                        setDraftTitle(activeGoal.title);
                        setEditingTitle(true);
                      }}
                    >
                      <Pencil size={13} />
                    </button>
                    <button
                      type="button"
                      className={`ln-btn ln-btn--sm ${confirmDelete ? "ln-btn--primary" : "ln-btn--ghost"}`}
                      style={{
                        height: 24,
                        fontSize: 11.5,
                        padding: confirmDelete ? "0 8px" : "0 6px",
                        background: confirmDelete ? "var(--ln-color-danger-text)" : undefined,
                        borderColor: confirmDelete ? "var(--ln-color-danger-text)" : undefined,
                        color: confirmDelete ? "var(--ln-color-surface)" : "var(--ln-color-text-tertiary)",
                      }}
                      title="Delete goal"
                      onClick={() => {
                        if (!confirmDelete) {
                          setConfirmDelete(true);
                          window.setTimeout(() => setConfirmDelete(false), 3500);
                          return;
                        }
                        const deletedTitle = activeGoal.title;
                        const deletedId = activeGoal.id;
                        persist(goals.filter((g) => g.id !== deletedId));
                        onDeleteGoalTasks?.(deletedTitle, deletedId);
                        setSelectedId(null);
                        setConfirmDelete(false);
                        onToast?.(`Deleted goal “${deletedTitle}” and its Calendar blocks.`);
                      }}
                    >
                      <Trash2 size={12} />
                      {confirmDelete ? " Confirm delete" : ""}
                    </button>
                  </div>
                )}
                <div className="ln-stat-label">
                  {activeGoal.category} · {st.completionPct}% roadmap · {st.consistencyPct}% consistency · {st.hoursLogged.toFixed(1)}h logged
                </div>
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              {onScheduleTasks ? (
                <button
                  type="button"
                  className="ln-btn ln-btn--secondary ln-btn--sm"
                  onClick={() => {
                    const pending = activeGoal.items.filter((i) => i.status !== "completed");
                    if (pending.length === 0) {
                      onToast?.("All topics are already completed!");
                      return;
                    }
                    const start = new Date();
                    const tasks = pending.map((it, idx) => {
                      const d = new Date(start);
                      d.setDate(start.getDate() + idx);
                      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
                      return {
                        title: `${activeGoal.title}: ${it.title}`,
                        description: `Section: ${it.groupName}`,
                        group: (idx === 0 ? "today" : "upcoming") as "today" | "upcoming",
                        priority: "high" as const,
                        dueLabel: iso,
                        dueDate: iso,
                        startTime: "16:00",
                        endTime: "17:00",
                        allDay: false,
                        category: "research" as const,
                        status: "todo" as const,
                        done: false,
                        attachments: [
                          `goal-id:${activeGoal.id}`,
                          `goal-item:${it.id}`,
                          `goal:${activeGoal.title}`,
                          `group:${it.groupName}`,
                        ],
                      };
                    });
                    onScheduleTasks(tasks, activeGoal.id);
                    onToast?.(`Rebalanced ${tasks.length} pending topics onto your Calendar.`);
                  }}
                >
                  Rebalance Schedule
                </button>
              ) : null}
              <div className="ln-tabs">
                <button type="button" className={`ln-tab${tab === "roadmap" ? " is-active" : ""}`} onClick={() => setTab("roadmap")}>
                  Roadmap &amp; CART
                </button>
                <button type="button" className={`ln-tab${tab === "ltm" ? " is-active" : ""}`} onClick={() => setTab("ltm")}>
                  LTM Tracker
                </button>
                <button type="button" className={`ln-tab${tab === "reflections" ? " is-active" : ""}`} onClick={() => setTab("reflections")}>
                  Reflections
                </button>
                <button type="button" className={`ln-tab${tab === "review" ? " is-active" : ""}`} onClick={() => setTab("review")}>
                  Weekly Review{(() => {
                    const n = activeGoal.items.filter((i) => i.cartConcept && (!i.cartRevision || !i.cartTest)).length;
                    return n > 0 ? ` (${n})` : "";
                  })()}
                </button>
              </div>
            </div>
          </div>

          {/* Goal Hero Card: Countdown + CART Bars + Next Recommended Topic */}
          {(() => {
            const total = activeGoal.items.length || 1;
            const cCount = activeGoal.items.filter((i) => i.cartConcept).length;
            const aCount = activeGoal.items.filter((i) => i.cartAnswer).length;
            const rCount = activeGoal.items.filter((i) => i.cartRevision).length;
            const tCount = activeGoal.items.filter((i) => i.cartTest).length;
            const nextItem = activeGoal.items.find((i) => i.status !== "completed");
            const daysLeft = activeGoal.targetDate
              ? Math.ceil((new Date(`${activeGoal.targetDate}T23:59:59`).getTime() - Date.now()) / 86400000)
              : null;
            const remainingMins = activeGoal.items
              .filter((i) => i.status !== "completed")
              .reduce((sum, i) => sum + (i.estimatedMins || 45), 0);
            const remainingHrs = remainingMins / 60;
            const requiredPerDay = daysLeft && daysLeft > 0 ? remainingHrs / daysLeft : remainingHrs;
            const behindPace = activeGoal.dailyTargetHours > 0 && requiredPerDay > activeGoal.dailyTargetHours + 0.05;
            const projectedDays = activeGoal.dailyTargetHours > 0 ? Math.ceil(remainingHrs / activeGoal.dailyTargetHours) : null;
            const projectedDate = projectedDays !== null
              ? new Date(Date.now() + projectedDays * 86400000).toLocaleDateString(undefined, { month: "short", day: "numeric" })
              : null;
            return (
              <div className="ln-card" style={{ padding: 18, display: "grid", gridTemplateColumns: "minmax(0, 1.3fr) minmax(0, 1fr)", gap: 20, alignItems: "center" }}>
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                    <span style={{ fontSize: 12.5, fontWeight: 600 }}>CART Mastery &amp; Pace</span>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                      {remainingMins > 0 ? (
                        <span
                          className={`ln-badge${behindPace ? " ln-badge--warning" : " ln-badge--accent"}`}
                          style={{ fontFamily: "var(--ln-font-mono)" }}
                        >
                          {behindPace
                            ? `Behind · ${requiredPerDay.toFixed(1)}h/d needed`
                            : `On Track · ${requiredPerDay.toFixed(1)}h/d`}
                        </span>
                      ) : null}
                      {daysLeft !== null ? (
                        <span
                          className={`ln-badge${daysLeft <= 3 ? " ln-badge--warning" : " ln-badge--accent"}`}
                          style={{ fontFamily: "var(--ln-font-mono)" }}
                        >
                          {daysLeft > 0 ? `${daysLeft}d left` : daysLeft === 0 ? "Due today" : `${Math.abs(daysLeft)}d overdue`}
                        </span>
                      ) : null}
                    </div>
                  </div>
                  {projectedDate && remainingMins > 0 ? (
                    <div className="ln-stat-label" style={{ fontFamily: "var(--ln-font-mono)" }}>
                      {remainingHrs.toFixed(1)}h remaining · Projected finish: {projectedDate} (at {activeGoal.dailyTargetHours}h/day)
                    </div>
                  ) : null}
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 10 }}>
                    {[
                      { label: "Concept", count: cCount },
                      { label: "Answer", count: aCount },
                      { label: "Revision", count: rCount },
                      { label: "Test", count: tCount },
                    ].map((b) => (
                      <div key={b.label} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, fontFamily: "var(--ln-font-mono)" }}>
                          <span>{b.label}</span>
                          <span>{b.count}/{activeGoal.items.length}</span>
                        </div>
                        <div style={{ height: 6, borderRadius: 99, background: "var(--ln-color-surface-sunken)", overflow: "hidden" }}>
                          <div style={{ height: "100%", width: `${Math.round((b.count / total) * 100)}%`, background: "var(--ln-color-accent)", borderRadius: 99 }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                <div style={{ paddingLeft: 18, borderLeft: "1px solid var(--ln-color-border-subtle)", display: "flex", flexDirection: "column", gap: 6 }}>
                  <span className="ln-stat-label" style={{ textTransform: "uppercase", fontSize: 10.5, letterSpacing: "0.04em" }}>
                    Next Up
                  </span>
                  {nextItem ? (
                    <>
                      <div style={{ fontSize: 14, fontWeight: 600 }}>{nextItem.title}</div>
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                        <span className="ln-stat-label">{nextItem.groupName} · {nextItem.estimatedMins}m</span>
                        <button
                          type="button"
                          className="ln-btn ln-btn--primary ln-btn--sm"
                          style={{ height: 26, fontSize: 11.5 }}
                          onClick={() =>
                            updateGoal(activeGoal.id, (g) => ({
                              ...g,
                              items: g.items.map((it) =>
                                it.id === nextItem.id
                                  ? { ...it, status: "completed", cartConcept: true, cartAnswer: true, cartRevision: true, cartTest: true }
                                  : it,
                              ),
                            }))
                          }
                        >
                          <Check size={12} /> Mark done
                        </button>
                      </div>
                    </>
                  ) : (
                    <div style={{ fontSize: 13.5, color: "var(--ln-color-accent)", fontWeight: 600 }}>
                      All topics completed!
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {st.below ? (
            <div className="ln-notice" style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <AlertTriangle size={14} />
              <span>
                Consistency is {st.consistencyPct}% (below {activeGoal.minConsistencyPct}%). Complete the next <strong>{st.needed}</strong> consecutive sessions to recover.
              </span>
            </div>
          ) : null}

          {tab === "roadmap" ? (
            <>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!itemTitle.trim()) return;
                  updateGoal(activeGoal.id, (g) => ({
                    ...g,
                    items: [
                      ...g.items,
                      {
                        id: `gi-${Date.now()}`,
                        groupName: itemGroup.trim() || "General",
                        title: itemTitle.trim(),
                        estimatedMins: itemMins,
                        status: "not_started",
                        cartConcept: false,
                        cartAnswer: false,
                        cartRevision: false,
                        cartTest: false,
                      },
                    ],
                  }));
                  setItemTitle("");
                }}
                style={{ display: "flex", gap: 8, flexWrap: "wrap" }}
              >
                <input className="ln-input" placeholder="Section / Phase" value={itemGroup} onChange={(e) => setItemGroup(e.target.value)} style={{ width: 150 }} />
                <input className="ln-input" placeholder="Topic / Lecture title" value={itemTitle} onChange={(e) => setItemTitle(e.target.value)} style={{ flex: 1, minWidth: 200 }} />
                <input type="number" className="ln-input" min={5} value={itemMins} onChange={(e) => setItemMins(Number(e.target.value) || 30)} style={{ width: 80 }} />
                <button type="submit" className="ln-btn ln-btn--primary ln-btn--sm">
                  <Plus size={14} /> Add topic
                </button>
              </form>

              {activeGoal.items.length === 0 ? (
                <div className="ln-empty" style={{ padding: 28 }}>No topics yet. Add your first syllabus topic above.</div>
              ) : (
                <div className="ln-card" style={{ padding: 0, overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                    <thead>
                      <tr style={{ background: "var(--ln-color-surface-sunken)", textAlign: "left" }}>
                        <th style={{ padding: "8px 12px" }}>Group</th>
                        <th style={{ padding: "8px 12px" }}>Topic</th>
                        <th style={{ padding: "8px 12px" }}>Est.</th>
                        {activeGoal.enableCart ? <th style={{ padding: "8px 12px" }}>C · A · R · T</th> : <th style={{ padding: "8px 12px" }}>Status</th>}
                        <th style={{ padding: "8px 12px", textAlign: "right" }} />
                      </tr>
                    </thead>
                    <tbody>
                      {activeGoal.items.map((item) => {
                        const toggleCart = (key: "cartConcept" | "cartAnswer" | "cartRevision" | "cartTest") => {
                          updateGoal(activeGoal.id, (g) => ({
                            ...g,
                            items: g.items.map((it) => {
                              if (it.id !== item.id) return it;
                              const next = { ...it, [key]: !it[key] };
                              const count = [next.cartConcept, next.cartAnswer, next.cartRevision, next.cartTest].filter(Boolean).length;
                              next.status = count === 4 ? "completed" : count > 0 ? "in_progress" : "not_started";
                              return next;
                            }),
                          }));
                        };
                        return (
                          <tr key={item.id} style={{ borderTop: "1px solid var(--ln-color-border-subtle)" }}>
                            <td style={{ padding: "8px 12px", fontSize: 12, color: "var(--ln-color-text-secondary)" }}>{item.groupName}</td>
                            <td style={{ padding: "8px 12px", fontWeight: 500 }}>{item.title}</td>
                            <td style={{ padding: "8px 12px", fontFamily: "var(--ln-font-mono)", fontSize: 11 }}>{item.estimatedMins}m</td>
                            <td style={{ padding: "8px 12px" }}>
                              {activeGoal.enableCart ? (
                                <div style={{ display: "inline-flex", gap: 4 }}>
                                  {(
                                    [
                                      ["C", "cartConcept"],
                                      ["A", "cartAnswer"],
                                      ["R", "cartRevision"],
                                      ["T", "cartTest"],
                                    ] as const
                                  ).map(([lbl, k]) => (
                                    <button
                                      key={lbl}
                                      type="button"
                                      className={`ln-btn ln-btn--sm ${item[k] ? "ln-btn--primary" : "ln-btn--secondary"}`}
                                      style={{ width: 26, height: 22, padding: 0, fontSize: 11 }}
                                      onClick={() => toggleCart(k)}
                                    >
                                      {lbl}
                                    </button>
                                  ))}
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  className={`ln-btn ln-btn--sm ${item.status === "completed" ? "ln-btn--primary" : "ln-btn--secondary"}`}
                                  style={{ height: 22, fontSize: 11 }}
                                  onClick={() =>
                                    updateGoal(activeGoal.id, (g) => ({
                                      ...g,
                                      items: g.items.map((it) =>
                                        it.id === item.id
                                          ? { ...it, status: it.status === "completed" ? "not_started" : "completed" }
                                          : it,
                                      ),
                                    }))
                                  }
                                >
                                  {item.status === "completed" ? "Done" : "Mark done"}
                                </button>
                              )}
                            </td>
                            <td style={{ padding: "8px 12px", textAlign: "right" }}>
                              <button
                                type="button"
                                className="ln-btn ln-btn--ghost ln-btn--icon ln-btn--sm"
                                onClick={() =>
                                  updateGoal(activeGoal.id, (g) => ({
                                    ...g,
                                    items: g.items.filter((it) => it.id !== item.id),
                                  }))
                                }
                              >
                                <Trash2 size={12} />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          ) : null}

          {tab === "ltm" ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div className="ln-card" style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <input className="ln-input" placeholder="Sub-label (e.g. EIT(CL))" value={logSub} onChange={(e) => setLogSub(e.target.value)} style={{ width: 160, height: 30 }} />
                <input type="number" step="0.5" min="0" max="16" className="ln-input" value={logHours} onChange={(e) => setLogHours(Number(e.target.value) || 0)} style={{ width: 80, height: 30 }} />
                <span className="ln-stat-label">hrs</span>
                {(["done", "missed", "skipped"] as const).map((status) => (
                  <button
                    key={status}
                    type="button"
                    className={`ln-btn ln-btn--sm ${status === "done" ? "ln-btn--primary" : "ln-btn--secondary"}`}
                    onClick={() =>
                      updateGoal(activeGoal.id, (g) => ({
                        ...g,
                        logs: [
                          {
                            id: `gl-${Date.now()}`,
                            logDate: new Date().toISOString().slice(0, 10),
                            subLabel: logSub.trim() || "general",
                            status,
                            actualHours: status === "done" ? logHours : 0,
                          },
                          ...g.logs,
                        ],
                      }))
                    }
                  >
                    Log {status[0].toUpperCase() + status.slice(1)}
                  </button>
                ))}
              </div>
              {activeGoal.logs.length === 0 ? (
                <div className="ln-empty" style={{ padding: 24 }}>No daily logs yet. Log today&apos;s session above.</div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  {activeGoal.logs.slice(0, 20).map((l) => (
                    <div key={l.id} className="ln-card" style={{ padding: "8px 12px", display: "flex", justifyContent: "space-between", fontSize: 12.5 }}>
                      <span>
                        <strong style={{ fontFamily: "var(--ln-font-mono)" }}>{l.logDate}</strong> · {l.subLabel}
                      </span>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                        <span className={`ln-badge${l.status === "done" ? " ln-badge--accent" : l.status === "missed" ? " ln-badge--warning" : ""}`}>
                          {l.status}
                        </span>
                        <span className="ln-stat-label">{l.actualHours}h</span>
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : null}

          {tab === "reflections" ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!refIssue.trim()) return;
                  updateGoal(activeGoal.id, (g) => ({
                    ...g,
                    reflections: [
                      {
                        id: `rf-${Date.now()}`,
                        entryType: "mistake",
                        issue: refIssue.trim(),
                        rootCause: refCause.trim(),
                        solution: refSol.trim(),
                      },
                      ...g.reflections,
                    ],
                  }));
                  setRefIssue("");
                  setRefCause("");
                  setRefSol("");
                }}
                style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr auto", gap: 8 }}
              >
                <input className="ln-input" placeholder="Issue / Mistake" value={refIssue} onChange={(e) => setRefIssue(e.target.value)} />
                <input className="ln-input" placeholder="Root cause" value={refCause} onChange={(e) => setRefCause(e.target.value)} />
                <input className="ln-input" placeholder="Fix / Action" value={refSol} onChange={(e) => setRefSol(e.target.value)} />
                <button type="submit" className="ln-btn ln-btn--primary ln-btn--sm">
                  <Plus size={14} /> Log
                </button>
              </form>
              {activeGoal.reflections.map((r) => (
                <div key={r.id} className="ln-card" style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12.5 }}>
                  <strong>{r.issue}</strong>
                  {r.rootCause ? <span className="ln-stat-label">Cause: {r.rootCause}</span> : null}
                  {r.solution ? <span style={{ color: "var(--ln-color-accent)" }}>Fix: {r.solution}</span> : null}
                </div>
              ))}
            </div>
          ) : null}

          {tab === "review" ? (() => {
            const weekAgoIso = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
            const weekLogs = activeGoal.logs.filter((l) => l.logDate >= weekAgoIso);
            const weekHours = weekLogs.reduce((s, l) => s + (l.actualHours || 0), 0);
            const weekTarget = (activeGoal.dailyTargetHours || 1) * 7;
            const weekDone = weekLogs.filter((l) => l.status === "done").length;
            const weekMissed = weekLogs.filter((l) => l.status === "missed").length;
            const needsRevision = activeGoal.items.filter(
              (i) => i.cartConcept && (!i.cartRevision || !i.cartTest),
            );
            return (
              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 12 }}>
                  <div className="ln-card" style={{ padding: 14 }}>
                    <div className="ln-stat-label">Hours This Week</div>
                    <div style={{ fontSize: 22, fontWeight: 600, fontFamily: "var(--ln-font-mono)", marginTop: 4 }}>
                      {weekHours.toFixed(1)}h <span className="ln-stat-label">/ {weekTarget.toFixed(1)}h</span>
                    </div>
                  </div>
                  <div className="ln-card" style={{ padding: 14 }}>
                    <div className="ln-stat-label">Weekly Sessions</div>
                    <div style={{ fontSize: 22, fontWeight: 600, fontFamily: "var(--ln-font-mono)", marginTop: 4 }}>
                      {weekDone} done <span className="ln-stat-label">· {weekMissed} missed</span>
                    </div>
                  </div>
                  <div className="ln-card" style={{ padding: 14 }}>
                    <div className="ln-stat-label">Needs Revision (C → R/T)</div>
                    <div style={{ fontSize: 22, fontWeight: 600, fontFamily: "var(--ln-font-mono)", marginTop: 4 }}>
                      {needsRevision.length}
                    </div>
                  </div>
                </div>

                <div className="ln-card" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 10 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 600 }}>Revision &amp; Self-Test Queue</div>
                  {needsRevision.length === 0 ? (
                    <div className="ln-stat-label">
                      No topics stuck in Concept. Every learned topic is revised and tested!
                    </div>
                  ) : (
                    needsRevision.map((it) => (
                      <div
                        key={it.id}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 10,
                          padding: "8px 0",
                          borderTop: "1px solid var(--ln-color-border-subtle)",
                        }}
                      >
                        <div>
                          <div style={{ fontSize: 13, fontWeight: 500 }}>{it.title}</div>
                          <div className="ln-stat-label">{it.groupName} · {it.estimatedMins}m</div>
                        </div>
                        <div style={{ display: "flex", gap: 6 }}>
                          {!it.cartRevision ? (
                            <button
                              type="button"
                              className="ln-btn ln-btn--secondary ln-btn--sm"
                              style={{ height: 26, fontSize: 11.5 }}
                              onClick={() =>
                                updateGoal(activeGoal.id, (g) => ({
                                  ...g,
                                  items: g.items.map((x) => (x.id === it.id ? { ...x, cartRevision: true } : x)),
                                }))
                              }
                            >
                              Mark Revised
                            </button>
                          ) : null}
                          {!it.cartTest ? (
                            <button
                              type="button"
                              className="ln-btn ln-btn--primary ln-btn--sm"
                              style={{ height: 26, fontSize: 11.5 }}
                              onClick={() =>
                                updateGoal(activeGoal.id, (g) => ({
                                  ...g,
                                  items: g.items.map((x) =>
                                    x.id === it.id ? { ...x, cartTest: true, status: "completed" } : x,
                                  ),
                                }))
                              }
                            >
                              Mark Tested
                            </button>
                          ) : null}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })() : null}
        </div>
      </div>
    );
  }

  return (
    <div className="screen-scroll">
      <div className="screen-inner" style={{ maxWidth: 1180, margin: "0 auto", gap: 18 }}>
        <div className="screen-header">
          <div>
            <h1 className="screen-title">Goals (LTM &amp; CART)</h1>
            <p className="screen-subtitle">
              Track exams, courses, roadmaps, and habits with CART mastery and consistency alerts.
            </p>
          </div>
          <button type="button" className="ln-btn ln-btn--primary ln-btn--sm" onClick={() => setShowNew(true)}>
            <Plus size={14} /> New Goal Wizard
          </button>
        </div>

        {showNew ? (
          <GoalWizardModal
            selectedModelId={selectedModelId}
            onClose={() => setShowNew(false)}
            onToast={onToast}
            onComplete={({ goal, foldersToCreate, scheduledTasks }) => {
              persist([goal, ...goals]);
              onCreateGoalFolders?.(foldersToCreate.goalFolder, foldersToCreate.subFolders);
              if (scheduledTasks.length > 0) {
                onScheduleTasks?.(scheduledTasks);
              }
              setShowNew(false);
              setSelectedId(goal.id);
              onToast?.(
                `Created “${goal.title}” · ${foldersToCreate.subFolders.length} subfolders · ${scheduledTasks.length} calendar blocks.`,
              );
            }}
          />
        ) : null}

        {goals.length === 0 ? (
          <div className="ln-empty" style={{ padding: 48, gap: 10 }}>
            <Target size={26} />
            <div style={{ fontSize: 15, fontWeight: 500 }}>No goals yet</div>
            <div className="ln-stat-label">
              Click <strong>New Goal Wizard</strong> to set up your syllabus, vault folders, and calendar schedule automatically.
            </div>
          </div>
        ) : (
          <>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 14 }}>
              <div className="ln-card" style={{ padding: "16px 20px", display: "flex", flexDirection: "column", gap: 4 }}>
                <span className="ln-stat-label" style={{ textTransform: "uppercase", letterSpacing: "0.04em", fontSize: 11 }}>Active Goals</span>
                <span style={{ fontSize: 22, fontWeight: 600 }}>{goals.length}</span>
              </div>
              <div className="ln-card" style={{ padding: "16px 20px", display: "flex", flexDirection: "column", gap: 4 }}>
                <span className="ln-stat-label" style={{ textTransform: "uppercase", letterSpacing: "0.04em", fontSize: 11 }}>Avg Roadmap Progress</span>
                <span style={{ fontSize: 22, fontWeight: 600 }}>
                  {Math.round(goals.reduce((s, g) => s + goalStats(g).completionPct, 0) / goals.length)}%
                </span>
              </div>
              <div className="ln-card" style={{ padding: "16px 20px", display: "flex", flexDirection: "column", gap: 4 }}>
                <span className="ln-stat-label" style={{ textTransform: "uppercase", letterSpacing: "0.04em", fontSize: 11 }}>Total Hours Logged</span>
                <span style={{ fontSize: 22, fontWeight: 600 }}>
                  {goals.reduce((s, g) => s + goalStats(g).hoursLogged, 0).toFixed(1)}h
                </span>
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))", gap: 16 }}>
              {goals.map((g) => {
                const st = goalStats(g);
                return (
                  <button
                    key={g.id}
                    type="button"
                    className="ln-card"
                    style={{ textAlign: "left", display: "flex", flexDirection: "column", gap: 14, padding: 20, cursor: "pointer" }}
                    onClick={() => setSelectedId(g.id)}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                      <strong style={{ fontSize: 14 }}>{g.title}</strong>
                      <span className="ln-badge">{g.category}</span>
                    </div>
                    <div className="ln-progress">
                      <div className="ln-progress-bar" style={{ width: `${st.completionPct}%` }} />
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11.5, fontFamily: "var(--ln-font-mono)" }}>
                      <span>{st.completionPct}% ({st.completedItems}/{st.totalItems})</span>
                      <span style={{ color: st.below ? "var(--ln-color-danger-text)" : "var(--ln-color-accent)", display: "inline-flex", alignItems: "center", gap: 4 }}>
                        {st.below ? <AlertTriangle size={11} /> : <CheckCircle2 size={11} />}
                        {st.consistencyPct}%
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
