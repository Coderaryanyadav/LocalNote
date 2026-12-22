# LocalNote — Feature Breakdown

Status: Phase 0 draft. Waiting for approval.
Date: 2026-12-22.

Priority key:

- **MVP** — required by the end of Phase 9.
- **P1** — first post-MVP work (Phases 10–14).
- **P2** — future. Not planned in detail.

Every feature lists measurable acceptance criteria. A phase is done only when its features pass these criteria.

## Epic map

| Epic | Name | Phase | Priority |
| --- | --- | --- | --- |
| E1 | Foundation and app shell | 1 | MVP |
| E2 | Vault, notes and sync | 2 | MVP |
| E3 | Markdown editor | 3 | MVP |
| E4 | Projects, tasks and links | 4 | MVP |
| E5 | Calendar and daily notes | 5 | MVP |
| E6 | Search, switcher and command palette | 6 | MVP |
| E7 | Local AI runtime and chat | 7 | MVP |
| E8 | Context engine, citations and inspector | 8 | MVP |
| E9 | Memory and privacy controls | 9 | MVP |
| E10 | Embeddings and hybrid retrieval | 10 | P1 |
| E11 | Knowledge graph | 11 | P1 |
| E12 | Whiteboard | 12 | P1 |
| E13 | Audio capture and transcription | 13 | P1 |
| E14 | Packaging, backup and polish | 14 | P1 |
| E15 | Future platform features | — | P2 |

---

## E1 — Foundation and app shell (Phase 1, MVP)

| ID | Feature | Acceptance criteria |
| --- | --- | --- |
| F1.1 | Tauri 2 project scaffold | `cargo check` and `pnpm build` pass. The app starts on macOS and shows the shell. |
| F1.2 | Design tokens and base UI kit | Tokens for color, spacing, radius, typography live in one file. Components use tokens only. No hard-coded colors in components. |
| F1.3 | App shell layout | Left navigation rail, collapsible sidebar, top bar, main area, right panel. Keyboard focus works in each zone. Layout survives a restart. |
| F1.4 | Multi-panel workspace | Main area supports tabs and at most 2 split panes. The open-document list is available to the context engine. Layout is saved per session. |
| F1.5 | Settings shell | Settings view with sections: Vault, AI, Appearance, Privacy, Index, About. Changes persist in SQLite. |
| F1.6 | Error boundary and status bar | A UI error does not blank the window. Status bar shows vault status, index status and AI runtime status. |

## E2 — Vault, notes and sync (Phase 2, MVP)

| ID | Feature | Acceptance criteria |
| --- | --- | --- |
| F2.1 | Vault setup | Vault folder is created or chosen. Path is saved. A missing vault shows a recovery state. |
| F2.2 | SQLite schema and migrations | Fresh database creates all MVP tables. Migrations run in order and are tested. WAL mode is on. |
| F2.3 | Note file format | Each note is a `.md` file with optional frontmatter: `title`, `tags`, `project`, `private`, `created`, `updated`. Unknown frontmatter keys are kept. |
| F2.4 | Note list and tree | Sidebar lists folders and notes. A list view shows title, updated time and tags. |
| F2.5 | Create, rename, delete note | Each action changes the file and the database in one flow. Rename keeps links valid. Delete moves the file to the app trash folder, not hard delete. Tests cover each action. |
| F2.6 | File watcher and sync service | External create, edit, rename and delete are detected within 2 s (p95). A content hash prevents false updates. The app's own writes do not cause loops. |
| F2.7 | Rebuild from vault | Delete the database and start. Notes, FTS and links rebuild from `.md` files. Note text is identical. |
| F2.8 | Path safety | All file paths resolve inside the vault. Path traversal attempts return an error. Tests cover `..`, absolute paths and symlinks. |
| F2.9 | Plain-text note view | Open a note as plain Markdown text and save. This is a temporary view until Phase 3. |

## E3 — Markdown editor (Phase 3, MVP)

