import { useMemo, useRef, useState } from "react";
import { CalendarClock, CheckCircle2, FolderPlus, Plus, Sparkles, Trash2, Upload, X, Zap } from "lucide-react";
import type { GoalCategory, GoalItem, GoalRecord } from "./GoalsScreen";
import type { TaskItem } from "../../types/screens";
import { detectActiveLocalProvider } from "../../lib/aiProvider";

export interface FixedBlock {
  id: string;
  label: string;
  start: string;
  end: string;
}

interface GoalWizardModalProps {
  selectedModelId?: string | null;
  onClose: () => void;
  onComplete: (payload: {
    goal: GoalRecord;
    foldersToCreate: { goalFolder: string; subFolders: string[] };
    scheduledTasks: Omit<TaskItem, "id">[];
  }) => void;
  onToast?: (msg: string) => void;
}

const TEMPLATES: {
  id: string;
  label: string;
  category: GoalCategory;
  weeks: number;
  dailyHours: number;
  cart: boolean;
  sample: string;
}[] = [
  {
    id: "exam",
    label: "Semester Exam",
    category: "academic",
    weeks: 3,
    dailyHours: 2.5,
    cart: true,
    sample: "Unit 1: Core Fundamentals\nUnit 1: Key Definitions\nUnit 2: Architecture & Models\nUnit 2: Case Studies\nUnit 3: Numericals & Practice\nUnit 3: Past Year Questions",
  },
  {
    id: "course",
    label: "Online Course",
    category: "course",
    weeks: 4,
    dailyHours: 1.5,
    cart: true,
    sample: "Module 1: Setup & Basics\nModule 2: Core Patterns\nModule 3: Guided Project\nModule 4: Testing & Deployment",
  },
  {
    id: "cert",
    label: "Certification",
    category: "roadmap",
    weeks: 6,
    dailyHours: 2,
    cart: true,
    sample: "Domain 1: Core Concepts\nDomain 2: Security & Best Practices\nDomain 3: Architecture Design\nDomain 4: Practice Exams",
  },
  {
    id: "project",
    label: "Coding Project",
    category: "project",
    weeks: 2,
    dailyHours: 2,
    cart: false,
    sample: "Phase 1: Requirements & Design\nPhase 2: Core Implementation\nPhase 3: Integration & Polish\nPhase 4: Testing & Launch",
  },
  {
    id: "habit",
    label: "30-Day Habit",
    category: "habit",
    weeks: 4,
    dailyHours: 1,
    cart: false,
    sample: "Week 1: Build the Baseline\nWeek 2: Increase Consistency\nWeek 3: Push Comfort Zone\nWeek 4: Review & Lock In",
  },
];

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function toLocalIso(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

function fmtMinutes(total: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, total));
  return `${String(Math.floor(clamped / 60)).padStart(2, "0")}:${String(clamped % 60).padStart(2, "0")}`;
}

function parseSyllabusText(raw: string): GoalItem[] {
  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  let currentGroup = "Module 1";
  const items: GoalItem[] = [];
  lines.forEach((line, idx) => {
    const clean = line.replace(/^[-*•\d.)]+\s*/, "").trim();
    if (!clean) return;
    if (clean.includes(":")) {
      const [grp, rest] = clean.split(":", 2);
      if (grp.trim() && rest.trim()) {
        currentGroup = grp.trim();
        items.push({
          id: `gi-${Date.now()}-${idx}`,
          groupName: currentGroup,
          title: rest.trim(),
          estimatedMins: 60,
          status: "not_started",
          cartConcept: false,
          cartAnswer: false,
          cartRevision: false,
          cartTest: false,
        });
        return;
      }
    }
    if (/^(unit|module|chapter|phase|week|domain)\s+\d+/i.test(clean) && clean.length < 40) {
      currentGroup = clean;
      return;
    }
    items.push({
      id: `gi-${Date.now()}-${idx}`,
      groupName: currentGroup,
      title: clean,
      estimatedMins: 60,
      status: "not_started",
      cartConcept: false,
      cartAnswer: false,
      cartRevision: false,
      cartTest: false,
    });
  });
  return items;
}

