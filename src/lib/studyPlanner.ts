import type { Doc, Folder } from "../types/models";
import type { TaskItem } from "../types/screens";
import { detectActiveLocalProvider } from "./aiProvider";

export interface StudySubjectInput {
  id: string;
  name: string;
  priority: "high" | "medium" | "low";
  examDate?: string;
  focusTopics?: string;
}

export interface StudyPlannerPrefs {
  horizonDays: 1 | 3 | 7;
  dailyHours: number;
  windowStart: string;
  windowEnd: string;
  sessionStyle: "25/5" | "50/10";
  includeFlashcards: boolean;
  replaceExistingAiBlocks: boolean;
}

export interface PlannedBlock {
  id: string;
  title: string;
  subject: string;
  subjectFolderId?: string;
  dueDate: string;
  startTime: string;
  endTime: string;
  category: "research" | "document_prep" | "follow_up" | "limitation";
  priority: "high" | "medium" | "low";
  notes: string;
  linkedDocId?: string;
  blockType: "study" | "revision" | "flashcards";
}

export interface GeneratedStudyPlan {
  planId: string;
  summary: string;
  blocks: PlannedBlock[];
}

export const DEFAULT_PLANNER_PREFS: StudyPlannerPrefs = {
  horizonDays: 3,
  dailyHours: 3,
  windowStart: "08:00",
  windowEnd: "21:00",
  sessionStyle: "50/10",
  includeFlashcards: true,
  replaceExistingAiBlocks: true,
};

function toMinutes(hhmm: string): number {
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm);
  if (!m) return -1;
  return Number(m[1]) * 60 + Number(m[2]);
}

