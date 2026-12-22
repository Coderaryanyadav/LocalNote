# PROJECT_PROGRESS

Last updated: 2026-12-22.

## Current status

- **All 14 Frontend Screens Implemented & Integrated:** Cohesive **Ink & Paper** design system (`src/styles/tokens.css` + `src/styles/screens.css`) with zero new npm dependencies.
- **Navigation & Shared State Complete:** Every icon on `Rail.tsx` navigates to a working screen, `⌘K` opens Global Semantic Search, `⌘\` toggles Explorer, `⌘J` toggles AI Panel, `Esc` dismisses overlays/modals.
- **Build Verified:** `npm run build` (`tsc --noEmit && vite build`) passed cleanly (185ms, `dist/assets/index-DcefV5hI.css` 61.14 kB, `dist/assets/index-CHBz1Rvh.js` 326.10 kB).
- **Backend / AI Runtime:** Not yet connected (all mutations operate on isolated frontend sample data in `src/data/sample.ts` and `src/data/sampleScreens.ts`).

## Screen status (14/14 built)

| # | Screen | Component | Status |
| --- | --- | --- | --- |
| 01 | Home & Daily Briefing | `src/components/screens/HomeScreen.tsx` | BUILT & WIRED |
| 02 | Workspace Editor | `src/components/Editor.tsx` (+ `Explorer`, `AiPanel`) | BUILT & WIRED |
| 03 | Projects & Knowledge Management | `src/components/screens/ProjectsScreen.tsx` | BUILT & WIRED |
| 04 | Tasks & Calendar | `src/components/screens/TasksCalendarScreen.tsx` | BUILT & WIRED |
| 05 | Whiteboard | `src/components/screens/WhiteboardScreen.tsx` | BUILT & WIRED |
| 06 | Knowledge Graph | `src/components/screens/KnowledgeGraphScreen.tsx` | BUILT & WIRED |
| 07 | AI Lab & Model Manager | `src/components/screens/AILabScreen.tsx` | BUILT & WIRED |
| 08 | Settings & Privacy | `src/components/screens/SettingsScreen.tsx` | BUILT & WIRED |
| 09 | Audio Workspace | `src/components/screens/AudioWorkspaceScreen.tsx` | BUILT & WIRED |
| 10 | Flashcards & FSRS Review | `src/components/screens/FlashcardsScreen.tsx` | BUILT & WIRED |
| 11 | Global Semantic Search (`⌘K`) | `src/components/screens/SemanticSearchModal.tsx` | BUILT & WIRED |
| 12 | Version History & Diff | `src/components/screens/VersionHistoryScreen.tsx` | BUILT & WIRED |
| 13 | Context Inspector | `src/components/screens/ContextInspectorScreen.tsx` | BUILT & WIRED |
| 14 | Study Workspace | `src/components/screens/StudyWorkspaceScreen.tsx` | BUILT & WIRED |

## Phase 5 — Backend Foundation (Complete)

- **Rust crate scaffolded:** `src-tauri/Cargo.toml`, `tauri.conf.json`, `src/lib.rs`, `src/main.rs`
- **SQLite + Migrations:** `src-tauri/src/db.rs` (WAL mode, `foreign_keys=ON`, versioned `schema_migrations`, parameterized CRUD, transactional batch insert)
- **Structured Errors:** `src-tauri/src/error.rs` (`AppError` + serializable `ErrorPayload`)
- **Safe Filesystem:** `src-tauri/src/fs_ops.rs` (path traversal protection + atomic write via temp file + rename)
- **Documentation:** `docs/DATABASE_SCHEMA.md`
- **Tests:** `cd src-tauri && cargo test` → **5 passed, 0 failed** (0.01s)

## Phase 6 — Workspace & Document Services (Complete)

- **Service layer:** `src-tauri/src/services.rs` (`WorkspaceService`, `SyncStatus`)
- **Markdown-authoritative storage:** Atomic UTF-8 writes, Unicode preservation, external edit detection (`InSync` / `ExternallyModified` / `MissingOnDisk`)
- **Tests:** `cd src-tauri && cargo test` → **7 passed, 0 failed** (0.02s)

## Tauri 2 Desktop Runtime Integration (Complete)

- **Installed:** `@tauri-apps/api@2.13.0`, `@tauri-apps/cli@2.13.1`, `tauri = "2.13.1"`, `tauri-build = "2.8.1"`
- **Configured:** `src-tauri/build.rs`, `src-tauri/capabilities/default.json` (least-privilege `core:default`), `src-tauri/tauri.conf.json`, `src-tauri/icons/icon.png`
- **Registered IPC commands (`src-tauri/src/commands.rs`):** `health_check`, `db_info`, `list_workspaces`, `create_workspace`, `create_document`, `read_document`, `update_document`, `delete_document`, `check_sync_status`
- **Frontend bridge:** `src/lib/backend.ts` uses `@tauri-apps/api/core` `invoke` inside Tauri and throws `BackendUnavailableError` in browser preview mode.
- **Verification:** `npm run typecheck` (0 errors), `npm run build` (244ms), `cd src-tauri && cargo test` (**9 passed; 0 failed**, 0 warnings).

## Senior Pre-Launch Audit & P0/P1 Remediation (2026-12-22)

- **P0 Fixed — Auto-versioning & recoverable deletion wired:** `WorkspaceService::create_document` / `update_document` now record deduplicated revisions in `document_revisions`, and `delete_document` snapshots content into `deleted_documents` (verified by regression test in `services.rs`).
- **P0 Fixed — First-launch default workspace & inbox:** `src-tauri/src/main.rs` auto-creates workspace `"studio"` (`<app_data_dir>/workspaces/studio`) and folder `"inbox"` when SQLite is empty so foreign keys succeed on first note/task creation.
- **P0 Fixed — Ancestor symlink escape protection:** `fs_ops::resolve_safe_path` now walks up to the nearest existing ancestor directory and verifies `canonicalize(ancestor).starts_with(canonicalize(vault_root))`.
- **P1 Fixed — SQLite `busy_timeout = 5000`:** Added to `Database::init_conn`.
- **P1 Fixed — Authorized workspace scoping for import:** `import_markdown_folder` IPC now takes `workspace_id` and resolves its authorized root from SQLite instead of accepting an arbitrary `vault_root` path.
- **P1 Fixed — Full live desktop startup load:** Added `list_folders`, `create_folder`, `list_projects`, `create_project`, `list_documents` IPC (now **24 total Tauri v2 commands**). `src/App.tsx` loads live `folders`, `docs` (with real `.md` contents), `tasks`, and `events` on desktop startup, and persists `createFolder`, `createDoc`, `changeDoc`, `addTask`, and `toggleTask`.
- **Verified Checks:** `npm run typecheck` (0 errors), `npm run build` (2.34s), `cd src-tauri && cargo test` (**13 passed; 0 failed; 0 warnings**).

## Release Recommendation

`CONDITIONALLY READY` — Core desktop persistence, versioning, recoverable deletion, security checks, and 24 IPC commands are implemented and passing automated checks. Remaining non-build items: live macOS window QA (`npm run tauri dev`), live Ollama/LM Studio inference test, Apple Developer signing/notarization, and attachment/whisper.cpp modules.
