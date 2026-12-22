// TEMPORARY FRONTEND SAMPLE DATA for LocalNote screens 01, 03–14.
// Nothing here talks to a backend, file system, SQLite database, or AI runtime.

export interface ProjectItem {
  id: string;
  name: string;
  description: string;
  status: "active" | "paused" | "archived";
  progress: number;
  updatedLabel: string;
  docIds: string[];
  milestones: number;
  milestonesDone: number;
  color: "accent" | "secondary" | "warning";
}

export interface TaskItem {
  id: string;
  title: string;
  group: "today" | "upcoming" | "backlog";
  priority: "high" | "medium" | "low";
  dueLabel: string;
  done: boolean;
  projectId?: string;
  docId?: string;
}

export interface CalendarEvent {
  id: string;
  day: number; // day of Dec 2026
  time: string;
  title: string;
  kind: "meeting" | "focus" | "deadline";
}

export interface WhiteboardCard {
  id: string;
  x: number;
  y: number;
  title: string;
  body: string;
  tone: "surface" | "accent" | "warning";
  docId?: string;
}

export interface AudioRecording {
  id: string;
  title: string;
  duration: string;
  durationSec: number;
  dateLabel: string;
  linkedDocId?: string;
  transcript: { time: string; sec: number; speaker: string; text: string }[];
}

export interface FlashcardItem {
  id: string;
  deck: string;
  front: string;
  back: string;
  interval: string;
  ease: number;
  sourceDocId?: string;
}

export interface VersionSnapshot {
  id: string;
  version: string;
  label: string;
  timestamp: string;
  author: string;
  added: number;
  removed: number;
  summary: string;
  content: string;
}

export interface ContextSourceItem {
  id: string;
  title: string;
  kind: "note" | "task" | "project";
  tokens: number;
  included: boolean;
  reason?: string;
  docId?: string;
}

export interface StudyHighlight {
  id: string;
  docId: string;
  quote: string;
  note: string;
  tag: "concept" | "question" | "evidence";
}

export const SAMPLE_PROJECTS: ProjectItem[] = [
  {
    id: "proj-thesis",
    name: "Thesis — Qualitative Study",
    description: "Semi-structured interviews, coding reliability, and Chapter 3 methodology draft.",
    status: "active",
    progress: 68,
    updatedLabel: "2 min ago",
    docIds: ["ch3", "data-plan", "lit-notes"],
    milestones: 6,
    milestonesDone: 4,
    color: "accent",
  },
  {
    id: "proj-website",
    name: "Website Redesign",
    description: "Information architecture, sitemap draft, and homepage copy review.",
    status: "active",
    progress: 42,
    updatedLabel: "Yesterday",
    docIds: ["sitemap", "copy-review"],
    milestones: 5,
    milestonesDone: 2,
    color: "secondary",
  },
  {
    id: "proj-reading",
    name: "Literature Archive",
    description: "Long-term synthesis of spaced repetition and qualitative research papers.",
    status: "paused",
    progress: 30,
    updatedLabel: "3 days ago",
    docIds: ["reading-list"],
    milestones: 4,
    milestonesDone: 1,
    color: "warning",
  },
];

export const SAMPLE_TASKS: TaskItem[] = [
  {
    id: "t-1",
    title: "Finish method section in Chapter 3",
    group: "today",
    priority: "high",
    dueLabel: "Today, 5:00 PM",
    done: false,
    projectId: "proj-thesis",
    docId: "ch3",
  },
  {
    id: "t-2",
    title: "Send draft to advisor",
    group: "today",
    priority: "high",
    dueLabel: "Today, 6:30 PM",
    done: false,
    projectId: "proj-thesis",
    docId: "ch3",
  },
  {
    id: "t-3",
    title: "Share consent form with P03",
    group: "upcoming",
    priority: "medium",
    dueLabel: "Tomorrow",
    done: false,
    projectId: "proj-thesis",
    docId: "data-plan",
  },
  {
    id: "t-4",
    title: "Book two remaining interview slots",
    group: "upcoming",
    priority: "medium",
    dueLabel: "Dec 24",
    done: false,
    projectId: "proj-thesis",
    docId: "data-plan",
  },
  {
    id: "t-5",
    title: "Decide newsletter link placement in sitemap",
    group: "backlog",
    priority: "low",
    dueLabel: "Dec 28",
    done: false,
    projectId: "proj-website",
    docId: "sitemap",
  },
  {
    id: "t-6",
    title: "Merge codebook notes into vault",
    group: "today",
    priority: "low",
    dueLabel: "Done yesterday",
    done: true,
    projectId: "proj-thesis",
    docId: "daily-21",
  },
];

