<div align="center">

# LocalNote

**Local-first AI knowledge & study workspace built with Tauri v2, React 19, TypeScript, and Rust/SQLite.**

[![CI](https://github.com/Coderaryanyadav/LocalNote/actions/workflows/ci.yml/badge.svg)](https://github.com/Coderaryanyadav/LocalNote/actions/workflows/ci.yml)
[![Tauri v2](https://img.shields.io/badge/Tauri-v2-0b6e63?logo=tauri&logoColor=white)](https://tauri.app/)
[![React 19](https://img.shields.io/badge/React-19-1d1c19?logo=react&logoColor=61dafb)](https://react.dev/)
[![Rust](https://img.shields.io/badge/Rust-SQLite-a34f30?logo=rust&logoColor=white)](https://www.rust-lang.org/)

</div>

---

## Screenshots

| Light Theme (Ink & Paper) | Dark Theme |
| :---: | :---: |
| ![LocalNote Light Theme](docs/screenshots/workspace-light.png) | ![LocalNote Dark Theme](docs/screenshots/workspace-dark.png) |

---

## Features

- **14 Integrated Screens:** Home & Daily Briefing, Workspace Editor, Study Workspace (4-pane PDF + Notes/Whiteboard + YouTube + Local AI), Projects, Tasks & Calendar, Whiteboard (connectors + JSON export), Knowledge Graph, AI Lab, Context Inspector, Flashcards (FSRS), Audio Workspace, Global Search (`⌘K`), Version History & Diff, and Settings & Privacy.
- **Local-First Persistence:** Markdown files on disk are authoritative; SQLite (`schema v3`, WAL mode, `foreign_keys = ON`, `busy_timeout = 5000`) manages workspaces, folders, projects, tasks, calendar events, document revisions, and recoverable deletions.
- **Real Local AI (Zero Cloud):** Auto-detects running **LM Studio** (`http://127.0.0.1:1234`) or **Ollama** (`http://127.0.0.1:11434`). Strictly blocks non-loopback endpoints and excludes private notes from AI context.
- **Safety & Integrity:** Atomic file writes, canonical symlink escape protection, path-traversal blocking, automatic deduplicated document revisions, recoverable deletion snapshots, and live `VACUUM INTO` SQLite backups.

---

## Quick Start (Development)

```bash
# Install dependencies
pnpm install

# Run the native desktop app (React + Tauri v2 + SQLite)
npm run tauri dev

# Typecheck & build frontend
npm run typecheck && npm run build

# Run Rust backend & SQLite test suite
cd src-tauri && cargo test
```

## Automated Releases (macOS `.dmg` & Windows `.exe`)

Push a semantic version tag to trigger the GitHub Actions release workflow:

```bash
git tag v0.1.0
git push origin v0.1.0
```

[`.github/workflows/release.yml`](.github/workflows/release.yml) automatically builds and uploads:
- **macOS (Apple Silicon):** `.dmg` / `.app`
- **Windows:** `.exe` / `.msi`

---

## Documentation

- [Database Schema](docs/DATABASE_SCHEMA.md)
- [Data Architecture](docs/DATA_ARCHITECTURE.md)
- [Threat Model & Security](docs/THREAT_MODEL.md)
- [Performance Baseline](docs/PERFORMANCE_BASELINE.md)
- [Verification Report](docs/VERIFICATION_REPORT.md)
- [Project Progress](PROJECT_PROGRESS.md)
