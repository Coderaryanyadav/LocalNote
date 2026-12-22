# LocalNote — Project Roadmap

Status: Phase 0 draft. Waiting for approval.
Date: 2026-12-22.

Rules:

- One phase at a time. Each phase needs explicit user approval before the next starts.
- Each phase report lists: changes, files, test commands and actual results, open issues, and `PROJECT_PROGRESS.md` update.
- Phases 1–9 form the MVP. Phases 10–14 are post-MVP.
- A phase must not add features from a later phase.

## Phase overview

| Phase | Name | MVP | Depends on |
| --- | --- | --- | --- |
| 0 | Product discovery and requirements | — | — |
| 1 | App foundation | Yes | 0 |
| 2 | Vault, notes and sync | Yes | 1 |
| 3 | Markdown editor | Yes | 2 |
| 4 | Projects, tasks and links | Yes | 2 |
| 5 | Calendar and daily notes | Yes | 4 |
| 6 | Search, switcher and command palette | Yes | 2, 4 |
| 7 | Local AI runtime and chat | Yes | 1 |
| 8 | Context engine, citations and inspector | Yes | 2, 3, 4, 5, 6, 7 |
| 9 | Memory and privacy controls | Yes (MVP end) | 8 |
| 10 | Embeddings and hybrid retrieval | No | 8 |
| 11 | Knowledge graph | No | 4 |
| 12 | Whiteboard | No | 2 |
| 13 | Audio capture and transcription | No | 8 |
| 14 | Packaging, backup and polish | No | All |

---

## Phase 0 — Product discovery and requirements (this phase)

Objective: agree on the product, scope, architecture and phase order before writing code.

Deliverables: `docs/PRD.md`, `docs/FEATURE_BREAKDOWN.md`, `docs/SITEMAP.md`, `docs/USER_FLOWS.md`, `docs/ARCHITECTURE.md`, `docs/PROJECT_ROADMAP.md`, `PROJECT_PROGRESS.md`.

Acceptance: user approves the plan and the decisions in PRD section 13. No code exists.

---

## Phase 1 — App foundation (MVP)

Objective: a working Tauri 2 + React + TypeScript + Tailwind shell that builds and starts on macOS.

Scope:
- Project scaffold (pnpm, Vite, React, TypeScript strict, Tauri 2).
- Design tokens file and base UI components.
- App shell: left rail, sidebar, top bar, main area with tabs and up to 2 split panes, right panel, status bar.
- Empty views with routing for all MVP sections.
- Workspace layout persistence (basic JSON in settings until SQLite exists in Phase 2).
- Rust error type and one sample command.

Out of scope: vault, notes, database, AI, calendar logic.

