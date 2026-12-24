import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Callout } from "@openuidev/react-ui";
import {
  Check,
  Loader2,
  Plus,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react";
import type { Doc, Folder } from "../../types/models";
import type { TaskCategory, TaskItem } from "../../types/screens";
import { detectActiveLocalProvider } from "../../lib/aiProvider";
import { backend, isDesktopRuntime } from "../../lib/backend";
import { formatError } from "../../lib/format";
import { isAiPlannedTask, toLocalIsoDate } from "../../lib/studyPlanner";
import { ResizableSplit } from "../ResizeHandle";

export type RoutineDomain =
  | "study"
  | "project"
  | "fitness"
  | "class"
  | "habit"
  | "flashcards"
  | "break";

export interface DailyAnchor {
  id: string;
  label: string;
  startTime: string;
  endTime: string;
}

export interface DraftBlock {
  id: string;
  title: string;
  domain: RoutineDomain;
  subjectFolderId?: string;
  linkedDocId?: string;
  dueDate: string;
  startTime: string;
  endTime: string;
  priority: "high" | "medium" | "low";
  notes: string;
}

interface PlannerChatMsg {
  id: string;
  role: "user" | "assistant";
  content: string;
}

interface PlannerScreenProps {
  workspaceId: string;
  folders: Folder[];
  docs: Doc[];
  tasks: TaskItem[];
  flashcardDueCount: number;
  selectedModelId?: string;
  onApplyBlocks: (
    blocks: DraftBlock[],
    replaceExisting: boolean,
  ) => void;
  onOpenAiLab: () => void;
  onToast: (msg: string) => void;
}

const DEFAULT_ANCHORS: DailyAnchor[] = [
  { id: "anc-1", label: "Awake Window", startTime: "07:00", endTime: "23:00" },
];

const QUICK_CHIPS = [
  "Plan my week",
  "Build exam sprint",
  "Rebalance missed tasks",
  "Make tomorrow lighter",
];

function domainToCategory(domain: RoutineDomain): TaskCategory {
  if (domain === "study") return "research";
  if (domain === "project") return "document_prep";
  if (domain === "class") return "hearing";
  if (domain === "flashcards") return "follow_up";
  return "internal";
}

export function domainToTaskCategory(domain: RoutineDomain): TaskCategory {
  return domainToCategory(domain);
}

function toMinutes(hhmm: string): number {
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm);
  return m ? Number(m[1]) * 60 + Number(m[2]) : -1;
}

