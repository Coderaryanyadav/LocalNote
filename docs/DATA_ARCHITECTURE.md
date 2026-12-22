# LocalNote — Data Architecture (`DATA_ARCHITECTURE.md`)

## Storage Ownership
| Data Type | Authoritative Store | Notes |
| --- | --- | --- |
| Workspaces, folders, projects | SQLite (`<app_data_dir>/localnote.sqlite`) | WAL mode, `foreign_keys = ON` |
| Document metadata, privacy, starred | SQLite (`documents` table) | Indexed by workspace/folder/project |
| Markdown document contents | Local filesystem (workspace root) | Atomic UTF-8 write via `fs_ops::atomic_write` |
| Tasks & calendar events | SQLite (`tasks`, `calendar_events`) | Migration `002_productivity` |
| App settings (UI theme, panel widths) | `localStorage` + SQLite `settings` | Browser preview uses `localStorage` |

## Runtime Boundary
- **Desktop (`isDesktopRuntime() === true`):** Calls Rust commands via `@tauri-apps/api/core` (`src/lib/backend.ts`). Never simulates successful writes; rolls back optimistic UI state and surfaces real errors on IPC failure.
- **Browser Preview (`isDesktopRuntime() === false`):** Uses isolated sample fixtures (`src/data/sample.ts`, `src/data/sampleScreens.ts`) and explicitly labels actions as preview state.

## Connected IPC Commands (15 total)
`health_check`, `db_info`, `db_integrity_check`, `list_workspaces`, `create_workspace`, `create_document`, `read_document`, `update_document`, `delete_document`, `check_sync_status`, `list_tasks`, `create_task`, `toggle_task`, `list_events`, `create_event`.