| ID | Feature | Acceptance criteria |
| --- | --- | --- |
| F3.1 | TipTap editor | Open, edit and save a note in the editor. Supported blocks render correctly. |
| F3.2 | Markdown subset | Supported: headings, paragraphs, bold, italic, strikethrough, inline code, code blocks, blockquotes, bullet and ordered lists, task list text (as plain list text), links, wiki links, horizontal rule, tables (if simple). The subset is listed in docs. |
| F3.3 | Round-trip tests | For each fixture in the supported subset: Markdown to editor to Markdown is equal after normalization. 100% pass. |
| F3.4 | Autosave | Save after a short debounce and on blur. The file on disk matches the editor content within 1 s. |
| F3.5 | Conflict handling | If the file changes on disk while the editor has unsaved changes, the user sees a conflict dialog with Reload, Keep mine (save as copy) and Cancel. No silent overwrite. |
| F3.6 | Wiki links and backlinks | Typing `[[` opens a note picker. Links are parsed into `links`. The right panel shows backlinks for the open note. |
| F3.7 | Properties panel | Shows and edits title, tags, project and private flag. Private is clearly visible when on. |
| F3.8 | Editor context reporting | The focused note, cursor section and unsaved state are reported to the context tracker. |

## E4 — Projects, tasks and links (Phase 4, MVP)

| ID | Feature | Acceptance criteria |
| --- | --- | --- |
| F4.1 | Projects CRUD | Create, edit, archive projects with name, description, status, color. |
| F4.2 | Project notes | Add and remove notes from a project. The project page lists its notes. The frontmatter `project` field stays in sync. |
| F4.3 | Tasks CRUD | Tasks have title, notes, status (todo, doing, done), priority (low, medium, high), due date (optional), completed time. Create, edit, complete, delete. |
| F4.4 | Task links | A task can link to a project and to a note. Linked items show on the task and on the linked item. |
| F4.5 | Task views | Lists: Today (due today or overdue), Upcoming (next 14 days), All, and by project. Filters by status and priority. |
| F4.6 | Link extraction | Internal links (`[[note]]`, relative `.md` links) are indexed with source, target and context text. Broken links are kept with a null target. |
| F4.7 | Unlinked mentions (optional in phase) | A panel lists notes that mention the note title without a link. |

## E5 — Calendar and daily notes (Phase 5, MVP)

| ID | Feature | Acceptance criteria |
| --- | --- | --- |
| F5.1 | Month view | Shows the current month with navigation. Events and task deadlines appear on their dates. |
| F5.2 | Daily notes | A date has one daily note under `daily/YYYY-MM-DD.md` (configurable). The daily note opens from the calendar. |
| F5.3 | Local events CRUD | Title, date, start/end time, all-day flag, description, optional linked note. Create, edit, delete. |
| F5.4 | Tasks on calendar | Tasks with a due date show on the calendar. Click opens the task. |
| F5.5 | Today panel | Home and calendar show today's events, tasks due today and overdue tasks. |

## E6 — Search, switcher and command palette (Phase 6, MVP)

| ID | Feature | Acceptance criteria |
| --- | --- | --- |
| F6.1 | FTS5 index | Title, body, tags and path are indexed. Index updates on every note change. |
| F6.2 | Global search | Search notes, tasks and projects. Results show title, snippet with match highlight, and path. Keyboard jumps to the note. Latency target: <= 150 ms p95 on 10,000 notes. |
| F6.3 | Filters | Filter results by type (note, task, project), tag and project. |
| F6.4 | Quick switcher | `Cmd+K` style fuzzy jump to notes by title and path. |
| F6.5 | Command palette | `Cmd+Shift+P` lists app commands (new note, new task, open AI, toggle panel, rebuild index). Actions run from the keyboard. |

## E7 — Local AI runtime and chat (Phase 7, MVP)

