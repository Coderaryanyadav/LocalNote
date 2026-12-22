# LocalNote — Technical Architecture

Status: Phase 0 draft. Waiting for approval.
Date: 2026-12-22.
Scope: Architecture for the full product. The MVP is Phases 1–9 (see `docs/PROJECT_ROADMAP.md`).

## 1. Architecture overview

LocalNote is a Tauri 2 desktop app with a Rust core and a React + TypeScript frontend. All file access, database access, indexing, context building and AI runtime calls live in Rust. The frontend calls a small, typed set of Tauri commands and listens to Tauri events for streams and background status.

```
+---------------------------------------------------------------+
| React + TypeScript UI (WKWebView)                             |
|  views / panels / editor / AI chat / graph / whiteboard       |
|  IPC client: invoke commands, subscribe events                |
+--------------------------- IPC -------------------------------+
| Rust core (Tauri 2)                                           |
|  commands  -> thin handlers, input validation                 |
|  services:  vault sync | index | context | ai | audio | memory|
|  repositories: only code that runs SQL                        |
|  db: rusqlite bundled SQLite + FTS5 + sqlite-vec (P1)         |
+---------------------------------------------------------------+
| Local disk                                                    |
|  vault/  *.md, daily/, whiteboards/, recordings/, trash/     |
|  app data/  localnote.db, app logs                            |
|  AI runtime on 127.0.0.1: Ollama (11434) or LM Studio (1234)  |
+---------------------------------------------------------------+
```

Rules:

1. The frontend never touches the file system or the database directly.
2. The frontend gets named commands only, never raw SQL.
3. Repositories are the only code with SQL.
4. The AI layer is the only code that opens network connections, and only to the configured runtime URL.
5. The vault Markdown files are the truth for note text. SQLite holds structured data and indexes that can be rebuilt.

## 2. Technology decisions

| # | Decision | Choice | Reason and risk |
| --- | --- | --- | --- |
| D1 | Desktop shell | Tauri 2 (stable 2.13.1, Dec 2026) | Rust backend, small binary, system webview. Risk: Tauri CLI is not installed; add as project dev dependency in Phase 1. Risk: WKWebView differs from Chrome; test in the real window. |
| D2 | Frontend | React + TypeScript + Vite, strict mode | Confirmed. Small state layer (Zustand or React context) chosen in Phase 1 only if plain state is not enough. |
| D3 | Styling | Tailwind CSS + centralized design tokens | Tokens as CSS variables in one file. Components use tokens only. Tailwind version checked at install in Phase 1. |
| D4 | Editor | TipTap v3 / ProseMirror | Current 3.35.x, MIT core. Do not use Pro extensions, Tiptap Cloud or paid AI. Risk: Markdown round-trip loss; mitigate with a defined subset and round-trip tests. |
| D5 | Rust core DB access | `rusqlite` with `bundled` SQLite | Owns schema, migrations, transactions. FTS5 is included in the bundled build. Do not use `tauri-plugin-sql`: it gives raw SQL to the webview and adds a second migration owner. |
| D6 | Database | One SQLite file in app data, WAL mode | Structured workspace data and indexes. Rebuildable from the vault. |
| D7 | Full-text search | SQLite FTS5 | Title, body, tags, task titles, project text. |
| D8 | Vector search (Phase 10) | `sqlite-vec` (stable 0.1.9, Mar 2026), pinned | Same file, same transaction, MIT/Apache-2.0. Pre-1.0 and brute force in stable. Keep all calls in one repository module. Fallback: `hnsw_rs` (pure Rust). Rejected: `sqlite-vss` (unmaintained), LanceDB (heavy, second store), SQLite Vec1 (pre-1.0, watch). |
| D9 | AI runtime | Ollama and LM Studio through an OpenAI-compatible adapter | Configurable base URL, localhost default. Presets: Ollama `http://127.0.0.1:11434/v1`, LM Studio `http://127.0.0.1:1234/v1`. Streaming over Tauri events. |
| D10 | Graph (Phase 11) | React Flow (`@xyflow/react` v13, MIT) | No Pro plan needed. |
| D11 | Whiteboard (Phase 12) | Excalidraw (`@excalidraw/excalidraw`, MIT) recommended | tldraw is source-available with a proprietary license; production use needs a key. Decision D-1 in PRD. Scenes saved as `.excalidraw` JSON. |
| D12 | Audio (Phase 13) | Rust recorder + local `whisper.cpp` sidecar (recommended) | Independent decision at Phase 13. Optional OpenAI-compatible STT URL. Microphone only in first audio phase; system audio later. |
| D13 | File watcher | `notify` crate (FSEvents on macOS) | Debounce and content hash. Single sync service owns all vault writes. |
| D14 | Tests | `cargo test`, Vitest, mock AI HTTP server | Live AI tests are manual and need an installed runtime. |
| D15 | Package manager | pnpm + Cargo | Installed on this machine. |
| D16 | App license | Recommend MIT or Apache-2.0 | Open-source-friendly. Decision D-9. |

