// TEMPORARY FRONTEND SAMPLE DATA — Phase 2 main workspace screen.
// Nothing here talks to a backend, a file system, SQLite or an AI runtime.

export type DocKind = "document" | "note";

export interface Doc {
  id: string;
  title: string;
  kind: DocKind;
  folderId: string;
  content: string;
  updatedLabel: string;
  starred?: boolean;
  isPrivate?: boolean;
}

export interface Folder {
  id: string;
  name: string;
  parentId: string | null;
}

export interface SampleWorkspace {
  id: string;
  name: string;
  detail: string;
}

export interface SourceRef {
  id: string;
  title: string;
  kind: "note" | "task";
  docId?: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: SourceRef[];
  isPreview?: boolean;
}

export interface Conversation {
  id: string;
  title: string;
  updatedLabel: string;
  messages: ChatMessage[];
}

export interface SuggestedAction {
  id: string;
  label: string;
  prompt: string;
}

export interface ModelOption {
  id: string;
  label: string;
  meta: string;
}

export const SAMPLE_WORKSPACES: SampleWorkspace[] = [
  { id: "studio", name: "LocalNote Studio", detail: "Local folder · 9 files" },
  { id: "thesis", name: "Thesis research", detail: "Local folder · 18 files" },
  { id: "personal", name: "Personal", detail: "Local folder · 4 files" },
];

export const SAMPLE_FOLDERS: Folder[] = [
  { id: "inbox", name: "Inbox", parentId: null },
  { id: "projects", name: "Projects", parentId: null },
  { id: "thesis", name: "Thesis", parentId: "projects" },
  { id: "website", name: "Website redesign", parentId: "projects" },
  { id: "daily", name: "Daily notes", parentId: null },
  { id: "archive", name: "Archive", parentId: null },
];

const CHAPTER_3 = `# Chapter 3 — Data collection

This chapter explains how the interview data was gathered and how the notes connect to the wider thesis project. See [[Data collection plan]] for the schedule.

## Method

- Semi-structured interviews with 12 participants
- Each session lasts 45 minutes and is recorded
- Transcripts are coded in two passes
- Quotes are checked against the literature notes

> Keep the questions open. Let the participant set the pace.

## Interview schedule

| Participant | Date | Format | Status |
| --- | --- | --- | --- |
| P01 | 3 Dec | In person | Coded |
| P02 | 5 Dec | Video call | Coded |
| P03 | 9 Dec | Video call | Transcript |
| P04 | 12 Dec | In person | Scheduled |

## Codebook helper

The small helper below groups codes by theme. It is a note for later, not part of the method.

\`\`\`ts
type Code = { label: string; theme: string };
const codes: Code[] = [
  { label: "trust", theme: "motivation" },
  { label: "time", theme: "barriers" },
];
\`\`\`

## Open questions

1. Do we need two more interviews for saturation?
2. Should the pilot interview be included in the count?
3. Which quotes belong in the findings chapter?

Next steps: finish the method section, then send the draft to the advisor (see [[Data collection plan]]).`;

const DATA_PLAN = `# Data collection plan

A working plan for interviews, consent and storage.

## Steps

- [ ] Confirm the final interview list
- [ ] Book two remaining slots
- [ ] Share consent form with P03
- [ ] Move recordings to the vault

## Storage

Recordings stay in the local vault. Transcripts are linked to this note.`;

const LITERATURE_NOTES = `# Literature notes

Private reading notes. Not shared with the AI context.

## Themes

- Barriers to participation
- Trust and motivation
- Feedback loops in long studies

## Open threads

Link each theme to a section in [[Chapter 3 outline]].`;

const READING_LIST = `# Reading list

Notes on papers and books to revisit.

## Queue

- Long-form interviews in small studies
- Coding reliability in qualitative work
- Note-taking tools as thinking spaces

**Next:** revisit the coding reliability paper before the second pass.`;

const QUICK_CAPTURE = `# Quick capture — Dec 22

- Ask advisor about the draft deadline
- Add two interview slots to the calendar
- Clean up the open questions in Chapter 3`;

const SITEMAP = `# Sitemap draft

## Pages

- Home
- Workspace
- Projects
- Pricing

## Open questions

- Where should the newsletter link go?
- Do we keep the old case study pages?`;

const COPY_REVIEW = `# Copy review

Short notes from the homepage review.

- The first heading is too long
- Replace "platform" with "workspace"
- Add one customer quote`;

const DAILY_22 = `# 2026-12-22

## Today

- Finish the method section
- Send the draft to the advisor
- Plan the week

## Notes

Context sync is the main thing to test in the workspace preview.`;

const DAILY_21 = `# 2026-12-21

## Done

- Merged the codebook notes
- Scheduled P04`;

