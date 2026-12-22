# LocalNote — Product Requirements Document (PRD)

Status: Phase 0 draft. Waiting for approval.
Date: 2026-12-22.
Related: `docs/FEATURE_BREAKDOWN.md`, `docs/SITEMAP.md`, `docs/USER_FLOWS.md`, `docs/ARCHITECTURE.md`, `docs/PROJECT_ROADMAP.md`.

## 1. Vision

LocalNote is a local-first desktop workspace for notes, projects, tasks, calendar, whiteboards and audio. It has a local AI assistant that always knows the current work: open documents, recent edits, related notes, active projects, tasks and deadlines, previous conversations and user-approved memories.

Every answer shows its sources. All data stays on the user's machine. The app works without a network connection, and the AI runs on a local runtime (Ollama or LM Studio) with no credits and no metering.

## 2. Problem statement

Knowledge workers use many separate tools:

- A notes app (for example Obsidian) for Markdown notes and links. It has no built-in AI.
- A docs app (for example Notion) for structured pages. It is cloud-first, and its AI is cloud-only and credit-metered.
- Separate tools for tasks, calendar and whiteboards.
- A separate AI chat (cloud or local) that knows nothing about the work.

The result:

1. The user must upload files, paste text or write summaries before the AI can help.
2. Context is lost at the end of each conversation.
3. Cloud AI raises privacy concerns and costs credits.
4. Local-AI tools (AnythingLLM, Open WebUI, Cherry Studio, Jan, Witsy) do not combine a real note editor with automatic context sync. Several are dormant or archived.
5. Tasks, deadlines and whiteboard content are rarely part of AI context.

## 3. Target audience

Primary audience: privacy-conscious individual knowledge workers on macOS who already use Markdown notes and are willing to run a local LLM runtime.

| Persona | Profile | Main needs | Main pain today |
| --- | --- | --- | --- |
| Maya, PhD researcher | 27, many papers and notes, privacy-sensitive unpublished work | Related notes, literature links, ask questions across her notes with sources | Uploads notes to cloud AI; loses context every chat; notes and tasks live apart |
| Arjun, indie developer and PM | 34, runs Ollama, tracks projects, tasks and deadlines | One workspace for specs, tasks and AI that knows the active project and due tasks | Switches between Obsidian, a task app, a calendar and a local LLM UI |
| Elena, consultant and writer | 41, client confidentiality, records interviews, plans her week | Confidential local AI, daily planning, audio capture, fast search | Cloud AI is not allowed for client work; nothing works offline |

Secondary audience: developers and technical users who already run Ollama or LM Studio and want a workspace around them.

Not in the first target: large teams, mobile-only users, mainstream users who expect cloud sync and zero setup.

## 4. Competitive landscape (checked December 2026)

### 4.1 Knowledge and productivity apps

| App | Model / license | Notes and Markdown | Whiteboard / graph | Tasks / calendar | Audio | Built-in AI and how it uses context |
| --- | --- | --- | --- | --- | --- | --- |
| Obsidian | Free app; paid Sync and Publish | Local Markdown vault | Canvas; graph view | Daily notes; tasks via plugins | Records, no transcription | No built-in AI. Connectors for external agents added Nov 2026. |
| Notion | Cloud; AI in Business ($20/seat/mo) with credit limits | Cloud blocks, Markdown export | No whiteboard, no graph | Strong | Notetaker (Dec 2026) | Cloud AI. Workspace search and connectors. Credit system is a common complaint. |
| Logseq | Free, AGPL-3.0; Sync paid beta | Markdown/Org (OG) or SQLite (DB 2.0 beta) | Graph; whiteboard removed in DB app | Journals, tasks | None found | No built-in model. Optional local MCP server. |
| Anytype | Free tier; paid storage | Encrypted object store, not Markdown files | Graph; calendar views | Sets with calendar view | None found | No built-in assistant. Local API and MCP server. |
| Capacities | Cloud, offline support; Pro $9.99/mo; AI add-on | Block objects, Markdown export | Whiteboard and graph added Oct 2026 | Calendar sync, tasks | Recording + transcript | Cloud AI. `@`-mentions plus workspace search. Server-side. |
| Heptabase | No free plan; from ~$8.99/mo yearly | Card library; weak Markdown export | Whiteboard is the core unit | Journal, todos | Transcription via credits | Cloud AI with AI credits. Context is manually selected cards or boards. |
| Tana | Free tier; paid from $8–15/mo; AI credits | Outliner, not Markdown files | No whiteboard; no visual graph found | Calendar views, tasks with dates (Oct 2026) | Strong meeting notes and transcription | Cloud AI with full read access; requires internet. |
| Craft | Free tier; Plus ~$10/mo | Rich documents, no Markdown files | No whiteboard, no graph | Tasks; Apple Calendar only | None found | On-device assistant with quota on free plan; context is attached docs. |
| Reflect | Reflect Open: MIT, local Markdown on Mac (Jul 2026) | Local Markdown vault | No whiteboard; backlinks | Daily notes | Audio memos | Bring-your-own-key cloud AI. Not local AI. |
| Mem | Shutting down (read-only Dec 18, 2026; shutdown Jan 15, 2027) | Cloud, Markdown export | None | Auto-detected tasks | Voice mode | Cloud AI-first. |
| Apple Notes | Free, Apple only | Rich text, no Markdown editing | None | Checklists only | Record + live transcript | Apple Intelligence writing tools only. |