| ID | Feature | Acceptance criteria |
| --- | --- | --- |
| F7.1 | Runtime settings | Presets for Ollama and LM Studio, plus custom base URL. Localhost is default. Non-local URL needs a confirmation with a privacy warning. |
| F7.2 | Connection check and model list | "Test connection" lists models. Clear error messages for wrong URL, runtime off and timeout. |
| F7.3 | Chat UI | Send messages, see streamed tokens, stop generation, retry. Chat lives in the right panel and in a full view. |
| F7.4 | Conversations in SQLite | Conversations and messages are saved locally with model and runtime info. Rename, delete, search titles. |
| F7.5 | Adapter tests with mock server | A local mock HTTP server tests model list, streaming, stop, errors and malformed responses. No live runtime needed for CI. |
| F7.6 | Offline state | Runtime unreachable: AI panel shows a clear state with steps to start a runtime. No crash. Non-AI features are not affected. |
| F7.7 | Active note context only | Chat sends the active note if the user adds it. (Automatic context arrives in Phase 8.) |

## E8 — Context engine, citations and inspector (Phase 8, MVP)

| ID | Feature | Acceptance criteria |
| --- | --- | --- |
| F8.1 | Open-document tracker | Tracks open tabs, focused note, pinned notes, active project and active view. Updates on every change. |
| F8.2 | Chunking | Notes split by heading and size into chunks with stable ids and hashes. Re-chunking only when text changes. Tests cover headings, long sections and empty notes. |
| F8.3 | Context package builder | Builds context from: system instructions, active note, pinned notes, project and its notes, tasks due soon and overdue, linked notes, recently modified notes, previous conversation summary, approved memories, FTS matches for the question. |
| F8.4 | Token budget | Total context fits the model context window minus the output reserve. Items are added by priority and trimmed or dropped with a recorded reason. Budget is configurable. |
| F8.5 | Context inspector | Shows the exact context items sent, each with type, title and reason, plus token estimates. Shows dropped items. Can open any source item. |
| F8.6 | Numbered sources and citations | Prompt numbers sources. Cited numbers are validated and mapped. The answer shows source chips. Click opens the note at the chunk. Invalid citations are hidden and logged in the inspector. |
| F8.7 | Sources state | If no workspace source was used, the UI shows "general model knowledge only". |
| F8.8 | Performance | Context build (without embeddings) <= 300 ms p95 on 2,000 notes. App overhead before runtime stream <= 150 ms. |
| F8.9 | Fixture tests | A fixed vault and mock runtime verify context selection, budget trim, freshness after edit and citation mapping. All pass. |
| F8.10 | Freshness | After a note save, the next context build uses the new text within 1 s. No manual refresh. |

## E9 — Memory and privacy controls (Phase 9, MVP)

| ID | Feature | Acceptance criteria |
| --- | --- | --- |
| F9.1 | Memory proposals | The AI can propose a memory via a structured line in its answer (for example `MEMORY: ...`). The UI shows an approval card. Nothing is saved until the user approves. |
| F9.2 | Memory management | A memory view lists approved memories. Edit, delete, search. Each has created and last-used time. |
| F9.3 | Memory in context | Only approved memories enter context. Deleted memories never appear. Memory count and size are capped by the budget. |
| F9.4 | Private notes | The private flag on a note or project excludes it from AI context, chunks and citations. Search still finds it locally. A private note linked from a public note shows as "private note excluded". |
| F9.5 | Privacy controls | A settings page explains what is sent, to where. A "clear all AI data" action deletes conversations, memories and chunks. |
| F9.6 | No telemetry test | A manual and automated check confirms no network requests outside the configured localhost runtime. |

## E10 — Embeddings and hybrid retrieval (Phase 10, P1)

| ID | Feature | Acceptance criteria |
| --- | --- | --- |
| F10.1 | Embedding provider in adapter | Embeddings through Ollama/LM Studio if available, else disabled with a clear state and FTS-only mode. |
| F10.2 | sqlite-vec storage | Vector table in the same SQLite file. Pinned version. All calls in one repository module. |
| F10.3 | Background embed queue | Chunks embedded in a background queue with status per chunk. App stays responsive. No model = queue paused, not lost. |
| F10.4 | Hybrid search | FTS5 and vector results merge by reciprocal rank fusion. Hybrid search finds notes that FTS misses in fixture tests. |
| F10.5 | Semantic related notes | A "Related" panel shows similar notes by vector similarity. |
| F10.6 | Rebuild embeddings | Change of embedding model clears and rebuilds vectors. Progress is shown. |