function fromMinutes(min: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(min)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function toLocalIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function isAiPlannedTask(task: TaskItem): boolean {
  return (task.attachments ?? []).some((a) => a.startsWith("ai-plan:"));
}

interface Interval {
  start: number;
  end: number;
}

export function computeFreeWindows(
  tasks: TaskItem[],
  prefs: StudyPlannerPrefs,
  today = new Date(),
): Record<string, Interval[]> {
  const winStart = Math.max(0, toMinutes(prefs.windowStart));
  const winEnd = Math.min(23 * 60 + 59, toMinutes(prefs.windowEnd));
  const result: Record<string, Interval[]> = {};

  for (let i = 0; i < prefs.horizonDays; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    const iso = toLocalIsoDate(d);

    const busy: Interval[] = tasks
      .filter((t) => {
        if (t.done || t.dueDate !== iso || t.allDay) return false;
        if (prefs.replaceExistingAiBlocks && isAiPlannedTask(t)) return false;
        return Boolean(t.startTime && t.endTime);
      })
      .map((t) => ({ start: toMinutes(t.startTime!), end: toMinutes(t.endTime!) }))
      .filter((iv) => iv.start >= 0 && iv.end > iv.start)
      .sort((a, b) => a.start - b.start);

    const free: Interval[] = [];
    let cursor = winStart;
    for (const iv of busy) {
      if (iv.end <= cursor) continue;
      if (iv.start > cursor) {
        const end = Math.min(iv.start, winEnd);
        if (end - cursor >= 25) free.push({ start: cursor, end });
      }
      cursor = Math.max(cursor, iv.end);
      if (cursor >= winEnd) break;
    }
    if (winEnd - cursor >= 25) free.push({ start: cursor, end: winEnd });
    result[iso] = free;
  }

  return result;
}

function overlapsAny(start: number, end: number, busy: Interval[]): boolean {
  return busy.some((b) => start < b.end && end > b.start);
}

export async function generateStudyPlanWithAI(params: {
  subjects: StudySubjectInput[];
  prefs: StudyPlannerPrefs;
  tasks: TaskItem[];
  docs: Doc[];
  folders: Folder[];
  flashcardDueCount: number;
  selectedModelId?: string;
}): Promise<GeneratedStudyPlan> {
  const { subjects, prefs, tasks, docs, folders, flashcardDueCount, selectedModelId } = params;
  const detected = await detectActiveLocalProvider(selectedModelId);
  if (!detected) {
    throw new Error(
      "No local AI model is running. Start LM Studio (127.0.0.1:1234) or Ollama (127.0.0.1:11434) and load a chat model.",
    );
  }

  const today = new Date();
  const freeWindows = computeFreeWindows(tasks, prefs, today);
  const freeText = Object.entries(freeWindows)
    .map(([iso, slots]) =>
      slots.length
        ? `${iso}: ${slots.map((s) => `${fromMinutes(s.start)}-${fromMinutes(s.end)}`).join(", ")}`
        : `${iso}: (no free slots)`,
    )
    .join("\n");

  const safeDocs = docs.filter((d) => !d.isPrivate).slice(0, 20);
  const docIndex = safeDocs
    .map((d) => `- id:"${d.id}" title:"${d.title}"`)
    .join("\n");

  const subjectLines = subjects
    .map(
      (s) =>
        `- ${s.name} (priority: ${s.priority}${s.examDate ? `, exam: ${s.examDate}` : ""}${s.focusTopics ? `, topics: ${s.focusTopics}` : ""})`,
    )
    .join("\n");

  const sessionLen = prefs.sessionStyle === "25/5" ? 25 : 50;
  const prompt = `Create a realistic study schedule as strict JSON only (no markdown explanation outside JSON).

Subjects:
${subjectLines || "- General Study (priority: medium)"}

Preferences:
- Horizon: ${prefs.horizonDays} day(s)
- Target daily study hours: ${prefs.dailyHours}
- Preferred block length: ${sessionLen} minutes
- Include flashcards review: ${prefs.includeFlashcards ? `yes (${flashcardDueCount} cards due)` : "no"}

Exact FREE time windows (ONLY schedule inside these):
${freeText}

Authorized non-private notes you may link via linkedDocId:
${docIndex || "(none)"}

Return ONLY valid JSON in this shape:
{
  "summary": "One sentence summarizing the plan.",
  "blocks": [
    {
      "title": "Study topic",
      "subject": "Subject name",
      "dueDate": "YYYY-MM-DD",
      "startTime": "HH:MM",
      "endTime": "HH:MM",
      "priority": "high" | "medium" | "low",
      "blockType": "study" | "revision" | "flashcards",
      "notes": "Short goal for this session",
      "linkedDocId": "optional-doc-id-from-list"
    }
  ]
}`;

  const raw = await detected.provider.chat({
    model: detected.model,
    temperature: 0.2,
    messages: [
      {
        role: "system",
        content: "You are a precise study planner. Output valid JSON only. Never wrap in prose.",
      },
      { role: "user", content: prompt },
    ],
  });

  const stripped = raw.replace(/```json/gi, "").replace(/```/g, "").trim();
  const startBrace = stripped.indexOf("{");
  const endBrace = stripped.lastIndexOf("}");
  if (startBrace === -1 || endBrace <= startBrace) {
    throw new Error("Local AI did not return valid JSON. Try clicking Regenerate.");
  }

  let parsed: { summary?: string; blocks?: unknown[] };
  try {
    parsed = JSON.parse(stripped.slice(startBrace, endBrace + 1)) as {
      summary?: string;
      blocks?: unknown[];
    };
  } catch {
    throw new Error("Could not parse the AI schedule JSON. Try regenerating with a stronger model.");
  }

  const validDocIds = new Set(safeDocs.map((d) => d.id));
  const folderByName = new Map(folders.map((f) => [f.name.toLowerCase(), f.id]));
  const busyByDate = new Map<string, Interval[]>();

  for (const t of tasks) {
    if (t.done || !t.dueDate || t.allDay || !t.startTime || !t.endTime) continue;
    if (prefs.replaceExistingAiBlocks && isAiPlannedTask(t)) continue;
    const s = toMinutes(t.startTime);
    const e = toMinutes(t.endTime);
    if (s >= 0 && e > s) {
      const list = busyByDate.get(t.dueDate) ?? [];
      list.push({ start: s, end: e });
      busyByDate.set(t.dueDate, list);
    }
  }

  const planId = `plan-${Date.now()}`;
  const blocks: PlannedBlock[] = [];
  for (let i = 0; i < (parsed.blocks ?? []).length; i++) {
    const item = parsed.blocks![i] as Record<string, unknown>;
    const dueDate = String(item.dueDate ?? "");
    const startTime = String(item.startTime ?? "");
    const endTime = String(item.endTime ?? "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) continue;
    const s = toMinutes(startTime);
    const e = toMinutes(endTime);
    if (s < 0 || e <= s || e - s < 20 || e - s > 180) continue;

    const busy = busyByDate.get(dueDate) ?? [];
    if (overlapsAny(s, e, busy)) continue;
    busy.push({ start: s, end: e });
    busyByDate.set(dueDate, busy);

    const subject = String(item.subject ?? "Study").trim() || "Study";
    const blockTypeRaw = String(item.blockType ?? "study");
    const blockType: PlannedBlock["blockType"] =
      blockTypeRaw === "revision" || blockTypeRaw === "flashcards" ? blockTypeRaw : "study";
    const prioRaw = String(item.priority ?? "medium");
    const priority: PlannedBlock["priority"] =
      prioRaw === "high" || prioRaw === "low" ? prioRaw : "medium";
    const linkedRaw = typeof item.linkedDocId === "string" ? item.linkedDocId : undefined;
    const linkedDocId = linkedRaw && validDocIds.has(linkedRaw) ? linkedRaw : undefined;

    blocks.push({
      id: `${planId}-b${i}`,
      title: String(item.title ?? `${subject} Session`).trim() || `${subject} Session`,
      subject,
      subjectFolderId: folderByName.get(subject.toLowerCase()),
      dueDate,
      startTime,
      endTime,
      category:
        blockType === "flashcards"
          ? "follow_up"
          : blockType === "revision"
            ? "document_prep"
            : "research",
      priority,
      notes: String(item.notes ?? "").trim(),
      linkedDocId,
      blockType,
    });
  }

  if (blocks.length === 0) {
    throw new Error("No valid non-overlapping study blocks were generated. Try expanding your study window or regenerating.");
  }

  return {
    planId,
    summary: String(parsed.summary ?? `Generated ${blocks.length} focused study blocks.`),
    blocks,
  };
}