Files: `package.json`, `pnpm-lock.yaml`, `vite.config.ts`, `tsconfig.json`, `index.html`, `src/main.tsx`, `src/app/**`, `src/components/**`, `src/styles/**`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json`, `src-tauri/src/**`, `src-tauri/capabilities/**`, docs updates.

Risks: Tauri CLI not installed (add as dev dependency); WKWebView layout issues; Tailwind version choice.

Acceptance:
- `pnpm build` passes. `cargo check` passes.
- `pnpm tauri dev` starts and shows the shell.
- `cargo test` passes for the sample command.
- Smoke test: the window loads, all empty views open, split panes work, layout survives restart.

---

## Phase 2 — Vault, notes and sync (MVP)

Objective: notes are Markdown files in a vault, mirrored in SQLite and kept in sync.

Scope:
- SQLite setup, migrations, repositories for notes, tags, links, FTS.
- Vault path setup and path safety.
- File watcher, sync service, atomic writes, conflict base hash.
- Note CRUD commands and UI (tree, list, plain-text view).
- Startup scan and rebuild from vault.
- Remove the temporary layout store from Phase 1 and move state to SQLite.

Out of scope: rich editor, projects, tasks, AI.

Files: `src-tauri/src/db/**`, `src-tauri/src/vault/**`, `src-tauri/src/commands/notes.rs`, `src-tauri/src/commands/vault.rs`, `src-tauri/src/models/note.rs`, `src/features/notes/**`, `src/lib/ipc.ts`, tests.

Risks: watcher reliability; write loops; rename events; frontmatter preservation.

Acceptance:
- Tests pass: migrations, CRUD, path safety, watcher sync (temp dir), rebuild, hash skip.
- In the app: create, rename, delete note writes `.md` files. External edits show within 2 s. Rebuild restores note text.
- `cargo test` and `pnpm build` pass.

---

## Phase 3 — Markdown editor (MVP)

Objective: edit notes with TipTap and save faithful Markdown.

Scope:
- TipTap v3 with the supported subset; Markdown parse and serialize.
- Autosave, dirty state, conflict dialog.
- Wiki link input and node; backlinks panel; outline panel; properties panel.
- Editor context reporting (active note, cursor heading).
- Round-trip fixture tests.

Out of scope: AI, attachments, comments.

Files: `src/features/notes/editor/**` or `src/features/editor/**`, `src-tauri/src/vault/markdown.rs` extensions, `src-tauri/src/commands/notes.rs` save conflict logic, fixtures, tests.

Risks: Markdown round-trip loss; WKWebView editor quirks; conflict edge cases.

Acceptance:
- Round-trip tests pass for all fixtures.
- Autosave writes within 1 s; conflict dialog prevents silent overwrite.
- Backlinks update after save. `cargo test` and `pnpm build` pass.
- Smoke test in the real Tauri window.

---

## Phase 4 — Projects, tasks and links (MVP)

Objective: structured projects, tasks, deadlines and link index.

Scope:
- Migrations and repositories for projects, tasks, links, project_notes.
- Link extraction on save (already partial in Phase 2) completed for wiki and Markdown links.
- Projects list and detail views; task views (Today, Upcoming, All, By project); quick create task.
- Active project selection (stored in workspace state).
- Link tasks to projects and notes.

Out of scope: calendar, AI, board views, task sync from Markdown checkboxes.

Files: migrations, repositories, `commands/projects.rs`, `commands/tasks.rs`, `src/features/projects/**`, `src/features/tasks/**`, tests.

Risks: task state vs note checkboxes; date handling across time zones (store local date as `YYYY-MM-DD`, times as UTC).

Acceptance:
- Tests for project and task CRUD, date filters (Today, Upcoming), task links.
- In the app: create project, add tasks with due dates, set active project.
- `cargo test` and `pnpm build` pass.

---

## Phase 5 — Calendar and daily notes (MVP)

Objective: plan by date with local events, daily notes and task deadlines.

Scope:
- `events` table and commands; month view; selected day panel; event CRUD form.
- Daily note creation and opening by date; daily notes are normal notes with `is_daily`.
- Task deadlines on the calendar; Home "Today" panel.

Out of scope: external calendar sync, recurring events (P2), notifications.

Files: `commands/calendar.rs`, `db/repositories/events.rs`, `src/features/calendar/**`, `src/features/home/**`, tests.

Risks: date and time zone handling; month grid edge cases.

Acceptance:
- Tests for event CRUD, range query, daily note path, due date mapping.
- In the app: events and task deadlines show on correct dates; daily note opens.
- `cargo test` and `pnpm build` pass.

---

## Phase 6 — Search, switcher and command palette (MVP)

Objective: fast local search over the workspace.

Scope:
- FTS5 queries with ranking, snippets and filters (type, tag, project).
- Global search view, quick switcher, command palette.
- Task and project search integration.
- Latency benchmark script with 10,000 generated notes.

Out of scope: semantic search (Phase 10).

Files: `index/fts.rs` extensions, `commands/search.rs`, `src/features/search/**`, command palette component, tests and benchmark script.

Risks: FTS query syntax errors from user input (sanitize); large result sets (limit and paginate).

Acceptance:
- Tests for query sanitizing, ranking basics, filters.
- Benchmark: <= 150 ms p95 on 10,000 notes.
- `cargo test` and `pnpm build` pass.

---

## Phase 7 — Local AI runtime and chat (MVP)

Objective: chat with a local model and save conversations locally.

Scope:
- AI settings (preset, base URL, model), connection test, model list.
- OpenAI-compatible adapter in Rust with streaming, stop, error codes.
- Mock HTTP runtime for tests.
- Chat UI in right panel and full view; saved conversations and messages.
- Offline state and retry.

Out of scope: automatic context, citations, memory, embeddings, AI edits to notes.

Files: `src-tauri/src/ai/**`, `commands/ai.rs`, `db/repositories/conversations.rs`, `src/features/ai/**`, tests.

Risks: no live runtime on this machine (mock tests and manual checklist); streaming edge cases.

Acceptance:
- Adapter tests pass against the mock server (list, stream, stop, errors).
- In the app with a runtime (manual): list models, stream answer, stop, reopen conversation.
- Without a runtime: clear state, no crash.
- `cargo test` and `pnpm build` pass.

---

## Phase 8 — Context engine, citations and inspector (MVP)

Objective: automatic workspace-aware context with visible and cited sources.

Scope:
- Workspace state and context tracker (open tabs, focused note, pins, active project, recent changes).
- Chunker and chunk storage (from Phase 2/3 base, completed here).
- Context assembler with priority order and token budget.
- Prompt builder with numbered sources; citation parsing and validation; source chips that open the note.
- Context inspector (included, dropped, reasons, tokens).
- Fixture vault and mock-runtime tests for selection, budget, freshness and citations.
- Right panel AI automatically uses the context.

Out of scope: memory, private flag enforcement (Phase 9 has privacy; a basic filter may exist here only if memory privacy is included in Phase 9 — plan: private exclusion lands in Phase 9), embeddings.

Files: `src-tauri/src/context/**`, `src-tauri/src/index/chunker.rs`, `commands/context.rs`, `db/repositories/sources.rs`, `src/features/context/**`, tests and fixtures.

Risks: prompt quality varies by model; token estimate inaccuracy; budget bugs; latency.

Acceptance:
- Fixture tests pass: active note, project, due tasks, linked notes, recent notes, conversation history included; private exclusion tested in Phase 9.
- Context build <= 300 ms p95 on 2,000 notes.
- In the app: answer shows source chips that open correct notes; inspector shows the same data.
- Edit + save + next question uses new text.
- `cargo test` and `pnpm build` pass.

---

## Phase 9 — Memory and privacy controls (MVP complete)

Objective: user-approved persistent memory and clear privacy controls.

Scope:
- Memory proposal cards from AI output; approve, edit, reject.
- Memory view and commands; approved memories enter context.
- Private flag on notes and projects enforced in chunking, context and citations. Private badge in UI.
- Privacy settings page: clear conversations, clear memories, clear chunks; explain data flows.
- Tests for approval gating, deletion effect, private exclusion.

Out of scope: embeddings, graph, whiteboard, audio.

Files: `db/repositories/memories.rs`, `commands/memory.rs`, `src/features/memory/**`, privacy updates in context and index code, settings privacy page, tests.

Risks: proposal parsing conflicts with normal text; privacy leaks through links or summaries.

Acceptance:
- Tests pass: no memory before approval; delete removes from context; private note never in context, chunks or citations; private note still in local search.
- MVP product acceptance criteria in PRD section 10 are checked and reported.
- `cargo test` and `pnpm build` pass.

**MVP ends here. Explicit approval is needed to start Phase 10.**

---

## Phase 10 — Embeddings and hybrid retrieval (P1)

Objective: semantic related notes and hybrid search.

Scope: embedding support in the adapter, `sqlite-vec` integration (pinned), background embed queue, hybrid FTS + vector with RRF, Related panel, rebuild embeddings, tests with a fake embedder. FTS-only mode when no embedding model exists.

Risks: sqlite-vec pre-1.0; embedding latency; model dimension changes; memory use.
Files: `index/vectors.rs`, `index/embed_queue.rs`, `index/fusion.rs`, migrations, settings.
Acceptance: tests with fake embedder pass; hybrid finds fixture notes FTS misses; rebuild works; `cargo test` and `pnpm build` pass.

## Phase 11 — Knowledge graph (P1)

Scope: React Flow graph view, local graph in right panel, filters, performance guard.
Files: `commands/graph.rs`, `src/features/graph/**`.
Acceptance: graph matches links; 2,000 nodes in <= 2 s; click opens the correct note; tests pass.

## Phase 12 — Whiteboard (P1)

Scope: Excalidraw (if approved), scene files in the vault, list and manage, persistence, atomic save. Text indexing is a separate item if approved.
Files: `src/features/whiteboard/**`, `commands/whiteboard.rs`, `db/repositories/whiteboards.rs`.
Acceptance: create, edit, reopen and delete scene; file persists across restart; tests pass.

## Phase 13 — Audio capture and transcription (P1)

Scope: microphone recorder, local transcription sidecar, transcript notes, AI summary with task proposals (approved by user), audio in index. System audio capture is deferred.
Files: `src-tauri/src/audio/**`, `commands/audio.rs`, `src/features/audio/**`.
Acceptance: offline record + transcribe on a short clip; transcript searchable and in context; no task created without approval; tests pass.

## Phase 14 — Packaging, backup and polish (P1)

Scope: onboarding wizard, macOS app bundle, backup/restore zip, structured data export (tasks, events, memories, conversations), diagnostics, accessibility pass, final QA checklist.
Acceptance: installed bundle launches; onboarding <= 2 minutes to first note; export contains readable files; final MVP + P1 acceptance report.

## Post-roadmap backlog (P2)

Cloud sync, collaboration, mobile apps, plugin API, external calendar sync, web clipper, email/meeting integrations, OCR and PDF, remote AI providers, templates, publishing, multi-window, multi-vault, card boards, task checkbox sync.
