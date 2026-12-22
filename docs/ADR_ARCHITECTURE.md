# ADR-001: Modular Monolith Local-First Architecture

**Status:** Accepted  
**Date:** 2026-12-22

## Context
LocalNote is a local-first desktop note-taking, study, and task workspace built for speed, offline reliability, and privacy (with optional local Ollama / LM Studio inference).

## Decision
Keep a **single modular monolith** desktop architecture:
- **Shell:** Tauri v2 (macOS WKWebView, tiny binary footprint, strict CSP).
- **Backend (`src-tauri/src/`):** Rust library (`localnote-backend`) with focused modules (`db`, `services`, `fs_ops`, `vault_indexer`, `watcher`, `productivity`, `versioning`, `context_engine`, `search_graph`, `action_queue`, `importer`, `obsidian_compat`).
- **Storage:** Plain Markdown files on disk as the authoritative content source + SQLite (WAL mode, foreign keys ON, idempotent migrations v1–v4) for metadata, tasks, projects, revisions, and settings.
- **Frontend (`src/`):** React 19 + TypeScript + Vite 8 + CSS design tokens (`Ink & Paper`).

## Alternatives Considered
- **Microservices / separate local HTTP daemon:** Rejected — unnecessary process lifecycle, IPC latency, and port management for a single-user local app.
- **Electron:** Rejected — 10x larger memory/bundle footprint compared to Tauri v2.
- **Browser-only `localStorage`:** Rejected — no real filesystem vault sync, poor durability, no SQLite integrity checks.

## Key Performance & Integrity Fixes
- **N+1 eliminated in `vault_indexer.rs`:** Load `folders` and `documents` once per scan instead of per subdirectory; match folders case-insensitively by `(parent_id, lowercase name)` to prevent duplicate `Inbox`/`inbox` rows on macOS.
- **Preserve user metadata on re-index:** Existing `id`, `title`, `is_private`, `starred`, and `project_id` survive vault re-scans.
- **Strict error visibility:** Removed silent `.catch(() => [])` swallows in `App.tsx` startup loading so real database errors surface clearly.
