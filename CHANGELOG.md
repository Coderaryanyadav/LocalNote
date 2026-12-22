# Changelog

All notable changes to LocalNote are documented in this file.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/).

## [1.0.0] - Unreleased (prepared)

### Added
- **Focused 6-view Study Workspace:** Home, Workspace Editor, Study Workspace, Flashcards, Tasks & Calendar, and Settings (housing General & Vault, AI Lab, and Context Inspector).
- **Study Workspace (4-pane drag & drop + resize):** PDF viewer with vault PDF dropdown (`blob:` CSP enabled), YouTube lecture player with clickable `[MM:SS]` timestamp notes, SQLite-synced Study Notes + Scratchpad tab, built-in `25/5` / `50/10` Pomodoro timer with per-subject logged minutes, and local AI Agent pane.
- **Subject-scoped study sessions:** Switch subjects from vault folders to save/restore YouTube URL, notes, scratchpad, and Pomodoro time.
- **SQLite FSRS Flashcards:** Real `Again / Hard / Good / Easy` interval and due-date scheduling persisted in SQLite, plus 1-click `+ Card` creation from selected text in both the Editor and Study Notes.
- **Inline Voice Notes:** Record voice directly inside the Markdown Editor toolbar with live Web Speech API transcription when supported and inline `<audio controls>` playback fallback.
- **Obsidian-style vault & wikilinks:** Open any local folder as a vault, real-time filesystem watcher (`notify`), `[[` autocomplete popup, clickable broken-link note creation, live backlinks, and color-coded multi-format file indexing (`.md`, `.pdf`, `.xlsx`, `.pptx`, `.csv`, images, etc.).
- **Streaming Local AI + Stop button:** Token-by-token streaming for LM Studio (SSE) and Ollama (NDJSON) with `AbortController` cancelation and Rust loopback proxy fallback.
- **Office & PDF Studio (lazy-loaded):** View/edit `.xlsx`/`.csv`, `.pptx`, and `.pdf` files locally with `DocumentStudioScreen` code-split into its own chunk.
- **Unified Tasks & Calendar:** Day/Week/Month/Agenda views with drag-and-drop scheduling, filters, mini calendar, keyboard navigation, and customizable iOS-style edit-mode sidebar persisted in SQLite (Migration `004`).
- **Privacy & Context Controls:** Front-and-center `Private` / `AI Shared` lock toggle in the Editor header; Context Inspector overrides wired directly into `sendMessage` with private notes locked.

### Changed
- Merged Study Workspace pane headers into a single compact `32px` drag/action row per pane.
- Collapsed redundant AI offline banners into a single compact status row with `Load model` and green `● Ready` indicator.
- Hidden Workspace-only TopBar controls (Explorer toggle, layout preset menu, AI panel toggle) outside the Workspace Editor.
- Renamed `src/data/sample.ts` → `src/types/models.ts`, `src/data/sampleScreens.ts` → `src/types/screens.ts`, and `LegalTaskCategory` → `TaskCategory`.
- Code-split `DocumentStudioScreen`, reducing main bundle from `1,394 kB` to `445 kB`.

### Removed
- Removed all `SAMPLE_*` data arrays and mock fallbacks from production code.
- Removed redundant standalone screens: Projects, Audio Workspace, Whiteboard, Knowledge Graph, and Version History (backend SQLite revision snapshots remain active).
- Removed untracked `localnote_code.txt`.

### Fixed
- Scoped vault indexer IDs to `{workspace_id}:{rel_path}` to fix `UNIQUE constraint failed: folders.id` across multiple vaults.
- Fixed `Open folder failed: [object Object]` by unwrapping Tauri `ErrorPayload`.
- Fixed SQLite `PRAGMA journal_mode = WAL` initialization and `document_revisions` safety.
- Fixed `AiPanel` crash when no local model is running (`models = []`).
- Fixed `StudyWorkspaceScreen` vault PDF reading (`[meta, bytes]` tuple destructuring).

## [0.1.0] - 2026-12-22
- Initial Tauri v2 + React 19 + Rust/SQLite desktop application commit.