export const SAMPLE_EVENTS: CalendarEvent[] = [
  { id: "ev-1", day: 22, time: "10:00", title: "Advisor check-in prep", kind: "focus" },
  { id: "ev-2", day: 22, time: "15:00", title: "Chapter 3 draft deadline", kind: "deadline" },
  { id: "ev-3", day: 23, time: "11:30", title: "Interview P05 (Video)", kind: "meeting" },
  { id: "ev-4", day: 24, time: "09:30", title: "Coding reliability pass", kind: "focus" },
  { id: "ev-5", day: 26, time: "14:00", title: "Website sitemap review", kind: "meeting" },
];

export const SAMPLE_WHITEBOARD_CARDS: WhiteboardCard[] = [
  {
    id: "wb-1",
    x: 60,
    y: 60,
    title: "Chapter 3 Method",
    body: "12 semi-structured interviews · 45 min each · two-pass coding.",
    tone: "accent",
    docId: "ch3",
  },
  {
    id: "wb-2",
    x: 340,
    y: 70,
    title: "Data Collection Plan",
    body: "Consent forms, recording storage in local vault, P03–P04 slots.",
    tone: "surface",
    docId: "data-plan",
  },
  {
    id: "wb-3",
    x: 190,
    y: 235,
    title: "Open Question",
    body: "Do we need two more interviews for theoretical saturation?",
    tone: "warning",
  },
  {
    id: "wb-4",
    x: 470,
    y: 225,
    title: "Reading List",
    body: "Revisit coding reliability paper before the second pass.",
    tone: "surface",
    docId: "reading-list",
  },
];

export const SAMPLE_RECORDINGS: AudioRecording[] = [
  {
    id: "rec-1",
    title: "Lab Seminar — Sleep Replay",
    duration: "12:40",
    durationSec: 760,
    dateLabel: "Dec 22, 10:15 AM",
    linkedDocId: "ch3",
    transcript: [
      { time: "00:12", sec: 12, speaker: "Host", text: "Today we are looking at hippocampal sharp-wave ripples during consolidation." },
      { time: "01:45", sec: 105, speaker: "Aryan", text: "The key question for Chapter 3 is how reliably we code participant reflections on recall." },
      { time: "03:20", sec: 200, speaker: "Advisor", text: "Keep the semi-structured prompts open so participants describe their own workflow." },
      { time: "05:08", sec: 308, speaker: "Host", text: "We can link these excerpts directly back to the Data collection plan note." },
    ],
  },
  {
    id: "rec-2",
    title: "Voice Memo — Sitemap Ideas",
    duration: "03:15",
    durationSec: 195,
    dateLabel: "Dec 21, 6:40 PM",
    linkedDocId: "sitemap",
    transcript: [
      { time: "00:05", sec: 5, speaker: "You", text: "Replace the word platform with workspace across the hero section." },
      { time: "01:10", sec: 70, speaker: "You", text: "Keep the navigation tight: Home, Workspace, Projects, Pricing." },
    ],
  },
];