export const SAMPLE_DOCS: Doc[] = [
  {
    id: "ch3",
    title: "Chapter 3 outline",
    kind: "document",
    folderId: "thesis",
    content: CHAPTER_3,
    updatedLabel: "2 min ago",
    starred: true,
  },
  {
    id: "data-plan",
    title: "Data collection plan",
    kind: "document",
    folderId: "thesis",
    content: DATA_PLAN,
    updatedLabel: "1 hour ago",
    starred: true,
  },
  {
    id: "lit-notes",
    title: "Literature notes",
    kind: "note",
    folderId: "thesis",
    content: LITERATURE_NOTES,
    updatedLabel: "Yesterday",
    isPrivate: true,
  },
  {
    id: "reading-list",
    title: "Reading list",
    kind: "note",
    folderId: "inbox",
    content: READING_LIST,
    updatedLabel: "3 hours ago",
    starred: true,
  },
  {
    id: "quick-capture",
    title: "Quick capture — Dec 22",
    kind: "note",
    folderId: "inbox",
    content: QUICK_CAPTURE,
    updatedLabel: "10 min ago",
  },
  {
    id: "sitemap",
    title: "Sitemap draft",
    kind: "document",
    folderId: "website",
    content: SITEMAP,
    updatedLabel: "Yesterday",
  },
  {
    id: "copy-review",
    title: "Copy review",
    kind: "note",
    folderId: "website",
    content: COPY_REVIEW,
    updatedLabel: "Dec 20",
  },
  {
    id: "daily-22",
    title: "2026-12-22",
    kind: "note",
    folderId: "daily",
    content: DAILY_22,
    updatedLabel: "Today",
  },
  {
    id: "daily-21",
    title: "2026-12-21",
    kind: "note",
    folderId: "daily",
    content: DAILY_21,
    updatedLabel: "Yesterday",
  },
];

export const SAMPLE_RECENTS: string[] = ["ch3", "quick-capture", "reading-list", "sitemap"];

export const SAMPLE_MODELS: ModelOption[] = [
  { id: "llama3.2:3b", label: "llama3.2:3b", meta: "Ollama · Local" },
  { id: "qwen2.5:7b", label: "qwen2.5:7b", meta: "LM Studio · Local" },
  { id: "mistral-nemo", label: "mistral-nemo", meta: "Ollama · Local" },
];

export const SAMPLE_SUGGESTIONS: SuggestedAction[] = [
  {
    id: "summarize",
    label: "Summarize this note",
    prompt: "Summarize the active note and list its key points.",
  },
  {
    id: "due-today",
    label: "Tasks due today",
    prompt: "Which tasks are due today or overdue?",
  },
  {
    id: "related",
    label: "Find related notes",
    prompt: "Find notes that relate to the active document.",
  },
];

export const SAMPLE_CONVERSATIONS: Conversation[] = [
  {
    id: "thesis-planning",
    title: "Thesis planning",
    updatedLabel: "Today",
    messages: [
      {
        id: "m-1",
        role: "user",
        content: "What should I focus on today for the thesis?",
      },
      {
        id: "m-2",
        role: "assistant",
        content:
          "Finish the method section of Chapter 3, then send the draft to your advisor. The data collection plan still needs two interview slots, and two tasks are due today.",
        isPreview: true,
        sources: [
          { id: "s-1", title: "Chapter 3 outline", kind: "note", docId: "ch3" },
          { id: "s-2", title: "Data collection plan", kind: "note", docId: "data-plan" },
          { id: "s-3", title: "Send draft to advisor", kind: "task" },
        ],
      },
    ],
  },
  {
    id: "reading-review",
    title: "Reading list review",
    updatedLabel: "Yesterday",
    messages: [
      {
        id: "m-3",
        role: "user",
        content: "Which reading notes connect to Chapter 3?",
      },
      {
        id: "m-4",
        role: "assistant",
        content:
          "Literature notes connect to the open questions in Chapter 3, but that note is marked private, so it is excluded from the AI context. Reading list is a public note that links to the same topic.",
        isPreview: true,
        sources: [
          { id: "s-4", title: "Reading list", kind: "note", docId: "reading-list" },
          { id: "s-5", title: "Chapter 3 outline", kind: "note", docId: "ch3" },
        ],
      },
    ],
  },
  {
    id: "sprint-notes",
    title: "Sitemap questions",
    updatedLabel: "Dec 20",
    messages: [
      {
        id: "m-5",
        role: "user",
        content: "What is still open in the sitemap draft?",
      },
      {
        id: "m-6",
        role: "assistant",
        content:
          "The draft has two open questions: where the newsletter link goes, and whether the old case study pages stay.",
        isPreview: true,
        sources: [{ id: "s-6", title: "Sitemap draft", kind: "note", docId: "sitemap" }],
      },
    ],
  },
];