### 4.2 Local-AI knowledge tools

| Tool | Status (Dec 2026) | License / desktop | Notes | Context sync | Other gaps |
| --- | --- | --- | --- | --- | --- |
| AnythingLLM | Active (v1.21.0) | MIT, Electron | No note editor | Watches local folders and re-embeds (automatic document sync) | No notes, tasks, calendar |
| Open WebUI | Active (v0.14.3) | Source-available with branding clause (not OSI), web + Electron wrapper | Notes with links, backlinks, graph view | Manual directory sync; no documented background watcher | No tasks, no calendar |
| Cherry Studio | Active (v2.2.7) | AGPL-3.0, Electron | Markdown notes | Manual export to knowledge base | No automatic re-index of edited notes |
| Jan | Stalled (v0.8.8, Oct 2026) | Apache-2.0, Tauri | No notes | Project files indexed; no watcher found | — |
| Witsy | Dormant (Mar 2026) | AGPL-3.0, Electron | No workspace editor | Watches folders and re-indexes on change | Dormant |
| Reor | Archived (Mar 2026) | AGPL-3.0, Electron | Markdown vault | Re-embeds changed files on reopen | Dead |
| Khoj | Maintenance mode (2.0.0, Dec 2026) | AGPL-3.0 | No notes | Desktop app, local folder indexing and local Whisper removed in 2.0 | — |
| Msty Studio | Proprietary; commercial license for work | Electron | No full editor | Watch modes for knowledge stacks | Closed source |
| NotebookLM / Gemini Notebook | Cloud only | Proprietary | Notebook notes | Auto-sync only for Google Drive sources | No local files, no calendar, no whiteboard |

### 4.3 Key findings

1. In the mainstream apps, AI is cloud-only and metered by credits (Notion, Capacities, Heptabase, Tana, Craft). Obsidian, Logseq and Anytype have no built-in assistant.
2. No active open-source desktop app combines a Markdown workspace editor with continuous, automatic AI context that follows open documents, edits and tasks. This is the main gap.
3. Local-AI tools either lack a real note editor (AnythingLLM, Witsy) or need manual sync (Open WebUI, Cherry Studio). Several have ended or stalled (Reor, Khoj, Jan, Witsy).
4. Tasks, deadlines and calendar items are rarely indexed as AI context. Whiteboards are almost never indexed. Visual graph views over local files are rare.
5. Users of Mem need a new home from Jan 2027. Reflect Open shows demand for open, Markdown-based, local apps.
6. Sustainability matters. Users ask for an exit path: plain Markdown files and an open-source-friendly stack.

## 5. Differentiation: genuine opportunities

| # | Opportunity | Why competitors do not cover it | LocalNote answer |
| --- | --- | --- | --- |
| D1 | Continuously synchronized context | Apps need uploads, manual sync or manual card selection, or lose context between chats | Rust sync service watches the vault and tracks open tabs, edits, active project and conversation history. Context updates with no user action. |
| D2 | Local AI with no meter | Mainstream AI is cloud + credits; local tools are weak workspaces | Ollama and LM Studio adapters. No credits, no cloud, works offline. |
| D3 | One workspace in one context | Notes, tasks, calendar, whiteboards are separate tools | Tasks, deadlines, projects, calendar and whiteboard text are in the same local index and in the context package. |
| D4 | Visible context and sources | Most tools hide what the AI saw and give weak or no citations | Context inspector shows exact items and reasons. Answers map numbered citations to notes and chunks. |
| D5 | Approved persistent memory | Memory is either automatic and opaque, or missing | AI proposes a memory. The user approves it. Approved memories are editable, deletable and used in later chats. |
| D6 | Portability and privacy controls | Object stores trap data; privacy flags are rare | Markdown files in a user-chosen vault; SQLite for structured data; per-note "private" flag excludes content from AI. No telemetry. |
| D7 | Open-source-friendly licensing | tldraw and Msty are proprietary; Open WebUI has a branding clause | MIT/Apache-2.0-friendly stack (Tauri, React, TipTap core, React Flow, Excalidraw). |

## 6. Product principles