function computeFreeSlots(
  windowStart: string,
  windowEnd: string,
  fixed: FixedBlock[],
  peak: "balanced" | "morning" | "afternoon" | "evening",
): { start: number; end: number }[] {
  const ws = parseMinutes(windowStart);
  const we = parseMinutes(windowEnd);
  if (we <= ws) return [];
  const busy = fixed
    .map((b) => ({ s: parseMinutes(b.start), e: parseMinutes(b.end) }))
    .filter((b) => b.e > b.s)
    .sort((a, b) => a.s - b.s);
  const slots: { start: number; end: number }[] = [];
  let cursor = ws;
  for (const b of busy) {
    if (b.e <= cursor) continue;
    if (b.s >= we) break;
    if (b.s > cursor) slots.push({ start: cursor, end: Math.min(b.s, we) });
    cursor = Math.max(cursor, b.e);
  }
  if (cursor < we) slots.push({ start: cursor, end: we });
  if (peak === "morning") return [...slots].sort((a, b) => a.start - b.start);
  if (peak === "evening") return [...slots].sort((a, b) => b.start - a.start);
  if (peak === "afternoon") return [...slots].sort((a, b) => Math.abs(a.start - 14 * 60) - Math.abs(b.start - 14 * 60));
  return slots;
}

function buildSchedule(
  goalTitle: string,
  items: GoalItem[],
  windowStart: string,
  windowEnd: string,
  fixed: FixedBlock[],
  dailyTargetHours: number,
  sessionMins: number,
  horizonDays: number,
  restDays: number[],
  peak: "balanced" | "morning" | "afternoon" | "evening",
  addRevisionBuffer: boolean,
): Omit<TaskItem, "id">[] {
  const slots = computeFreeSlots(windowStart, windowEnd, fixed, peak);
  if (slots.length === 0 || items.length === 0) return [];
  const queue = addRevisionBuffer
    ? [
        ...items,
        { ...items[0], id: "rev-1", groupName: "Revision", title: "Final Revision & Summary" },
        { ...items[0], id: "rev-2", groupName: "Mock Test", title: "Practice Test & Error Review" },
      ]
    : items;
  const maxDailyMins = Math.max(sessionMins, Math.round(dailyTargetHours * 60));
  const tasks: Omit<TaskItem, "id">[] = [];
  const startDay = new Date();
  let itemIdx = 0;

  for (let dayOffset = 0; dayOffset < Math.max(1, horizonDays) && itemIdx < queue.length; dayOffset++) {
    const d = new Date(startDay);
    d.setDate(startDay.getDate() + dayOffset);
    if (restDays.includes(d.getDay())) continue;
    const dueDate = toLocalIso(d);
    let usedToday = 0;

    for (const slot of slots) {
      let cursor = slot.start;
      while (cursor + sessionMins <= slot.end && usedToday + sessionMins <= maxDailyMins && itemIdx < queue.length) {
        const it = queue[itemIdx++];
        tasks.push({
          title: `${goalTitle}: ${it.title}`,
          description: `Section: ${it.groupName}`,
          group: dayOffset === 0 ? "today" : "upcoming",
          priority: "high",
          dueLabel: dueDate,
          dueDate,
          startTime: fmtMinutes(cursor),
          endTime: fmtMinutes(cursor + sessionMins),
          allDay: false,
          category: "research",
          status: "todo",
          done: false,
          attachments: [
            `goal-item:${it.id}`,
            `goal:${goalTitle}`,
            `group:${it.groupName}`,
          ],
        });
        cursor += sessionMins + 10;
        usedToday += sessionMins;
      }
    }
  }
  return tasks;
}

