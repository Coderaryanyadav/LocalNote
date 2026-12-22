// Pure frontend domain types for LocalNote screens. No sample or mock data.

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

export type TaskCategory =
  | "hearing"
  | "filing_deadline"
  | "limitation"
  | "client_meeting"
  | "internal"
  | "research"
  | "document_prep"
  | "follow_up";

export type TaskStatus = "todo" | "in_progress" | "waiting" | "done";

export type TaskRecurrence = "none" | "daily" | "weekly" | "monthly";

export interface TaskItem {
  id: string;
  title: string;
  description?: string;
  group: "today" | "upcoming" | "backlog";
  priority: "high" | "medium" | "low";
  dueLabel: string;
  dueDate?: string; // YYYY-MM-DD (local date)
  startTime?: string; // HH:MM
  endTime?: string; // HH:MM
  allDay?: boolean;
  assignee?: string;
  category?: TaskCategory;
  status?: TaskStatus;
  reminder?: string; // "15m" | "1h" | "1d" | "1w" | ""
  recurrence?: TaskRecurrence;
  attachments?: string[];
  done: boolean;
  projectId?: string;
  docId?: string;
}

export interface CalendarEvent {
  id: string;
  day: number;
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

export interface FlashcardItem {
  id: string;
  deck: string;
  front: string;
  back: string;
  interval: string;
  ease: number;
  intervalDays?: number;
  reps?: number;
  nextDueAt?: string; // ISO timestamp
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