## 3. Project structure

```
localnote/
  src-tauri/
    Cargo.toml
    tauri.conf.json
    capabilities/            minimal permissions for the window
    src/
      main.rs / lib.rs       app setup, plugin registration, command list
      error.rs               one error type, serializable to the UI
      models/                shared data types (serde)
      commands/              thin Tauri command handlers by area
        notes.rs projects.rs tasks.rs calendar.rs search.rs
        ai.rs context.rs memory.rs settings.rs index.rs
        graph.rs whiteboard.rs audio.rs      (P1, added in their phases)
      db/
        mod.rs connection pool/state, WAL, extensions
        migrations/          numbered SQL migrations
        repositories/        notes, links, tags, projects, tasks, events,
                             chunks, fts, vectors, conversations, messages,
                             sources, memories, recordings, whiteboards, settings
      vault/
        paths.rs             safe path resolution (reject traversal, symlinks)
        markdown.rs          frontmatter parse/serialize, links, wiki links
        watcher.rs           notify + debounce
        sync.rs              single writer: file -> DB transaction
      index/
        chunker.rs           heading-aware chunking, hashes
        fts.rs               FTS5 maintenance and queries
        embed_queue.rs       background queue (Phase 10)
        vectors.rs           sqlite-vec wrapper (Phase 10)
        fusion.rs            RRF merge (Phase 10)
      context/
        tracker.rs           open tabs, focus, pins, active project
        assembler.rs         builds the context package with priority
        budget.rs            token estimate and trimming
        sources.rs           numbered sources, citation parsing/validation
        inspector.rs         included/dropped item report
      ai/
        provider.rs          trait: list_models, chat_stream, embed
        openai_compat.rs     Ollama / LM Studio OpenAI-compatible client
        prompt.rs            system prompt, context formatting
        memory.rs            memory proposal extraction
      audio/                 (P1) recorder, transcription adapter
      settings/              typed settings service over the settings table
  src/
    app/                     shell, layout, multi-panel, routing
    features/
      notes/ projects/ tasks/ calendar/ search/ ai/ context/ memory/
      graph/ whiteboard/ audio/ settings/        (P1 features in their phases)
    components/              shared UI kit
    stores/                  UI state
    lib/ipc.ts               typed command and event client
    styles/                  tokens.css, Tailwind entry
  docs/
  PROJECT_PROGRESS.md
```

## 4. Data model

### 4.1 Source-of-truth split

| Data | Truth location | SQLite role |
| --- | --- | --- |
| Note text and frontmatter | Vault `.md` files | Index, metadata mirror, links, chunks |
| Projects, tasks, events, memories, conversations | SQLite | Primary store; export in Phase 14 |
| Whiteboard scenes | Vault `.excalidraw` files (Phase 12) | Title and path index |
| Recordings and transcripts | Vault files / transcript notes (Phase 13) | Metadata and index |
| Settings | SQLite `settings` table | Primary |

### 4.2 Tables (MVP)

| Table | Key columns |
| --- | --- |
| `schema_migrations` | version, applied_at |
| `notes` | id (uuid), rel_path (unique), title, content_hash, size, mtime, is_private, is_daily, created_at, updated_at, indexed_at, deleted_at |
| `tags` | id, name (unique) |
| `note_tags` | note_id, tag_id |
| `links` | id, source_note_id, target_note_id (nullable), target_text, link_type (`wiki`, `md`), context_text |
| `projects` | id, name, description, status (`active`, `paused`, `done`, `archived`), color, created_at, updated_at |
| `project_notes` | project_id, note_id |
| `tasks` | id, title, body, status (`todo`, `doing`, `done`), priority (`low`, `medium`, `high`), due_date (nullable), scheduled_date (nullable), completed_at, project_id (nullable), note_id (nullable), created_at, updated_at |
| `events` | id, title, description, starts_at, ends_at, all_day, note_id (nullable), created_at, updated_at |
| `chunks` | id, note_id, ord, heading, text, token_est, content_hash, embedded_at (null until Phase 10), embedding_model (null) |
| `notes_fts` | FTS5 virtual table: title, body, tags, path; row linked to note id |
| `conversations` | id, title, created_at, updated_at, model, runtime, pinned |
| `messages` | id, conversation_id, role (`system`, `user`, `assistant`), content, created_at, model, runtime, token_est, finish_reason |
| `message_sources` | id, message_id, kind (`note`, `task`, `event`, `project`, `memory`, `conversation`), ref_id, title, excerpt, rel_path, rank |
| `memories` | id, content, status (`proposed`, `approved`, `rejected`), source_conversation_id, created_at, updated_at, last_used_at |
| `settings` | key, value_json |
| `workspace_state` | id (single row), layout_json, open_tabs_json, active_project_id, pinned_note_ids_json |