export function GoalWizardModal({
  selectedModelId,
  onClose,
  onComplete,
  onToast,
}: GoalWizardModalProps) {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<GoalCategory>("academic");
  const [durationWeeks, setDurationWeeks] = useState(2);
  const [dailyHours, setDailyHours] = useState(2);
  const [enableCart, setEnableCart] = useState(true);

  const [syllabusText, setSyllabusText] = useState("");
  const [generating, setGenerating] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [windowStart, setWindowStart] = useState("07:00");
  const [windowEnd, setWindowEnd] = useState("22:00");
  const [sessionMins, setSessionMins] = useState(60);
  const [peakFocus, setPeakFocus] = useState<"balanced" | "morning" | "afternoon" | "evening">("morning");
  const [revisionBuffer, setRevisionBuffer] = useState(true);
  const [restDays, setRestDays] = useState<number[]>([0]); // Sunday rest by default
  const [fixedBlocks, setFixedBlocks] = useState<FixedBlock[]>([
    { id: "fb-1", label: "College / Work", start: "09:00", end: "15:00" },
    { id: "fb-2", label: "Gym / Break", start: "18:00", end: "19:00" },
  ]);
  const [newFixedLabel, setNewFixedLabel] = useState("");
  const [newFixedStart, setNewFixedStart] = useState("13:00");
  const [newFixedEnd, setNewFixedEnd] = useState("14:00");

  const parsedItems = useMemo(() => parseSyllabusText(syllabusText), [syllabusText]);
  const subFolders = useMemo(() => Array.from(new Set(parsedItems.map((i) => i.groupName))), [parsedItems]);
  const targetDate = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + durationWeeks * 7);
    return toLocalIso(d);
  }, [durationWeeks]);

  const activeDaysCount = useMemo(() => {
    const start = new Date();
    let count = 0;
    for (let i = 0; i < durationWeeks * 7; i++) {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      if (!restDays.includes(d.getDay())) count++;
    }
    return count;
  }, [durationWeeks, restDays]);

  const neededHours = useMemo(
    () => ((parsedItems.length + (revisionBuffer && parsedItems.length > 0 ? 2 : 0)) * sessionMins) / 60,
    [parsedItems.length, sessionMins, revisionBuffer],
  );
  const capacityHours = useMemo(() => activeDaysCount * dailyHours, [activeDaysCount, dailyHours]);
  const paceRatio = capacityHours > 0 ? neededHours / capacityHours : 0;

  const previewTasks = useMemo(
    () =>
      buildSchedule(
        title.trim() || "Goal",
        parsedItems,
        windowStart,
        windowEnd,
        fixedBlocks,
        dailyHours,
        sessionMins,
        durationWeeks * 7,
        restDays,
        peakFocus,
        revisionBuffer,
      ),
    [title, parsedItems, windowStart, windowEnd, fixedBlocks, dailyHours, sessionMins, durationWeeks, restDays, peakFocus, revisionBuffer],
  );

  function loadFile(file: File) {
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result ?? "");
      const formatted = file.name.toLowerCase().endsWith(".csv")
        ? text
            .split(/\r?\n/)
            .map((line) => line.split(",").map((c) => c.trim().replace(/^"|"$/g, "")).filter(Boolean).join(": "))
            .filter(Boolean)
            .join("\n")
        : text;
      setSyllabusText(formatted.trim());
      onToast?.(`Imported syllabus from ${file.name}.`);
    };
    reader.readAsText(file);
  }

  async function handleAiSyllabus() {
    if (!title.trim()) {
      onToast?.("Enter a goal name first.");
      return;
    }
    setGenerating(true);
    try {
      const detected = await detectActiveLocalProvider(selectedModelId ?? undefined);
      if (detected && detected.model) {
        const res = await detected.provider.chat({
          model: detected.model,
          messages: [
            {
              role: "user",
              content: `Create a concise study syllabus for "${title.trim()}". Output ONLY 8 to 12 lines in this exact format: "Unit 1: Topic Name". No intro, no markdown, no bullets.`,
            },
          ],
          temperature: 0.3,
        });
        if (res.trim()) {
          setSyllabusText(res.trim());
          onToast?.("Syllabus generated with Local AI.");
          setGenerating(false);
          return;
        }
      }
    } catch {
      // Fallback below
    }
    setSyllabusText(
      [
        `Unit 1: ${title.trim()} Fundamentals & Overview`,
        `Unit 1: Core Concepts & Key Terminology`,
        `Unit 2: Architecture & Working Principles`,
        `Unit 2: Practical Examples & Walkthrough`,
        `Unit 3: Problem Solving & Past Questions`,
        `Unit 3: Revision & Mock Test`,
      ].join("\n"),
    );
    onToast?.("Local AI offline — loaded starter syllabus you can edit.");
    setGenerating(false);
  }

  function handleFinish() {
    const cleanTitle = title.trim();
    if (!cleanTitle) return;
    const goal: GoalRecord = {
      id: `goal-${Date.now()}`,
      title: cleanTitle,
      category,
      targetDate,
      dailyTargetHours: dailyHours,
      minConsistencyPct: 75,
      enableCart,
      enableAttendance: true,
      enableTimeLog: true,
      items: parsedItems,
      logs: [],
      reflections: [],
    };
    onComplete({
      goal,
      foldersToCreate: { goalFolder: cleanTitle, subFolders },
      scheduledTasks: previewTasks,
    });
  }

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 80,
        background: "rgba(15, 23, 42, 0.45)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 20,
      }}
      onClick={onClose}
    >
      <div
        className="ln-card"
        style={{
          width: "100%",
          maxWidth: 720,
          maxHeight: "90vh",
          overflowY: "auto",
          padding: 24,
          display: "flex",
          flexDirection: "column",
          gap: 16,
          background: "var(--ln-color-surface)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>New Goal Setup Wizard</h2>
            <div className="ln-stat-label">
              Step {step} of 4 · Goal → Syllabus → Smart Schedule → Folders &amp; Calendar
            </div>
          </div>
          <button type="button" className="ln-btn ln-btn--ghost ln-btn--icon ln-btn--sm" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        {/* Live feasibility bar */}
        {parsedItems.length > 0 ? (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
              padding: "8px 12px",
              borderRadius: "var(--ln-radius-md)",
              border: `1px solid ${paceRatio > 1 ? "var(--ln-color-danger-text)" : paceRatio > 0.75 ? "var(--ln-color-warning-text)" : "var(--ln-color-accent)"}`,
              background: "var(--ln-color-surface-sunken)",
              fontSize: 12,
              fontFamily: "var(--ln-font-mono)",
            }}
          >
            <span>
              <Zap size={12} style={{ verticalAlign: "-2px", marginRight: 5 }} />
              {neededHours.toFixed(1)}h needed · {capacityHours.toFixed(1)}h available ({activeDaysCount} study days)
            </span>
            <strong style={{ color: paceRatio > 1 ? "var(--ln-color-danger-text)" : paceRatio > 0.75 ? "var(--ln-color-warning-text)" : "var(--ln-color-accent)" }}>
              {paceRatio > 1 ? "Overloaded" : paceRatio > 0.75 ? "Tight pace" : "Feasible"}
            </strong>
          </div>
        ) : null}

        {/* Step pills */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 6 }}>
          {["1. Goal", "2. Syllabus", "3. Free Time", "4. Build"].map((label, idx) => (
            <button
              key={label}
              type="button"
              onClick={() => setStep((idx + 1) as 1 | 2 | 3 | 4)}
              style={{
                padding: "8px 10px",
                borderRadius: "var(--ln-radius-sm)",
                border: "1px solid var(--ln-color-border)",
                background: step === idx + 1 ? "var(--ln-color-accent-subtle, var(--ln-color-surface-sunken))" : "transparent",
                color: step === idx + 1 ? "var(--ln-color-accent)" : "var(--ln-color-text-secondary)",
                fontSize: 12.5,
                fontWeight: step === idx + 1 ? 600 : 400,
                cursor: "pointer",
              }}
            >
              {label}
            </button>
          ))}
        </div>

        {step === 1 ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div>
              <div className="ln-stat-label" style={{ marginBottom: 6 }}>Quick-start templates</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    className="ln-btn ln-btn--secondary ln-btn--sm"
                    style={{ height: 30, fontSize: 12 }}
                    onClick={() => {
                      setCategory(tpl.category);
                      setDurationWeeks(tpl.weeks);
                      setDailyHours(tpl.dailyHours);
                      setEnableCart(tpl.cart);
                      if (!syllabusText.trim()) setSyllabusText(tpl.sample);
                      onToast?.(`Loaded ${tpl.label} template.`);
                    }}
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>
            </div>
            <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12.5 }}>
              Goal Name
              <input
                className="ln-input"
                placeholder="e.g. Blockchain Exam, AWS SAA, Diploma Sem 4"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                autoFocus
              />
            </label>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10 }}>
              <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12.5 }}>
                Category
                <select className="ln-input" value={category} onChange={(e) => setCategory(e.target.value as GoalCategory)}>
                  <option value="academic">Academic</option>
                  <option value="course">Course</option>
                  <option value="roadmap">Roadmap</option>
                  <option value="project">Project</option>
                  <option value="habit">Habit</option>
                </select>
              </label>
              <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12.5 }}>
                Duration (weeks)
                <input
                  type="number"
                  min={1}
                  max={52}
                  className="ln-input"
                  value={durationWeeks}
                  onChange={(e) => setDurationWeeks(Math.max(1, Number(e.target.value) || 2))}
                />
              </label>
              <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12.5 }}>
                Daily target (hrs)
                <input
                  type="number"
                  min={0.5}
                  max={10}
                  step={0.5}
                  className="ln-input"
                  value={dailyHours}
                  onChange={(e) => setDailyHours(Math.max(0.5, Number(e.target.value) || 2))}
                />
              </label>
            </div>
            <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 12.5 }}>
              <input type="checkbox" checked={enableCart} onChange={(e) => setEnableCart(e.target.checked)} />
              Enable C · A · R · T mastery pills (Concept, Answer, Revision, Test)
            </label>
            <div className="ln-stat-label">Target completion date: <strong>{targetDate}</strong></div>
          </div>
        ) : null}

        {step === 2 ? (
          <div
            style={{ display: "flex", flexDirection: "column", gap: 10 }}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              const f = e.dataTransfer.files?.[0];
              if (f) loadFile(f);
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
              <span style={{ fontSize: 12.5, color: "var(--ln-color-text-secondary)" }}>
                Paste or drop a <code>.csv/.txt/.md</code> syllabus (<code>Unit 1: Topic</code>)
              </span>
              <div style={{ display: "flex", gap: 6, flex: "none" }}>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,.txt,.md"
                  style={{ display: "none" }}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) loadFile(f);
                    e.target.value = "";
                  }}
                />
                <button type="button" className="ln-btn ln-btn--secondary ln-btn--sm" onClick={() => fileInputRef.current?.click()}>
                  <Upload size={13} /> Import file
                </button>
                <button type="button" className="ln-btn ln-btn--secondary ln-btn--sm" onClick={handleAiSyllabus} disabled={generating}>
                  <Sparkles size={13} /> {generating ? "Generating…" : "Auto-generate"}
                </button>
              </div>
            </div>
            <textarea
              className="ln-input"
              rows={8}
              placeholder={"Unit 1: Intro to Blockchain\nUnit 1: Cryptographic Hashing\nUnit 2: Consensus Algorithms\nUnit 2: Smart Contracts"}
              value={syllabusText}
              onChange={(e) => setSyllabusText(e.target.value)}
              style={{
                height: "auto",
                minHeight: 190,
                lineHeight: 1.5,
                fontFamily: "var(--ln-font-mono)",
                fontSize: 12.5,
                padding: 12,
                resize: "vertical",
                borderColor: dragOver ? "var(--ln-color-accent)" : undefined,
              }}
            />
            <div className="ln-stat-label">
              Detected <strong>{parsedItems.length}</strong> topics across <strong>{subFolders.length}</strong> subfolders:
            </div>
            {subFolders.length > 0 ? (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, maxHeight: 84, overflowY: "auto" }}>
                {subFolders.map((grp) => {
                  const count = parsedItems.filter((i) => i.groupName === grp).length;
                  return (
                    <span key={grp} className="ln-badge" style={{ fontSize: 11.5, padding: "4px 8px" }}>
                      {grp} · {count}
                    </span>
                  );
                })}
              </div>
            ) : null}
          </div>
        ) : null}

        {step === 3 ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: 8 }}>
              <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12 }}>
                Awake from
                <input type="time" className="ln-input" value={windowStart} onChange={(e) => setWindowStart(e.target.value)} />
              </label>
              <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12 }}>
                Awake until
                <input type="time" className="ln-input" value={windowEnd} onChange={(e) => setWindowEnd(e.target.value)} />
              </label>
              <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12 }}>
                Block length
                <select className="ln-input" value={sessionMins} onChange={(e) => setSessionMins(Number(e.target.value))}>
                  <option value={30}>30 min</option>
                  <option value={45}>45 min</option>
                  <option value={60}>60 min</option>
                  <option value={90}>90 min</option>
                </select>
              </label>
              <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12 }}>
                Peak focus
                <select className="ln-input" value={peakFocus} onChange={(e) => setPeakFocus(e.target.value as typeof peakFocus)}>
                  <option value="morning">Morning</option>
                  <option value="afternoon">Afternoon</option>
                  <option value="evening">Evening</option>
                  <option value="balanced">Balanced</option>
                </select>
              </label>
            </div>

            <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 12.5 }}>
              <input type="checkbox" checked={revisionBuffer} onChange={(e) => setRevisionBuffer(e.target.checked)} />
              Auto-add Final Revision &amp; Mock Test buffer blocks at the end
            </label>

            <div>
              <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Rest Days (click to toggle off)</div>
              <div style={{ display: "flex", gap: 6 }}>
                {WEEKDAYS.map((day, i) => {
                  const isRest = restDays.includes(i);
                  return (
                    <button
                      key={day}
                      type="button"
                      className={`ln-btn ln-btn--sm ${isRest ? "ln-btn--ghost" : "ln-btn--secondary"}`}
                      style={{
                        height: 30,
                        flex: 1,
                        fontSize: 11.5,
                        textDecoration: isRest ? "line-through" : "none",
                        opacity: isRest ? 0.55 : 1,
                      }}
                      onClick={() => setRestDays(isRest ? restDays.filter((x) => x !== i) : [...restDays, i])}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>
            </div>

            <div style={{ fontSize: 12, fontWeight: 600 }}>Fixed Blocks (never scheduled over)</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {fixedBlocks.map((fb) => (
                <div
                  key={fb.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "6px 10px",
                    border: "1px solid var(--ln-color-border-subtle)",
                    borderRadius: "var(--ln-radius-sm)",
                    fontSize: 12.5,
                  }}
                >
                  <span>{fb.label}</span>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span style={{ fontFamily: "var(--ln-font-mono)", fontSize: 11.5 }}>{fb.start}–{fb.end}</span>
                    <button
                      type="button"
                      className="ln-btn ln-btn--ghost ln-btn--icon ln-btn--sm"
                      style={{ width: 22, height: 22 }}
                      onClick={() => setFixedBlocks(fixedBlocks.filter((x) => x.id !== fb.id))}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <input className="ln-input" placeholder="e.g. Commute / Dinner" value={newFixedLabel} onChange={(e) => setNewFixedLabel(e.target.value)} style={{ flex: 1, minWidth: 140 }} />
              <input type="time" className="ln-input" value={newFixedStart} onChange={(e) => setNewFixedStart(e.target.value)} style={{ width: 105 }} />
              <input type="time" className="ln-input" value={newFixedEnd} onChange={(e) => setNewFixedEnd(e.target.value)} style={{ width: 105 }} />
              <button
                type="button"
                className="ln-btn ln-btn--secondary ln-btn--sm"
                onClick={() => {
                  if (!newFixedLabel.trim()) return;
                  setFixedBlocks([...fixedBlocks, { id: `fb-${Date.now()}`, label: newFixedLabel.trim(), start: newFixedStart, end: newFixedEnd }]);
                  setNewFixedLabel("");
                }}
              >
                <Plus size={13} /> Add
              </button>
            </div>
          </div>
        ) : null}

        {step === 4 ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div className="ln-card" style={{ padding: 14, background: "var(--ln-color-surface-sunken)", fontSize: 12.5 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 600, marginBottom: 4 }}>
                <FolderPlus size={14} /> Vault Folders to Create
              </div>
              <div style={{ fontFamily: "var(--ln-font-mono)", fontSize: 11.5 }}>
                {title.trim() || "Goal"} / {subFolders.length > 0 ? subFolders.join(", ") : "(root only)"}
              </div>
            </div>
            <div className="ln-card" style={{ padding: 14, background: "var(--ln-color-surface-sunken)", fontSize: 12.5 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 600, marginBottom: 8 }}>
                <CalendarClock size={14} /> Visual Schedule Preview ({previewTasks.length} blocks)
              </div>
              {previewTasks.length === 0 ? (
                <div className="ln-stat-label">No topics parsed — add syllabus lines in Step 2 to auto-schedule.</div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 5, maxHeight: 190, overflowY: "auto" }}>
                  {previewTasks.slice(0, 14).map((t, i) => (
                    <div
                      key={i}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        padding: "6px 10px",
                        borderRadius: 6,
                        background: "var(--ln-color-surface)",
                        border: "1px solid var(--ln-color-border-subtle)",
                        fontSize: 11.5,
                        fontFamily: "var(--ln-font-mono)",
                      }}
                    >
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", paddingRight: 8 }}>{t.title}</span>
                      <span style={{ flex: "none", color: "var(--ln-color-text-secondary)" }}>{t.dueDate} · {t.startTime}–{t.endTime}</span>
                    </div>
                  ))}
                  {previewTasks.length > 14 ? (
                    <div className="ln-stat-label">+ {previewTasks.length - 14} more scheduled blocks…</div>
                  ) : null}
                </div>
              )}
            </div>
          </div>
        ) : null}

        <div style={{ display: "flex", justifyContent: "space-between", paddingTop: 4 }}>
          <button
            type="button"
            className="ln-btn ln-btn--ghost ln-btn--sm"
            onClick={() => (step > 1 ? setStep((step - 1) as 1 | 2 | 3 | 4) : onClose())}
          >
            {step > 1 ? "Back" : "Cancel"}
          </button>
          {step < 4 ? (
            <button
              type="button"
              className="ln-btn ln-btn--primary ln-btn--sm"
              disabled={step === 1 && !title.trim()}
              onClick={() => setStep((step + 1) as 1 | 2 | 3 | 4)}
            >
              Next
            </button>
          ) : (
            <button type="button" className="ln-btn ln-btn--primary ln-btn--sm" disabled={!title.trim()} onClick={handleFinish}>
              <CheckCircle2 size={14} /> Create Goal &amp; Build Schedule
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