export const SAMPLE_FLASHCARDS: FlashcardItem[] = [
  {
    id: "fc-1",
    deck: "Thesis Methods",
    front: "How many passes are used to code the interview transcripts in Chapter 3?",
    back: "Two passes: an initial open-coding pass followed by theme grouping checked against literature notes.",
    interval: "3 days",
    ease: 2.5,
    sourceDocId: "ch3",
  },
  {
    id: "fc-2",
    deck: "Thesis Methods",
    front: "What is the duration and participant count planned for the semi-structured interviews?",
    back: "12 participants, each session lasting approximately 45 minutes and recorded locally.",
    interval: "5 days",
    ease: 2.6,
    sourceDocId: "ch3",
  },
  {
    id: "fc-3",
    deck: "Knowledge Systems",
    front: "Why are private notes excluded from LocalNote's AI context payload?",
    back: "To preserve strict local-first privacy boundaries so sensitive drafts never enter prompt context.",
    interval: "1 day",
    ease: 2.3,
    sourceDocId: "lit-notes",
  },
];

export const SAMPLE_VERSIONS: VersionSnapshot[] = [
  {
    id: "v14",
    version: "v14",
    label: "Current working draft",
    timestamp: "Today, 2 min ago",
    author: "Local snapshot",
    added: 14,
    removed: 3,
    summary: "Added codebook helper snippet and open questions list.",
    content: "# Chapter 3 — Data collection\n\nSemi-structured interviews with 12 participants.\nEach session lasts 45 minutes and is recorded.\nTranscripts are coded in two passes.\n\n## Open questions\n1. Do we need two more interviews for saturation?\n2. Should the pilot interview be included?",
  },
  {
    id: "v13",
    version: "v13",
    label: "Pre-advisor review",
    timestamp: "Today, 1 hour ago",
    author: "Local snapshot",
    added: 8,
    removed: 2,
    summary: "Expanded interview schedule table with P03 and P04 status.",
    content: "# Chapter 3 — Data collection\n\nSemi-structured interviews with 10 participants.\nEach session lasts 45 minutes and is recorded.\n\n## Notes\nSchedule P03 and P04 before Friday.",
  },
  {
    id: "v12",
    version: "v12",
    label: "Initial outline",
    timestamp: "Yesterday",
    author: "Local snapshot",
    added: 22,
    removed: 0,
    summary: "Created method headings and linked Data collection plan.",
    content: "# Chapter 3 — Data collection\n\nWorking outline for interview method and storage.",
  },
];

export const SAMPLE_CONTEXT_SOURCES: ContextSourceItem[] = [
  { id: "ctx-1", title: "Chapter 3 outline", kind: "note", tokens: 640, included: true, docId: "ch3" },
  { id: "ctx-2", title: "Data collection plan", kind: "note", tokens: 320, included: true, docId: "data-plan" },
  { id: "ctx-3", title: "Reading list", kind: "note", tokens: 210, included: true, docId: "reading-list" },
  { id: "ctx-4", title: "Literature notes", kind: "note", tokens: 480, included: false, reason: "Private note", docId: "lit-notes" },
  { id: "ctx-5", title: "Send draft to advisor", kind: "task", tokens: 85, included: true },
  { id: "ctx-6", title: "Sitemap draft", kind: "note", tokens: 290, included: false, reason: "Different project", docId: "sitemap" },
];

export const SAMPLE_HIGHLIGHTS: StudyHighlight[] = [
  {
    id: "hl-1",
    docId: "ch3",
    quote: "Keep the questions open. Let the participant set the pace.",
    note: "Core interview principle to emphasize in the ethics appendix.",
    tag: "concept",
  },
  {
    id: "hl-2",
    docId: "ch3",
    quote: "Do we need two more interviews for saturation?",
    note: "Confirm with advisor during tomorrow's review.",
    tag: "question",
  },
  {
    id: "hl-3",
    docId: "data-plan",
    quote: "Recordings stay in the local vault. Transcripts are linked to this note.",
    note: "Supports local-first data governance claim.",
    tag: "evidence",
  },
];
