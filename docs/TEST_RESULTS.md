# LocalNote — Automated Test Results

Date: 2026-12-22

| Command | Exit Code | Result |
| --- | --- | --- |
| `node -v; pnpm -v; rustc -V; cargo -V; sqlite3 --version` | `0` | Node `v26.15.0`, pnpm `12.28.0`, rustc/cargo `1.100.1`, sqlite3 `3.53.4` |
| `npm run typecheck` | `0` | 0 TypeScript errors |
| `npm run build` | `0` | Built in `1.20s` (`index-D1uMB7gf.css` 62.17 kB, `index-nLJPT_L_.js` 340.24 kB) |
| `cd src-tauri && cargo test` | `0` | **11 passed; 0 failed; 0 ignored; 0 warnings** (`0.03s`) |

## Rust Test List (11/11 PASS)
- `action_queue::tests::propose_approve_undo_and_audit_log`
- `context_engine::tests::critical_scenarios_freshness_privacy_deletion_and_scoping`
- `search_graph::tests::search_ranking_updates_deletions_and_graph_origins`
- `db::tests::initializes_and_migrates_idempotently`
- `db::tests::crud_and_settings_work`
- `db::tests::transaction_rolls_back_on_invalid_item`
- `db::tests::persists_across_reopen`
- `db::tests::safe_fs_blocks_traversal_and_writes_atomically`
- `productivity::tests::tasks_and_calendar_crud_and_validation`
- `services::tests::markdown_crud_unicode_and_external_edit_detection`
- `services::tests::update_and_delete_document_cleanly`