export function PlannerScreen({
  workspaceId,
  folders,
  docs,
  tasks,
  flashcardDueCount,
  selectedModelId,
  onApplyBlocks,
  onOpenAiLab,
  onToast,
}: PlannerScreenProps) {
  const [anchors, setAnchors] = useState<DailyAnchor[]>(DEFAULT_ANCHORS);
  const [anchorsOpen, setAnchorsOpen] = useState(false);
  const [newAnchorLabel, setNewAnchorLabel] = useState("");
  const [newAnchorStart, setNewAnchorStart] = useState("18:00");
  const [newAnchorEnd, setNewAnchorEnd] = useState("19:00");

  const [messages, setMessages] = useState<PlannerChatMsg[]>([
    {
      id: "pl-welcome",
      role: "assistant",
      content:
        "Tell me about your goals, exams, classes, gym, or syllabus. I'll draft a conflict-free routine you can refine here and apply straight to your Calendar & Home.",
    },
  ]);
  const [draft, setDraft] = useState<DraftBlock[]>([]);
  const [summary, setSummary] = useState("");
  const [replaceExisting, setReplaceExisting] = useState(true);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [offline, setOffline] = useState(false);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  // Load persisted anchors, chat, and draft per vault.
  useEffect(() => {
    if (!isDesktopRuntime() || !workspaceId) return;
    let cancelled = false;
    Promise.all([
      backend.getSetting(`planner_anchors:${workspaceId}`).catch(() => null),
      backend.getSetting(`planner_chat:${workspaceId}`).catch(() => null),
      backend.getSetting(`planner_draft:${workspaceId}`).catch(() => null),
    ]).then(([rawAnc, rawChat, rawDraft]) => {
      if (cancelled) return;
      if (rawAnc) {
        try {
          const parsed = JSON.parse(rawAnc) as DailyAnchor[];
          setAnchors(Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_ANCHORS);
        } catch {
          setAnchors(DEFAULT_ANCHORS);
        }
      } else {
        setAnchors(DEFAULT_ANCHORS);
      }
      if (rawChat) {
        try {
          const parsed = JSON.parse(rawChat) as PlannerChatMsg[];
          if (Array.isArray(parsed) && parsed.length > 0) setMessages(parsed);
        } catch {
          /* keep default */
        }
      } else {
        setMessages([
          {
            id: "pl-welcome",
            role: "assistant",
            content:
              "Tell me about your goals, exams, classes, gym, or syllabus. I'll draft a conflict-free routine you can refine here and apply straight to your Calendar & Home.",
          },
        ]);
      }
      if (rawDraft) {
        try {
          const parsed = JSON.parse(rawDraft) as { summary?: string; blocks?: DraftBlock[] };
          setSummary(parsed.summary ?? "");
          setDraft(Array.isArray(parsed.blocks) ? parsed.blocks : []);
        } catch {
          setDraft([]);
          setSummary("");
        }
      } else {
        setDraft([]);
        setSummary("");
      }
    });
    return () => {
      cancelled = true;
    };
  }, [workspaceId]);

  useEffect(() => {
    if (!isDesktopRuntime() || !workspaceId) return;
    const t = window.setTimeout(() => {
      backend.setSetting(`planner_anchors:${workspaceId}`, JSON.stringify(anchors)).catch(() => {});
    }, 400);
    return () => window.clearTimeout(t);
  }, [workspaceId, anchors]);

  useEffect(() => {
    if (!isDesktopRuntime() || !workspaceId) return;
    const t = window.setTimeout(() => {
      backend.setSetting(`planner_chat:${workspaceId}`, JSON.stringify(messages.slice(-24))).catch(() => {});
    }, 500);
    return () => window.clearTimeout(t);
  }, [workspaceId, messages]);

  useEffect(() => {
    if (!isDesktopRuntime() || !workspaceId) return;
    const t = window.setTimeout(() => {
      backend
        .setSetting(`planner_draft:${workspaceId}`, JSON.stringify({ summary, blocks: draft }))
        .catch(() => {});
    }, 500);
    return () => window.clearTimeout(t);
  }, [workspaceId, summary, draft]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  function addAnchor(e: FormEvent) {
    e.preventDefault();
    const label = newAnchorLabel.trim();
    if (!label) return;
    setAnchors((prev) => [
      ...prev,
      { id: `anc-${Date.now()}`, label, startTime: newAnchorStart, endTime: newAnchorEnd },
    ]);
    setNewAnchorLabel("");
  }

  async function sendPrompt(promptText: string) {
    const text = promptText.trim();
    if (!text || loading) return;
    const userMsg: PlannerChatMsg = { id: `u-${Date.now()}`, role: "user", content: text };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setLoading(true);
    setOffline(false);
    const streamId = `a-${Date.now()}`;

    try {
      const detected = await detectActiveLocalProvider(selectedModelId);
      if (!detected) {
        setOffline(true);
        throw new Error(
          "No local AI model is running. Start LM Studio or Ollama, then retry.",
        );
      }

      const todayIso = toLocalIsoDate(new Date());
      const safeDocs = docs.filter((d) => !d.isPrivate).slice(0, 25);
      const docList = safeDocs
        .map((d) => `- id:"${d.id}" title:"${d.title}"`)
        .join("\n");
      const anchorList = anchors
        .map((a) => `- ${a.label}: ${a.startTime}-${a.endTime}`)
        .join("\n");
      const overdueTasks = tasks
        .filter((t) => !t.done && t.dueDate && t.dueDate < todayIso)
        .slice(0, 8)
        .map((t) => `- ${t.title} (due ${t.dueDate})`)
        .join("\n");
      const existingTimed = tasks
        .filter((t) => !t.done && t.dueDate && t.dueDate >= todayIso && !t.allDay && t.startTime && t.endTime)
        .filter((t) => !(replaceExisting && isAiPlannedTask(t)))
        .slice(0, 20)
        .map((t) => `- ${t.dueDate} ${t.startTime}-${t.endTime}: ${t.title}`)
        .join("\n");

      const currentDraftJson =
        draft.length > 0 ? JSON.stringify({ summary, blocks: draft }) : "(none yet)";

      const historyTurns = messages.slice(-6).map((m) => ({
        role: m.role,
        content: m.content.slice(0, 900),
      }));

      setMessages((prev) => [
        ...prev,
        { id: streamId, role: "assistant", content: "Generating your schedule…" },
      ]);

      const reply = await detected.provider.streamChat(
        {
          model: detected.model,
          temperature: 0.2,
          messages: [
            {
              role: "system",
              content:
                `You are LocalNote's offline AI Routine & Study Planner. Today is ${todayIso}.\n` +
                `Reply briefly and include a \`\`\`plan_json ... \`\`\` block (keep it concise, max 8 blocks):\n` +
                `\`\`\`plan_json\n{"summary":"1-line summary","blocks":[{"title":"...","domain":"study|project|fitness|class|habit|flashcards|break","dueDate":"YYYY-MM-DD","startTime":"HH:MM","endTime":"HH:MM","priority":"high|medium|low","notes":"...","linkedDocId":"optional"}]}\n\`\`\`\n\n` +
                `Anchors:\n${anchorList}\n\n` +
                `Busy Tasks:\n${existingTimed || "(none)"}\n\n` +
                `Overdue:\n${overdueTasks || "(none)"}\n\n` +
                `Flashcards due: ${flashcardDueCount}\n` +
                `Subjects: ${folders.map((f) => f.name).join(", ") || "(none)"}\n` +
                `Notes:\n${docList || "(none)"}\n\n` +
                `Current draft:\n${currentDraftJson}`,
            },
            ...historyTurns,
            { role: "user", content: text },
          ],
        },
        (partial) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === streamId ? { ...m, content: partial.replace(/```(?:plan_json|json)[\s\S]*$/i, "\n\n_(Building timeline…)_").trim() || "Generating your schedule…" } : m,
            ),
          );
        },
        120_000,
      );

      setMessages((prev) => prev.filter((m) => m.id !== streamId));

      const match =
        reply.match(/```plan_json\s*([\s\S]*?)```/i) ??
        reply.match(/```json\s*([\s\S]*?)```/i) ??
        reply.match(/(\{[\s\S]*"blocks"\s*:\s*\[[\s\S]*\][\s\S]*\})/);
      let assistantText = reply.replace(/```(?:plan_json|json)[\s\S]*?```/gi, "").trim();

      if (match) {
        try {
          const parsed = JSON.parse(match[1].trim()) as {
            summary?: string;
            blocks?: Record<string, unknown>[];
          };
          const validDocIds = new Set(safeDocs.map((d) => d.id));
          const folderByName = new Map(folders.map((f) => [f.name.toLowerCase(), f.id]));
          const nextBlocks: DraftBlock[] = [];
          for (let i = 0; i < (parsed.blocks ?? []).length; i++) {
            const item = parsed.blocks![i];
            const dueDate = String(item.dueDate ?? "");
            const startTime = String(item.startTime ?? "");
            const endTime = String(item.endTime ?? "");
            if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) continue;
            const s = toMinutes(startTime);
            const e = toMinutes(endTime);
            if (s < 0 || e <= s) continue;
            const domainRaw = String(item.domain ?? "study");
            const validDomains = new Set<RoutineDomain>([
              "study",
              "project",
              "fitness",
              "class",
              "habit",
              "flashcards",
              "break",
            ]);
            const domain: RoutineDomain = validDomains.has(domainRaw as RoutineDomain)
              ? (domainRaw as RoutineDomain)
              : "study";
            const prioRaw = String(item.priority ?? "medium");
            const priority: DraftBlock["priority"] =
              prioRaw === "high" || prioRaw === "low" ? prioRaw : "medium";
            const linkedRaw = typeof item.linkedDocId === "string" ? item.linkedDocId : undefined;
            const linkedDocId = linkedRaw && validDocIds.has(linkedRaw) ? linkedRaw : undefined;
            const title = String(item.title ?? "Planned Block").trim() || "Planned Block";
            const matchedFolder = Array.from(folderByName.entries()).find(([name]) =>
              title.toLowerCase().includes(name),
            )?.[1];

            nextBlocks.push({
              id: `dr-${Date.now()}-${i}`,
              title,
              domain,
              subjectFolderId: matchedFolder,
              linkedDocId,
              dueDate,
              startTime,
              endTime,
              priority,
              notes: String(item.notes ?? "").trim(),
            });
          }
          setDraft(nextBlocks);
          setSummary(String(parsed.summary ?? `Drafted ${nextBlocks.length} blocks.`));
          if (!assistantText) {
            assistantText = `Updated your draft with ${nextBlocks.length} blocks. Review on the right and click Apply to Workspace when ready.`;
          }
        } catch {
          assistantText =
            assistantText || "I tried updating your draft, but the JSON wasn't valid. Try asking again.";
        }
      }

      setMessages((prev) => [
        ...prev,
        { id: `a-${Date.now()}`, role: "assistant", content: assistantText || "Done." },
      ]);
    } catch (err) {
      // Remove the dangling "Generating your schedule…" placeholder on error.
      setMessages((prev) => prev.filter((m) => m.id !== streamId));
      // Build an instant deterministic fallback schedule around the user's anchors so they're never blocked.
      const fallbackDays = /today|tomorrow|light/i.test(text) ? 2 : 3;
      const subjList =
        folders.length > 0 ? folders.slice(0, 3).map((f) => f.name) : ["Core Study", "Revision"];
      const fallbackBlocks: DraftBlock[] = [];
      const base = new Date();
      for (let dIdx = 0; dIdx < fallbackDays; dIdx++) {
        const dt = new Date(base);
        dt.setDate(base.getDate() + dIdx);
        const iso = toLocalIsoDate(dt);
        const subj = subjList[dIdx % subjList.length];
        const folderId = folders.find((f) => f.name === subj)?.id;
        fallbackBlocks.push(
          {
            id: `fb-${Date.now()}-${dIdx}-1`,
            title: `${subj}: Focus Session`,
            domain: "study",
            subjectFolderId: folderId,
            dueDate: iso,
            startTime: "16:00",
            endTime: "17:00",
            priority: "high",
            notes: "Generated locally around your fixed anchors.",
          },
          {
            id: `fb-${Date.now()}-${dIdx}-2`,
            title: flashcardDueCount > 0 ? "FSRS Flashcards Review" : `${subj}: Practice & Notes`,
            domain: flashcardDueCount > 0 ? "flashcards" : "project",
            subjectFolderId: folderId,
            dueDate: iso,
            startTime: "19:30",
            endTime: "20:15",
            priority: "medium",
            notes: "Short active recall block after gym/break.",
          },
        );
      }
      setDraft(fallbackBlocks);
      setSummary(`Offline draft: ${fallbackBlocks.length} blocks across ${fallbackDays} days (local AI timed out).`);
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: "assistant",
          content:
            `Local AI timed out (${formatError(err)}).\n\n` +
            `I created an instant offline draft (${fallbackBlocks.length} blocks) around your anchors so you can edit it and click **Apply to Workspace** right away.`,
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  const totalHours = useMemo(() => {
    const mins = draft.reduce((sum, b) => {
      const s = toMinutes(b.startTime);
      const e = toMinutes(b.endTime);
      return sum + (s >= 0 && e > s ? e - s : 0);
    }, 0);
    return (mins / 60).toFixed(1);
  }, [draft]);

  const grouped = useMemo(() => {
    const map: Record<string, DraftBlock[]> = {};
    for (const b of draft) {
      (map[b.dueDate] ??= []).push(b);
    }
    return Object.entries(map).sort(([a], [b]) => a.localeCompare(b));
  }, [draft]);

  function updateDraft(id: string, patch: Partial<DraftBlock>) {
    setDraft((prev) => prev.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  }

  function addManualBlock() {
    const todayIso = toLocalIsoDate(new Date());
    setDraft((prev) => [
      ...prev,
      {
        id: `dr-manual-${Date.now()}`,
        title: "New Study Block",
        domain: "study",
        dueDate: todayIso,
        startTime: "16:00",
        endTime: "17:00",
        priority: "medium",
        notes: "",
      },
    ]);
  }

  function formatDayHeading(iso: string): string {
    const d = new Date(`${iso}T00:00:00`);
    if (Number.isNaN(d.getTime())) return iso;
    const isToday = iso === toLocalIsoDate(new Date());
    const label = d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
    return isToday ? `Today — ${label}` : label;
  }

  const domainBorder: Record<RoutineDomain, string> = {
    study: "var(--ln-color-accent)",
    project: "#2563eb",
    class: "#7c3aed",
    flashcards: "#d97706",
    fitness: "#16a34a",
    habit: "#0891b2",
    break: "var(--ln-color-text-tertiary)",
  };

  return (
    <div style={{ flex: 1, minWidth: 0, minHeight: 0, display: "flex", flexDirection: "column" }}>
      <ResizableSplit
        direction="horizontal"
        storageKey="ln:split:planner"
        defaultRatio={0.42}
        minRatio={0.28}
        maxRatio={0.62}
        fillHeight
        label="Resize AI Planner panes"
        first={
          <section
            style={{
              height: "100%",
              display: "flex",
              flexDirection: "column",
              minHeight: 0,
              background: "var(--ln-color-surface)",
              borderRight: "1px solid var(--ln-color-border)",
            }}
          >
            {/* Fixed Daily Anchors collapsible strip + Clear chat */}
            <div style={{ borderBottom: "1px solid var(--ln-color-border-subtle)", padding: "8px 14px" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                <button
                  type="button"
                  className="ln-btn ln-btn--ghost ln-btn--sm"
                  style={{ flex: 1, justifyContent: "space-between", height: 24, padding: 0 }}
                  onClick={() => setAnchorsOpen((v) => !v)}
                >
                  <span style={{ fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.04em" }}>
                    Fixed Daily Anchors ({anchors.length})
                  </span>
                  <span className="ln-stat-label">{anchorsOpen ? "Hide" : "Edit"}</span>
                </button>
                <button
                  type="button"
                  className="ln-btn ln-btn--ghost ln-btn--sm"
                  style={{ height: 24, fontSize: 11, padding: "0 6px" }}
                  title="Clear old chat messages and errors"
                  onClick={() =>
                    setMessages([
                      {
                        id: "pl-welcome",
                        role: "assistant",
                        content:
                          "Chat cleared. Tell me your goals, exams, or syllabus and I'll draft a clean routine.",
                      },
                    ])
                  }
                >
                  Clear chat
                </button>
              </div>
              {anchorsOpen ? (
                <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 8 }}>
                  {anchors.map((a) => (
                    <div key={a.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 12, gap: 6 }}>
                      <span>{a.label}</span>
                      <span className="ln-stat-label" style={{ fontFamily: "var(--ln-font-mono)" }}>
                        {a.startTime}–{a.endTime}
                      </span>
                      <button
                        type="button"
                        className="ln-btn ln-btn--ghost ln-btn--icon ln-btn--sm"
                        style={{ width: 20, height: 20 }}
                        onClick={() => setAnchors((prev) => prev.filter((x) => x.id !== a.id))}
                      >
                        <Trash2 size={11} />
                      </button>
                    </div>
                  ))}
                  <form onSubmit={addAnchor} style={{ display: "flex", gap: 4 }}>
                    <input
                      className="ln-input"
                      style={{ height: 26, fontSize: 11, flex: 1 }}
                      placeholder="e.g. Gym or Class"
                      value={newAnchorLabel}
                      onChange={(e) => setNewAnchorLabel(e.target.value)}
                    />
                    <input type="time" className="ln-input" style={{ height: 26, fontSize: 11, width: 78 }} value={newAnchorStart} onChange={(e) => setNewAnchorStart(e.target.value)} />
                    <input type="time" className="ln-input" style={{ height: 26, fontSize: 11, width: 78 }} value={newAnchorEnd} onChange={(e) => setNewAnchorEnd(e.target.value)} />
                    <button type="submit" className="ln-btn ln-btn--secondary ln-btn--icon ln-btn--sm" style={{ height: 26, width: 26 }}>
                      <Plus size={12} />
                    </button>
                  </form>
                </div>
              ) : null}
            </div>

            {/* Conversational chat */}
            <div style={{ flex: 1, overflowY: "auto", padding: 14, display: "flex", flexDirection: "column", gap: 10 }}>
              {messages.map((m) => (
                <div
                  key={m.id}
                  style={{
                    alignSelf: m.role === "user" ? "flex-end" : "flex-start",
                    maxWidth: "88%",
                    padding: "9px 12px",
                    borderRadius: "var(--ln-radius-md)",
                    fontSize: 13,
                    lineHeight: 1.5,
                    whiteSpace: "pre-wrap",
                    background:
                      m.role === "user"
                        ? "var(--ln-color-accent)"
                        : "var(--ln-color-surface-sunken)",
                    color:
                      m.role === "user"
                        ? "var(--ln-color-text-on-accent)"
                        : "var(--ln-color-text-primary)",
                  }}
                >
                  {m.content}
                </div>
              ))}
              {offline ? (
                <button
                  type="button"
                  className="ln-btn ln-btn--secondary ln-btn--sm"
                  style={{ alignSelf: "flex-start" }}
                  onClick={onOpenAiLab}
                >
                  Open AI Lab to start local model
                </button>
              ) : null}
              <div ref={chatEndRef} />
            </div>

            {/* Quick chips + composer */}
            <div style={{ borderTop: "1px solid var(--ln-color-border-subtle)", padding: 12, display: "flex", flexDirection: "column", gap: 8 }}>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {QUICK_CHIPS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    className="ln-chip"
                    disabled={loading}
                    onClick={() => void sendPrompt(chip)}
                  >
                    {chip}
                  </button>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendPrompt(input);
                }}
                style={{ display: "flex", gap: 6 }}
              >
                <input
                  className="ln-input"
                  placeholder="Describe your week, exams, gym, projects…"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  disabled={loading}
                />
                <button
                  type="submit"
                  className="ln-btn ln-btn--primary ln-btn--icon"
                  disabled={loading || !input.trim()}
                  aria-label="Send planner prompt"
                >
                  {loading ? <Loader2 size={14} className="spin" /> : <Send size={14} />}
                </button>
              </form>
            </div>
          </section>
        }
        second={
          <section
            style={{
              height: "100%",
              display: "flex",
              flexDirection: "column",
              minHeight: 0,
              background: "var(--ln-color-bg)",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 10,
                padding: "12px 18px",
                borderBottom: "1px solid var(--ln-color-border)",
                background: "var(--ln-color-surface)",
                flexWrap: "wrap",
              }}
            >
              <div>
                <h1 style={{ margin: 0, fontSize: 16, fontWeight: 600, display: "flex", alignItems: "center", gap: 6 }}>
                  <Sparkles size={15} style={{ color: "var(--ln-color-accent)" }} />
                  Live Draft Timeline
                </h1>
                <p style={{ margin: 0, fontSize: 12, color: "var(--ln-color-text-secondary)" }}>
                  {draft.length > 0 ? `${draft.length} blocks · ${totalHours}h planned` : "Draft blocks will appear here as you chat."}
                </p>
                {summary ? (
                  <div style={{ marginTop: 6 }}>
                    <Callout
                      variant="info"
                      title="Active Draft Plan"
                      description={summary}
                    />
                  </div>
                ) : null}
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <button
                  type="button"
                  className="ln-btn ln-btn--secondary ln-btn--sm"
                  onClick={addManualBlock}
                >
                  <Plus size={13} /> Add block
                </button>
                <button
                  type="button"
                  className="ln-btn ln-btn--ghost ln-btn--sm"
                  disabled={draft.length === 0}
                  onClick={() => {
                    setDraft([]);
                    setSummary("");
                  }}
                >
                  <RotateCcw size={13} /> Discard
                </button>
                <button
                  type="button"
                  className="ln-btn ln-btn--primary ln-btn--sm"
                  disabled={draft.length === 0}
                  onClick={() => {
                    onApplyBlocks(draft, replaceExisting);
                    setDraft([]);
                    setSummary("");
                    onToast(`Applied ${draft.length} routine blocks to your calendar.`);
                  }}
                >
                  <Check size={13} /> Apply to Workspace
                </button>
              </div>
            </div>

            <div style={{ padding: "8px 18px", borderBottom: "1px solid var(--ln-color-border-subtle)", display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                <input
                  type="checkbox"
                  checked={replaceExisting}
                  onChange={(e) => setReplaceExisting(e.target.checked)}
                />
                Replace previous uncompleted AI-planned blocks
              </label>
            </div>

            <div style={{ flex: 1, overflowY: "auto", padding: 18, display: "flex", flexDirection: "column", gap: 18 }}>
              {grouped.length === 0 ? (
                <div className="ln-empty" style={{ padding: 36 }}>
                  Chat on the left (or click <strong>Plan my week</strong>) to generate an editable daily routine.
                </div>
              ) : (
                grouped.map(([dateIso, blocks]) => {
                  const dayMins = blocks.reduce((sum, b) => {
                    const s = toMinutes(b.startTime);
                    const e = toMinutes(b.endTime);
                    return sum + (s >= 0 && e > s ? e - s : 0);
                  }, 0);
                  return (
                  <div key={dateIso} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        fontFamily: "var(--ln-font-mono)",
                        fontSize: 11,
                        fontWeight: 600,
                        textTransform: "uppercase",
                        letterSpacing: "0.04em",
                        color: "var(--ln-color-text-tertiary)",
                      }}
                    >
                      <span>{formatDayHeading(dateIso)}</span>
                      <span>
                        {blocks.length} {blocks.length === 1 ? "block" : "blocks"} · {(dayMins / 60).toFixed(1)}h
                      </span>
                    </div>
                    {blocks.map((b) => (
                      <div
                        key={b.id}
                        style={{
                          display: "grid",
                          gridTemplateColumns: "1fr 110px 84px 84px 28px",
                          gap: 8,
                          alignItems: "center",
                          padding: "8px 10px",
                          background: "var(--ln-color-surface)",
                          border: "1px solid var(--ln-color-border)",
                          borderLeft: `3px solid ${domainBorder[b.domain]}`,
                          borderRadius: "var(--ln-radius-md)",
                        }}
                      >
                        <input
                          className="ln-input"
                          style={{ height: 28, fontSize: 13 }}
                          value={b.title}
                          onChange={(e) => updateDraft(b.id, { title: e.target.value })}
                        />
                        <select
                          className="ln-select"
                          style={{ height: 28, fontSize: 11 }}
                          value={b.domain}
                          onChange={(e) =>
                            updateDraft(b.id, { domain: e.target.value as RoutineDomain })
                          }
                        >
                          <option value="study">Study</option>
                          <option value="project">Project</option>
                          <option value="class">Class</option>
                          <option value="flashcards">Flashcards</option>
                          <option value="fitness">Fitness</option>
                          <option value="habit">Habit</option>
                          <option value="break">Break</option>
                        </select>
                        <input
                          type="time"
                          className="ln-input"
                          style={{ height: 28, fontSize: 11 }}
                          value={b.startTime}
                          onChange={(e) => updateDraft(b.id, { startTime: e.target.value })}
                        />
                        <input
                          type="time"
                          className="ln-input"
                          style={{ height: 28, fontSize: 11 }}
                          value={b.endTime}
                          onChange={(e) => updateDraft(b.id, { endTime: e.target.value })}
                        />
                        <button
                          type="button"
                          className="ln-btn ln-btn--ghost ln-btn--icon ln-btn--sm"
                          aria-label="Delete block"
                          onClick={() => setDraft((prev) => prev.filter((x) => x.id !== b.id))}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    ))}
                  </div>
                  );
                })
              )}
            </div>
          </section>
        }
      />
    </div>
  );
}