### 4.3 Tables (P1, added in their phases)

| Table | Phase | Key columns |
| --- | --- | --- |
| `vectors` (sqlite-vec `vec0`) | 10 | chunk_id, embedding float[dim] |
| `embedding_meta` | 10 | model, dim, updated_at |
| `embed_queue` | 10 | chunk_id, status, attempts, error, updated_at |
| `whiteboards` | 12 | id, rel_path, title, created_at, updated_at |
| `recordings` | 13 | id, rel_path, title, duration_ms, created_at, transcript_note_id, status |

### 4.4 Frontmatter

```yaml
---
title: Chapter 3 outline
tags: [thesis, draft]
project: thesis
private: false
created: 2026-12-22T10:00:00Z
updated: 2026-12-22T10:30:00Z
---
```

Unknown keys are preserved on rewrite. Missing frontmatter is allowed; title falls back to the first heading or file name.

## 5. IPC design

- Commands are grouped by area and return typed results. Errors return `{ code, message, details? }`.
- The frontend has one typed client in `src/lib/ipc.ts`.
- Long operations return an operation id and send progress events: index rebuild, embed queue, transcription, AI stream.
- Events: `ai:stream-delta`, `ai:stream-done`, `ai:stream-error`, `sync:changed`, `index:status`, `embed:status` (P1), `audio:status` (P1).

Example command groups (MVP):

| Group | Commands (examples) |
| --- | --- |
| notes | `notes_list`, `notes_get`, `notes_create`, `notes_rename`, `notes_delete`, `notes_save`, `notes_set_private`, `notes_pin` |
| vault | `vault_info`, `vault_choose`, `vault_rebuild_index`, `vault_reveal` |
| projects | `projects_list`, `projects_get`, `projects_create`, `projects_update`, `projects_archive`, `project_add_note`, `project_remove_note`, `project_set_active` |
| tasks | `tasks_list`, `tasks_create`, `tasks_update`, `tasks_complete`, `tasks_delete` |
| calendar | `events_list_range`, `events_create`, `events_update`, `events_delete`, `daily_note_open` |
| search | `search_query`, `switcher_query` |
| ai | `ai_settings_get`, `ai_settings_set`, `ai_test_connection`, `ai_models_list`, `chat_send`, `chat_stop`, `conversations_list`, `messages_list`, `conversation_delete` |
| context | `context_preview`, `context_last_request`, `workspace_state_get`, `workspace_state_set` |
| memory | `memories_list`, `memory_approve`, `memory_update`, `memory_delete` |
| settings | `settings_get`, `settings_set` |

Streaming: `chat_send` starts a request and returns a request id. Deltas arrive as events. `chat_stop` cancels the request.

## 6. Vault sync design

1. **One writer:** all file writes from the app go through `vault::sync`. Writes are atomic (write temp file in the same folder, then rename).
2. **Watcher:** `notify` reports events. The watcher debounces 300 ms per path, then queues a file to sync. Rename events pair old and new paths.
3. **Sync step:** read file, compute SHA-256 hash. If hash equals `notes.content_hash`, stop (this stops self-write loops). Parse frontmatter, title, links, chunks. Run one SQLite transaction: upsert note, tags, links, FTS row, chunks (re-chunk only if text hash changed). Mark removed chunks for re-embed (P1).
4. **Deletes:** file missing on disk → mark `deleted_at`, remove from FTS and chunks. Move-to-trash from the app writes to `vault/trash/` inside the vault.
5. **Conflicts:** the editor keeps the base hash of the loaded file. On save, the sync service compares the disk hash with the base hash. If they differ and the editor changed, return a conflict error. The UI shows the conflict dialog (UF-16).
6. **Startup:** scan vault, compare hashes with DB, sync differences. If DB is missing, full rebuild.
7. **Testability:** watcher and sync take a vault root path, so tests use temp directories.