## E11 — Knowledge graph (Phase 11, P1)

| ID | Feature | Acceptance criteria |
| --- | --- | --- |
| F11.1 | Graph view | React Flow graph of notes, projects, tags and whiteboards with link edges. |
| F11.2 | Interaction | Pan, zoom, drag, search, filter by type or project. Click a node opens the item. |
| F11.3 | Performance | 2,000 nodes open in <= 2 s. A larger graph shows a filter warning instead of freezing. |
| F11.4 | Local graph | The note side panel shows a small neighborhood graph of the open note. |

## E12 — Whiteboard (Phase 12, P1)

| ID | Feature | Acceptance criteria |
| --- | --- | --- |
| F12.1 | Excalidraw embed | Whiteboard opens in the main area. Mouse, pen and keyboard tools work. |
| F12.2 | Scene files | Scenes save as `.excalidraw` JSON in the vault (`whiteboards/`). Titles sync to SQLite. |
| F12.3 | List and manage | Whiteboards appear in the sidebar and quick switcher. Create, rename, delete to trash. |
| F12.4 | Restart persistence | A saved scene opens identical after restart. |
| F12.5 | Whiteboard in context (P2 inside phase) | Text elements can be indexed and included in AI context. |

## E13 — Audio capture and transcription (Phase 13, P1)

| ID | Feature | Acceptance criteria |
| --- | --- | --- |
| F13.1 | Microphone recording | Record, pause, stop. Save audio to the vault (`recordings/`). Microphone permission flow works. |
| F13.2 | Local transcription | Transcribe with a local model (`whisper.cpp` sidecar or approved option). Works offline. Progress and cancel supported. |
| F13.3 | Transcript note | Transcript saved as a linked note with timestamps. Recording stays linked. |
| F13.4 | AI summary and action items | Summarize the transcript and propose tasks. Tasks are created only after user approval. |
| F13.5 | Audio in context | Transcript chunks enter the index and the context engine. |
| F13.6 | System audio (P2) | Capture system audio and meeting audio. Needs separate decision and permissions. |

## E14 — Packaging, backup and polish (Phase 14, P1)

| ID | Feature | Acceptance criteria |
| --- | --- | --- |
| F14.1 | Onboarding | 3 steps: choose vault, connect runtime (skippable), create first note. Under 2 minutes. |
| F14.2 | macOS app bundle | Release build opens from the installed bundle. Icons and app name are correct. |
| F14.3 | Backup and restore | Export a zip with vault plus SQLite database. Import validates and restores safely. |
| F14.4 | Structured data export | Tasks, calendar events, memories and conversations export to Markdown/JSON. |
| F14.5 | Diagnostics | A diagnostics view shows vault path, DB size, index status, runtime status. Logs stay local. |
| F14.6 | Accessibility pass | Keyboard shortcuts work for all core actions. Focus is visible. Contrast passes AA. |

## E15 — Future (P2, not planned in detail)

- Cloud sync (optional, end-to-end encrypted) and multi-device.
- Real-time collaboration.
- Mobile companion apps.
- Plugin API and marketplace.
- External calendar sync (CalDAV, ICS, Google, Apple).
- Web clipper.
- Email, Slack and meeting integrations.
- OCR for images and PDFs; PDF annotation.
- Remote AI providers (with OS keychain storage for keys).
- Templates gallery.
- Publishing and sharing.
- Multiple windows.
- Multi-vault switching.
- Markdown checkbox tasks synced with SQLite tasks.
- Kanban board views.

## Out of scope for MVP: explicit guard list

Phase 1–9 code must not contain: vector search, graph view, whiteboard, audio, plugin system, sync, mobile, collaboration, external calendar, remote AI providers, or task board views. These wait for their phases.