1. Local-first. The app works offline. Note content is plain Markdown in a folder the user owns.
2. The vault is the truth for note text. SQLite holds structured data and derived indexes that can be rebuilt.
3. AI never runs without the user's knowledge. The context inspector shows what is sent.
4. AI cannot change data without user approval.
5. No credits, no telemetry, no cloud dependency.
6. One phase at a time. Test each phase before the next.
7. Simple to start. Simple to exit: export and plain files.

## 7. MVP definition

MVP = end of Phase 9. MVP is the smallest product that proves the differentiator.

### 7.1 In the MVP

| Area | MVP capability |
| --- | --- |
| Foundation | Tauri 2 desktop app on macOS; design tokens; multi-panel workspace (left navigation, tabs, split panes, right panel); command palette; settings |
| Vault and notes | Vault folder; Markdown files; file watcher and sync; create, rename, delete, open; frontmatter (title, tags, project, private); external edit detection |
| Editor | TipTap Markdown editor with a defined Markdown subset; autosave; conflict handling; wiki links; backlinks panel |
| Projects and tasks | Projects with notes and status; tasks with status, priority, due date, project link and note link; task list views (Today, Upcoming, All) |
| Calendar | Month view with local events, daily notes and task deadlines; no external calendar sync |
| Search | SQLite FTS5 global search across title, body, tags, tasks and projects; quick switcher |
| AI runtime and chat | Ollama and LM Studio connection settings; model list; streaming chat; saved local conversations; clear offline state |
| Context engine | Automatic tracking of open notes and recent changes; context package (active note, project, tasks and deadlines, linked notes, recent notes, previous conversation, approved memories, search matches); token budget; context inspector; citations with clickable sources; user-approved memory; private-note exclusion; pins |

### 7.2 Not in the MVP (post-MVP)

- Embeddings and hybrid semantic retrieval (first post-MVP phase, Phase 10).
- Graph view (Phase 11).
- Whiteboard (Phase 12).
- Audio capture and transcription (Phase 13).
- Final packaging, signing, backup and onboarding polish (Phase 14).
- Later / future: cloud sync, collaboration, mobile apps, plugin marketplace, external calendar sync (CalDAV, Google, Apple), web clipper, email and meeting bots, OCR, remote AI providers, templates gallery, publishing, multi-window, task checkboxes synced from Markdown, Kanban board view.

### 7.3 Assumptions

- The user can install Ollama or LM Studio. Without a runtime, the app still works; AI features show a clear state.
- Single user, single machine, single active vault for MVP.
- One window for MVP.
- Primary test machine is this macOS machine.

## 8. Functional requirements summary

Detailed features and acceptance criteria are in `docs/FEATURE_BREAKDOWN.md`.

- FR-1 Foundation and shell: app starts, layout works, design tokens apply, workspace layout persists.
- FR-2 Vault and sync: notes are Markdown files; the database mirrors them; external changes are detected.
- FR-3 Editor: edit and save Markdown without loss in the supported subset; conflicts never overwrite silently.
- FR-4 Projects and tasks: structured projects, tasks, deadlines, and links to notes.
- FR-5 Calendar: local events, daily notes and task deadlines in month view.
- FR-6 Search and navigation: fast full-text search, quick switcher, command palette.
- FR-7 AI runtime and chat: connect to Ollama or LM Studio, stream answers, keep conversations locally.
- FR-8 Context engine: build context automatically, show it, cite it, remember with approval, exclude private notes.
- FR-9 Portability: all note content is plain Markdown in the vault. Export of structured data is planned for Phase 14.

## 9. Non-functional requirements

| Category | Requirement |
| --- | --- |
| Offline | All features except AI chat work with no network. AI chat works when a local runtime is running on the machine. |
| Privacy | No telemetry. No analytics. Network calls only to the configured AI runtime. Localhost is the default. A non-local URL needs an explicit user action and a warning. |
| Portability | Notes are `.md` files with readable frontmatter. The SQLite database and indexes can be rebuilt from the vault. Structured data has an export path. |
| Performance | Targets in section 10. |
| Reliability | No silent data loss. Atomic file writes. Conflicts are reported to the user. Crash-safe database writes (WAL mode). |
| Accessibility | Full keyboard access to core actions. Visible focus. WCAG AA contrast for tokens. |
| Maintainability | Typed IPC. Rust owns data and files. Repositories own SQL. Tests at each phase. |
| Platform | macOS only for build and test in this project. Code stays portable. |

## 10. Measurable acceptance criteria (product level)

All numbers are measured on this macOS machine with a generated test vault. Target vault: 2,000 notes for MVP checks, 10,000 notes for search checks.