## 7. Context engine design (differentiator)

### 7.1 Inputs

| Input | Source | Priority (1 = highest) |
| --- | --- | --- |
| Active note (focused pane) | Workspace state + note content | 1 |
| Pinned notes | User pin list | 2 |
| Active project (description + linked notes) | Active project state | 3 |
| Tasks due soon (today, overdue, next 7 days) and tasks for active project | `tasks` table | 4 |
| Today's events and daily note | `events` table, daily note | 5 |
| Linked notes (outgoing and backlinks) of active note | `links` table | 6 |
| FTS matches for the user question | `notes_fts` | 7 |
| Recent notes (modified in last 14 days, not already included) | `notes` table | 8 |
| Previous conversation summary (last messages or a stored summary) | `conversations`, `messages` | 9 |
| Approved memories | `memories` (status = approved) | 10 |
| Semantic matches (Phase 10) | vector search | into rank 7 |

Private notes and projects are removed before assembly. Tasks linked to a private note keep the task text but drop the note reference.

### 7.2 Assembly steps

1. Read the user question and the workspace state.
2. Collect candidate items with type, id, title, text, reason and priority.
3. Estimate tokens (conservative heuristic; exact tokenizer is P2).
4. Reserve output tokens. Remaining budget = model context window − reserve − system prompt.
5. Add items in priority order. An item that does not fit is split (for active note and chunks) or dropped, and the drop is recorded with a reason.
6. Assign source numbers to included items.
7. Format the prompt: system instructions, numbered source blocks, then the question and recent conversation.
8. Send to runtime.

The budget and the priority order are settings with safe defaults.

### 7.3 Citations

- The system prompt tells the model to cite sources as `[S1]`, `[S2]` and to state when it uses no source.
- After streaming, Rust parses citation markers. Valid numbers map to `message_sources`. Unknown numbers are removed from the text or flagged in the inspector.
- The UI shows source chips under the message. A chip opens the note and scrolls to the chunk.
- If no valid citation exists, the message shows "No workspace sources used".
- Memory proposal lines (`MEMORY: ...`) are parsed the same way and shown as approval cards, never saved directly.

### 7.4 Freshness

- The context tracker updates on tab focus, tab open/close, pin change, active project change, note save and file sync.
- Chunks and FTS update in the same transaction as the note save. The next chat request therefore uses new text immediately.
- No context is cached across requests except conversation history.

### 7.5 Context inspector

Shows for the last request: model, runtime, token budget, included items (type, title, reason, token estimate, link to open), dropped items with reason, FTS query, and citation validation result. This makes the context engine testable and transparent.

## 8. AI runtime adapter

- Endpoints (OpenAI-compatible): `GET /models`, `POST /chat/completions` with `stream: true`, `POST /embeddings` (Phase 10).
- Streaming uses `text/event-stream`. The Rust client parses `data:` lines, handles `[DONE]`, and forwards deltas as Tauri events.
- Cancellation drops the HTTP stream.
- Errors map to clear codes: `runtime_unreachable`, `model_not_found`, `context_too_large`, `stream_interrupted`, `invalid_response`.
- Base URL rule: loopback addresses (`127.0.0.1`, `localhost`, `::1`) need no warning. Other URLs need an explicit confirmation in settings.
- No API keys in MVP. If remote providers arrive later, keys go in the macOS Keychain.

## 9. Editor design

- TipTap v3 with a chosen set of MIT extensions for the supported subset.
- Markdown conversion is tested as a round-trip suite. Unsupported syntax stays as plain text and is not silently removed.
- The editor reports: note id, base hash, dirty state, cursor heading/section (for the outline and context).
- Autosave: 500 ms debounce, save on blur and before tab close. No save on every keystroke.
- Wiki links are an inline node. Link completion reads the note list from the search command.

## 10. Multi-panel workspace

- Workspace state: open tabs, pane split (single or two panes), focused pane, active tab per pane, sidebar width, right panel mode.
- Stored in `workspace_state` (debounced writes) and restored at startup.
- The focused pane's active note is the "active note" for the context tracker.
- Panels in MVP: Home, Notes, Projects, Tasks, Calendar, Search, AI, Memory, Settings. Missing note ids show a clear "not found" state.

## 11. Search design

- FTS5 external-content-style table with columns title, body, tags, path. Query uses `MATCH` with sanitized user input and `bm25()` ranking.
- Filters (type, tag, project) join against normal tables.
- Search covers notes in MVP; tasks and projects via their columns and title match in the search command.
- Post-MVP: unique terms only in tasks/projects via FTS helper tables if needed.

