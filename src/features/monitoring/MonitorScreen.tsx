import { useEffect, useState, type FormEvent } from "react";
import { AlertTriangle, CheckCircle2, Plus, Trash2 } from "lucide-react";
import { backend, isDesktopRuntime } from "../../lib/backend";

interface AttendanceSubject {
  id: string;
  code: string;
  semester: string;
  minThreshold: number;
  present: number;
  absent: number;
}

interface TimeLogRow {
  category: string;
  planned: number;
  actual: number;
}

const DEFAULT_TIME_CATEGORIES = [
  "COLLEGE",
  "DIPLOMA",
  "UDEMY",
  "OSCP",
  "SLEEP",
  "PLAY",
  "DINNER",
];

function classesNeeded(present: number, total: number, threshold: number): number {
  if (total <= 0) return 0;
  const ratio = threshold / 100;
  if (ratio >= 1) return 0;
  if ((present / total) * 100 >= threshold) return 0;
  return Math.max(0, Math.ceil((ratio * total - present) / (1 - ratio)));
}

interface MonitorScreenProps {
  workspaceId: string;
  onToast?: (msg: string) => void;
}

export function MonitorScreen({ workspaceId, onToast }: MonitorScreenProps) {
  const [tab, setTab] = useState<"attendance" | "timelog">("attendance");
  const [subjects, setSubjects] = useState<AttendanceSubject[]>([]);
  const [newCode, setNewCode] = useState("");
  const [newSem, setNewSem] = useState("S4");

  const todayIso = new Date().toISOString().slice(0, 10);
  const [logDate, setLogDate] = useState(todayIso);
  const [timeRows, setTimeRows] = useState<TimeLogRow[]>(() =>
    DEFAULT_TIME_CATEGORIES.map((category) => ({ category, planned: 0, actual: 0 })),
  );

  useEffect(() => {
    if (!isDesktopRuntime()) return;
    let cancelled = false;
    backend
      .getSetting(`monitor_attendance:${workspaceId}`)
      .then((raw) => {
        if (!cancelled && raw) setSubjects(JSON.parse(raw) as AttendanceSubject[]);
        else if (!cancelled) setSubjects([]);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [workspaceId]);

  useEffect(() => {
    if (!isDesktopRuntime()) return;
    let cancelled = false;
    backend
      .getSetting(`monitor_timelog:${workspaceId}:${logDate}`)
      .then((raw) => {
        if (cancelled) return;
        if (raw) setTimeRows(JSON.parse(raw) as TimeLogRow[]);
        else setTimeRows(DEFAULT_TIME_CATEGORIES.map((category) => ({ category, planned: 0, actual: 0 })));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [workspaceId, logDate]);

  function saveSubjects(next: AttendanceSubject[]) {
    setSubjects(next);
    if (isDesktopRuntime()) {
      backend.setSetting(`monitor_attendance:${workspaceId}`, JSON.stringify(next)).catch(() => {});
    }
  }

  function saveTimeRows(next: TimeLogRow[]) {
    setTimeRows(next);
    if (isDesktopRuntime()) {
      backend.setSetting(`monitor_timelog:${workspaceId}:${logDate}`, JSON.stringify(next)).catch(() => {});
    }
  }

  function addSubject(e: FormEvent) {
    e.preventDefault();
    const code = newCode.trim();
    if (!code) return;
    saveSubjects([
      ...subjects,
      { id: `att-${Date.now()}`, code, semester: newSem.trim() || "S4", minThreshold: 75, present: 0, absent: 0 },
    ]);
    setNewCode("");
    onToast?.(`Added subject ${code}.`);
  }

  function mark(id: string, kind: "present" | "absent") {
    saveSubjects(
      subjects.map((s) =>
        s.id !== id
          ? s
          : kind === "present"
            ? { ...s, present: s.present + 1 }
            : { ...s, absent: s.absent + 1 },
      ),
    );
  }

  const totalPlanned = timeRows.reduce((sum, r) => sum + (Number(r.planned) || 0), 0);
  const totalActual = timeRows.reduce((sum, r) => sum + (Number(r.actual) || 0), 0);

  return (
    <div className="screen-scroll">
      <div className="screen-inner" style={{ maxWidth: 1040, margin: "0 auto", gap: 18 }}>
        <div className="screen-header">
          <div>
            <h1 className="screen-title">LTM Monitor</h1>
            <p className="screen-subtitle">
              Attendance tracking (75% threshold) and daily 24-hour time block logs.
            </p>
          </div>
          <div className="ln-tabs">
            <button
              type="button"
              className={`ln-tab${tab === "attendance" ? " is-active" : ""}`}
              onClick={() => setTab("attendance")}
            >
              Attendance
            </button>
            <button
              type="button"
              className={`ln-tab${tab === "timelog" ? " is-active" : ""}`}
              onClick={() => setTab("timelog")}
            >
              24h Time Log
            </button>
          </div>
        </div>

        {tab === "attendance" ? (
          <>
            <form onSubmit={addSubject} style={{ display: "flex", gap: 8 }}>
              <input
                className="ln-input"
                placeholder="Subject code (e.g. EIT(CL), ISS(LL))"
                value={newCode}
                onChange={(e) => setNewCode(e.target.value)}
                style={{ maxWidth: 280 }}
              />
              <input
                className="ln-input"
                placeholder="Sem"
                value={newSem}
                onChange={(e) => setNewSem(e.target.value)}
                style={{ width: 80 }}
              />
              <button type="submit" className="ln-btn ln-btn--primary ln-btn--sm">
                <Plus size={14} /> Add subject
              </button>
            </form>

            {subjects.length === 0 ? (
              <div className="ln-empty" style={{ padding: 28 }}>
                No attendance subjects yet. Add one above to start tracking your 75% threshold.
              </div>
            ) : (
              <div className="ln-card" style={{ padding: 0, overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                  <thead>
                    <tr style={{ background: "var(--ln-color-surface-sunken)", textAlign: "left" }}>
                      <th style={{ padding: "12px 16px" }}>Subject</th>
                      <th style={{ padding: "12px 16px" }}>Present</th>
                      <th style={{ padding: "12px 16px" }}>Absent</th>
                      <th style={{ padding: "12px 16px" }}>Total</th>
                      <th style={{ padding: "12px 16px" }}>%</th>
                      <th style={{ padding: "12px 16px" }}>Status</th>
                      <th style={{ padding: "12px 16px", textAlign: "right" }}>Quick Log</th>
                    </tr>
                  </thead>
                  <tbody>
                    {subjects.map((s) => {
                      const total = s.present + s.absent;
                      const pct = total > 0 ? (s.present / total) * 100 : 100;
                      const safe = pct >= s.minThreshold;
                      const need = classesNeeded(s.present, total, s.minThreshold);
                      return (
                        <tr key={s.id} style={{ borderTop: "1px solid var(--ln-color-border-subtle)" }}>
                          <td style={{ padding: "12px 16px", fontWeight: 600 }}>
                            {s.code} <span className="ln-stat-label">{s.semester}</span>
                          </td>
                          <td style={{ padding: "12px 16px" }}>{s.present}</td>
                          <td style={{ padding: "12px 16px" }}>{s.absent}</td>
                          <td style={{ padding: "12px 16px" }}>{total}</td>
                          <td style={{ padding: "12px 16px", fontFamily: "var(--ln-font-mono)" }}>
                            {pct.toFixed(1)}%
                          </td>
                          <td style={{ padding: "12px 16px" }}>
                            {safe ? (
                              <span className="ln-badge ln-badge--accent" style={{ gap: 4 }}>
                                <CheckCircle2 size={11} /> Safe
                              </span>
                            ) : (
                              <span className="ln-badge ln-badge--warning" style={{ gap: 4 }}>
                                <AlertTriangle size={11} /> Attend next {need}
                              </span>
                            )}
                          </td>
                          <td style={{ padding: "8px 12px", textAlign: "right" }}>
                            <div style={{ display: "inline-flex", gap: 4 }}>
                              <button type="button" className="ln-btn ln-btn--secondary ln-btn--sm" style={{ height: 24, fontSize: 11 }} onClick={() => mark(s.id, "present")}>
                                + Present
                              </button>
                              <button type="button" className="ln-btn ln-btn--ghost ln-btn--sm" style={{ height: 24, fontSize: 11 }} onClick={() => mark(s.id, "absent")}>
                                + Absent
                              </button>
                              <button
                                type="button"
                                className="ln-btn ln-btn--ghost ln-btn--icon ln-btn--sm"
                                style={{ height: 24, width: 24 }}
                                onClick={() => saveSubjects(subjects.filter((x) => x.id !== s.id))}
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
              <input
                type="date"
                className="ln-input"
                style={{ width: 170 }}
                value={logDate}
                onChange={(e) => setLogDate(e.target.value)}
              />
              <span className="ln-badge" style={{ fontFamily: "var(--ln-font-mono)" }}>
                Planned: {totalPlanned.toFixed(1)}h / 24h · Actual: {totalActual.toFixed(1)}h / 24h
              </span>
            </div>
            <div className="ln-card" style={{ padding: 0, overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                <thead>
                  <tr style={{ background: "var(--ln-color-surface-sunken)", textAlign: "left" }}>
                    <th style={{ padding: "8px 12px" }}>Category</th>
                    <th style={{ padding: "8px 12px" }}>Planned (hrs)</th>
                    <th style={{ padding: "8px 12px" }}>Actual (hrs)</th>
                  </tr>
                </thead>
                <tbody>
                  {timeRows.map((row, idx) => (
                    <tr key={row.category} style={{ borderTop: "1px solid var(--ln-color-border-subtle)" }}>
                      <td style={{ padding: "6px 12px", fontWeight: 600 }}>{row.category}</td>
                      <td style={{ padding: "6px 12px" }}>
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          max="24"
                          className="ln-input"
                          style={{ width: 90, height: 28 }}
                          value={row.planned}
                          onChange={(e) => {
                            const next = [...timeRows];
                            next[idx] = { ...row, planned: Number(e.target.value) || 0 };
                            saveTimeRows(next);
                          }}
                        />
                      </td>
                      <td style={{ padding: "6px 12px" }}>
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          max="24"
                          className="ln-input"
                          style={{ width: 90, height: 28 }}
                          value={row.actual}
                          onChange={(e) => {
                            const next = [...timeRows];
                            next[idx] = { ...row, actual: Number(e.target.value) || 0 };
                            saveTimeRows(next);
                          }}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