| # | Criterion | Measure | Target |
| --- | --- | --- | --- |
| AC-1 | Cold start | Time from launch to usable shell | <= 3 s |
| AC-2 | First note | From first launch to a saved note, with onboarding | <= 2 min |
| AC-3 | External edit sync | Time from file save outside the app to index and UI update | <= 2 s (p95) |
| AC-4 | Search speed | FTS5 query latency on 10,000 notes | <= 150 ms (p95) |
| AC-5 | Context freshness | After a note edit, the next AI question uses the new text with no manual action | 100% of fixture tests |
| AC-6 | Context build time | Time to build a context package without embeddings | <= 300 ms (p95) |
| AC-7 | App AI overhead | Time from send to runtime request start | <= 150 ms |
| AC-8 | Citations | Answers that use workspace content show at least one valid source | 100% of fixture tests; correct source in >= 90% of 20 fixed test questions |
| AC-9 | No outbound traffic | Network connections to non-localhost addresses during normal use | 0 |
| AC-10 | Markdown round-trip | Supported subset saved through the editor and parsed again equals input (normalized) | 100% of fixture files |
| AC-11 | Conflict safety | Edit in app plus external edit never overwrites silently | 100% of conflict tests |
| AC-12 | Memory control | No memory enters context before user approval; delete removes it from context | 100% of tests |
| AC-13 | Private notes | A private note never appears in AI context or citations | 100% of tests |
| AC-14 | Offline | With network off, all non-AI features work and AI shows an unavailable state | Manual smoke check passes |
| AC-15 | Rebuild | Deleting the database and restarting rebuilds notes, FTS and links from the vault | Note text and search results restored; verified by test |
| AC-16 | Test suites | Rust and TypeScript test suites at the end of each phase | All pass, 0 failures |

## 11. Important user journeys

Full step-by-step flows are in `docs/USER_FLOWS.md`.

1. First run and onboarding (vault, runtime check).
2. Capture a note and edit it in the editor.
3. Edit a note outside the app and see it sync.
4. Ask the AI about current work and get cited sources (core journey).
5. Change a note and ask again; the context includes the change automatically.
6. Plan a project with tasks and deadlines, then ask about it.
7. Plan the day in the calendar and daily note.
8. Approve, edit and delete a memory.
9. Make a note private and confirm it stays out of AI context.
10. Use AI while the runtime is not running (clear state, no crash).
11. Post-MVP: graph, whiteboard, audio capture.

## 12. Risks and assumptions

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Scope is very large | Phases slip or quality drops | Strict MVP boundary. One phase at a time. Post-MVP features stay out of MVP code. |
| `sqlite-vec` is pre-1.0 | Index breakage | Not in MVP. Pinned version. One repository module. Fallback: `hnsw_rs`. |
| Markdown round-trip loss | User data changes | Defined subset. Round-trip tests. Unknown syntax stays as plain text where possible. |
| File watcher misses or doubles events | Index drift | Debounce, content hash, rebuild command. Watcher tests. |
| Conflict between app edit and external edit | Lost work | Compare content hash before save. Show conflict dialog. Never overwrite silently. |
| No Ollama on this machine | AI cannot be live-tested yet | Mock runtime server for tests. Manual test list for when a runtime is installed. |
| AI citation quality varies by model | Wrong or missing citations | Numbered sources in prompt, validation of cited numbers, "no sources used" state, show context inspector. |
| Audio capture on macOS needs permissions; system audio needs ScreenCaptureKit | Feature blocked | Phase 13 starts with microphone capture only. System audio later. |
| Large whiteboards or large vaults slow the UI | Poor experience | Pagination and virtual lists. Measure at phase acceptance. |
| tldraw license | Not open source | Recommend Excalidraw (MIT). Decision D-1. |
| Task data lives only in SQLite | Portability gap | Phase 14 export to Markdown/JSON. Note-linked task lines can be added later. |

## 13. Decisions that need approval

| # | Decision | Recommendation |
| --- | --- | --- |
| D-1 | Whiteboard library | Excalidraw (MIT). tldraw needs a production license key. |
| D-2 | MVP boundary | MVP ends at Phase 9 (context engine, citations, memory). Embeddings, graph, whiteboard, audio come after. |
| D-3 | Task storage | Tasks are first-class SQLite records linked to notes. Markdown checkboxes stay plain text in MVP. |
| D-4 | Calendar scope in MVP | Local events and daily notes only. No external calendar sync. |
| D-5 | AI chat behavior | Streaming answers. AI does not write to notes in MVP; user copies or sends text manually. |
| D-6 | Audio transcription (post-MVP) | Local `whisper.cpp` model, plus optional OpenAI-compatible STT URL. Needs a decision at Phase 13. |
| D-7 | Vault location | Default `~/Documents/LocalNote`, changeable in onboarding and settings. |
| D-8 | Default AI runtime URL | Localhost only, presets for Ollama (`127.0.0.1:11434`) and LM Studio (`127.0.0.1:1234`). |
| D-9 | License for LocalNote itself | Recommend MIT or Apache-2.0 for the app. Needs a decision before public release. |