## 12. Whiteboard (Phase 12, P1)

- Excalidraw React component inside a main-area tab. Scene JSON saved as `whiteboards/<title>.excalidraw` with atomic write; metadata in `whiteboards` table.
- Whiteboard text indexing is a P2 extension inside Phase 12.

## 13. Audio (Phase 13, P1)

- Capture: Rust recorder (for example `cpal`) writes WAV/AAC into `vault/recordings/`.
- Transcription: local `whisper.cpp` sidecar with a downloaded model, run as a background job with progress events. Optional OpenAI-compatible STT endpoint in settings.
- Output: transcript note in `transcripts/` with timestamps and a link to the recording. Chunks enter the normal index.
- System audio capture needs ScreenCaptureKit permission; separate decision.

## 14. Security and privacy

- No telemetry, no analytics, no auto-update network calls in MVP.
- Tauri capability file allows only the commands and events the UI uses.
- Path safety: resolve relative paths against vault root; reject `..`, absolute paths outside the vault, and symlinks that escape the vault.
- Markdown rendering in the app does not execute raw HTML or scripts. External links open in the system browser after confirmation.
- SQLite uses bound parameters everywhere.
- Private notes excluded from chunks, context and citations. Clearing AI data is an explicit action in settings.
- Logs stay on disk in the app data folder, contain no note text by default, and can be cleared.

## 15. Testing strategy

| Layer | Tool | What it covers |
| --- | --- | --- |
| Rust unit | `cargo test` | Path safety, frontmatter, wikilinks, chunker, budget, citation parser, priority ordering |
| Rust integration | `cargo test` with temp vaults and a temp DB | Migrations, CRUD, watcher + sync, rebuild, conflict detection, private exclusion |
| AI adapter | `cargo test` with a local mock HTTP server | Model list, streaming, cancel, error codes |
| Frontend unit | Vitest | Reducers, IPC payload building, formatting, source chip mapping |
| Manual smoke | checklist per phase | Real Tauri window, real files, real runtime when installed |
| Live AI | manual | Needs Ollama or LM Studio installed. Not part of automated tests. |

## 16. Performance targets (this macOS machine)

| Target | Value |
| --- | --- |
| Cold start to usable shell | <= 3 s |
| External file change to index and UI | <= 2 s p95 |
| FTS query on 10,000 notes | <= 150 ms p95 |
| Context build without embeddings on 2,000 notes | <= 300 ms p95 |
| App overhead before runtime stream starts | <= 150 ms |
| Graph with 2,000 nodes (Phase 11) | <= 2 s |
| Memory use with 10,000-note index | measured in Phase 6; no leak over 30 minutes of edits |

## 17. Risks

| Risk | Area | Mitigation |
| --- | --- | --- |
| Very large product scope | All phases | MVP boundary (Phases 1–9). Guard list per phase. |
| `sqlite-vec` pre-1.0 | Phase 10 | Pin version, one module, fallback `hnsw_rs`, measure brute-force limits. |
| TipTap Markdown fidelity | Phase 3 | Defined subset, round-trip fixtures, keep unsupported text as text. |
| Watcher missed or duplicate events on macOS | Phase 2 | Debounce, hash check, startup scan, rename pairing, tests. |
| Editor vs external conflict | Phase 2–3 | Base hash check and conflict dialog. No silent overwrite. |
| Runtime API differences | Phase 7 | Adapter tests with mock server; live test checklist for both runtimes. |
| No Ollama on this machine | Phase 7 onward | Mock server for automated tests; manual test list for the user. |
| Citation accuracy depends on model | Phase 8 | Numbered sources, strict prompt, validation, visible inspector, honest "no sources" state. |
| Tauri WKWebView differences | UI phases | Smoke test in the real Tauri window every phase. |
| Audio permissions / system audio | Phase 13 | Microphone only first; separate decision for system audio. |
| DB-only data (tasks, events, memories) is not Markdown | Phases 4–9 | Phase 14 export to Markdown/JSON; document this limit in About. |
| Whiteboard license | Phase 12 | Excalidraw MIT recommended (decision D-1). |
| Task checkboxes in Markdown are not synced to tasks table | Phases 3–4 | Document clearly. Sync is P2. |

## 18. Open decisions

See `docs/PRD.md` section 13. Key items: Excalidraw vs tldraw, MVP boundary, task storage model, calendar scope, AI streaming with no AI writes in MVP, audio transcription approach, vault default path, runtime default URL, app license.
