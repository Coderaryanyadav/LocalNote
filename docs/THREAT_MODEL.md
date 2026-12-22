# LocalNote — Threat Model (`THREAT_MODEL.md`)

Date: 2026-12-22

| Threat | Likelihood | Impact | Current Mitigation | Status |
| --- | --- | --- | --- | --- |
| Path traversal (`../`, absolute paths) | Medium | High | `fs_ops::resolve_safe_path` rejects `ParentDir`, `RootDir`, `Prefix` | Mitigated & tested |
| SQL injection | Low | Critical | All queries in `db.rs`, `productivity.rs`, `versioning.rs` are parameterized | Mitigated & tested |
| Cloud data exfiltration via AI endpoint | Low | High | `validateLocalEndpoint` in `src/lib/aiProvider.ts` allows only `127.0.0.1`, `localhost`, `::1`; CSP mirrors this | Mitigated |
| Private note leakage to AI context | Medium | High | `ContextEngine::assemble` & `App.tsx::sendMessage` exclude `is_private = true` documents | Mitigated & tested |
| Cross-workspace / cross-project context leakage | Medium | High | `ContextEngine::assemble` filters strictly by `workspace_id` and `active_project_id` | Mitigated & tested |
| Silent destructive AI edits | Medium | High | `ActionSafetyQueue` requires explicit `approve()`, snapshots `before_content`, supports `undo()` + `audit_log` | Tested in Rust (UI wiring pending) |
| Overly broad Tauri permissions | Low | High | `capabilities/default.json` grants only `core:default` (no unrestricted FS or shell plugin) | Mitigated |
| Partial/corrupted file write on crash | Medium | High | `fs_ops::atomic_write` writes temp file, `sync_all()`, then atomic rename | Mitigated & tested |
| Database corruption / broken backup | Low | High | WAL mode, `foreign_keys = ON`, `VACUUM INTO` snapshot, `db_integrity_check` IPC | Mitigated & tested |
| Prompt injection via untrusted document text | High | Medium | AI has zero tool-execution access to FS/DB; retrieved text treated as data only | Partially mitigated |
| Symlink escape inside vault root | Low | Medium | Lexical path check implemented; canonical symlink resolution on write pending | Open risk |
