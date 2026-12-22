<div align="center">

<!-- HERO BANNER / LOGO PLACEHOLDER: Replace with your exported banner or SVG logo (e.g. docs/screenshots/hero-banner.png) -->
<h1>LocalNote</h1>

**Local-first study workspace & AI note-taking desktop app built with Tauri v2, React 19, TypeScript, and Rust/SQLite.**

[![CI](https://github.com/Coderaryanyadav/LocalNote/actions/workflows/ci.yml/badge.svg)](https://github.com/Coderaryanyadav/LocalNote/actions/workflows/ci.yml)
[![Tauri v2](https://img.shields.io/badge/Tauri-v2-0b6e63?logo=tauri&logoColor=white)](https://tauri.app/)
[![React 19](https://img.shields.io/badge/React-19-1d1c19?logo=react&logoColor=61dafb)](https://react.dev/)
[![Rust](https://img.shields.io/badge/Rust-SQLite-a34f30?logo=rust&logoColor=white)](https://www.rust-lang.org/)
[![Platform](https://img.shields.io/badge/Platform-macOS%20%7C%20Windows-4a4842)](#installation)
[![License: MIT](https://img.shields.io/badge/License-MIT-0b6e63)](LICENSE)

*Plain Markdown files on your disk. Local-only SQLite index. Zero cloud AI.*

</div>

---

## Quick Start (< 60 seconds)

```bash
git clone https://github.com/Coderaryanyadav/LocalNote.git
cd LocalNote
pnpm install
pnpm run tauri dev
```

*(Just want to preview the UI in a browser without Rust? Run `pnpm run dev` and open `http://127.0.0.1:5173`.)*

---

## Screenshots & Demo

| Light Theme (Ink & Paper) | Dark Theme |
| :---: | :---: |
| ![LocalNote Light Theme](docs/screenshots/workspace-light.png) | ![LocalNote Dark Theme](docs/screenshots/workspace-dark.png) |

<!-- DEMO VIDEO PLACEHOLDER: Replace the src URL below with a GitHub-hosted MP4 or committed docs/screenshots/demo.mp4 -->
> **Demo video:** *Placeholder — drop a short screen recording (`docs/screenshots/demo.mp4`) here using a `<video>` tag or GitHub drag-and-drop MP4 upload.*

---

## What Is LocalNote?

LocalNote is a calm, offline-first desktop app for students and solo learners who want **notes, PDF textbooks, YouTube lectures, flashcards, schedules, and a local AI assistant** in one fast, private workspace—without accounts, subscriptions, or sending notes to the cloud.

Your notes stay ordinary `.md` files inside any local folder you choose (compatible with Obsidian-style folders and `[[Wikilinks]]`).

---

## Features

| Category | What's Included |
| :--- | :--- |
| **Writing & Knowledge** | **Home (`⌘1`):** Daily briefing KPIs, 7-day schedule chart, quick actions, and recent notes.<br>**Workspace Editor (`⌘2`):** Two-way disk-synced Markdown & nested folders (`notify` watcher), `[[Wikilinks]]` autocomplete + Backlinks, inline **`Voice`** recording (Web Speech API where supported, with audio playback fallback), **`Private` / `AI Shared`** lock toggle, 1-click **`+ Card`** flashcard creation, and a lazy-loaded **PDF / Excel / PPTX Studio** tab.<br>**Global Search (`⌘K`):** Fast keyboard-navigable search across notes and tasks. |
| **Study & Active Recall** | **Study Workspace (`⌘3`):** Resizable 4-pane drag-and-drop layout (**PDF · Video · Notes/Scratchpad · AI Agent**) with compact `32px` headers, vault PDF picker (`blob:` CSP), YouTube player with clickable **`[MM:SS]`** timestamp notes, **`25/5` / `50/10` Pomodoro timer**, and subject-scoped sessions.<br>**Flashcards (`⌘4`):** FSRS-style spaced repetition (`Again / Hard / Good / Easy` intervals + due dates) persisted in SQLite and linked to source notes. |
| **Planning & Settings** | **Tasks & Calendar (`⌘5`):** Unified Day / Week / Month / Agenda views with drag-and-drop rescheduling, mini calendar, filters, keyboard navigation, and customizable sidebar widgets.<br>**Settings (`⌘,`):** Theme, vault folder picker, SQLite backups, **AI Lab** (hardware tier recommendations & diagnostics), and **Context Inspector** (per-source inclusion overrides wired directly into prompts). |
| **Local-Only AI** | **LM Studio & Ollama:** Auto-detects `127.0.0.1:1234` and `127.0.0.1:11434`. Never calls cloud APIs.<br>**Streaming & Safety:** Token-by-token streaming with a **Stop** button, multi-turn chat memory, *offline vs. no model loaded* diagnostics, and safe note-edit tags (`<note_append>`, `<note_find_replace>`, `<note_replace>`) with 1-click **Undo**. |

---

## Architecture

```mermaid
flowchart LR
  UI["React 19 + TS<br/>6-View Workspace"] -->|"Tauri IPC"| Core["Rust Backend<br/>commands · services"]
  Core --> DB[("SQLite WAL<br/>localnote.sqlite")]
  Core <-->|"atomic write & notify"| Vault[("Local Vault<br/>.md · .pdf · .xlsx · .pptx")]
  UI -->|"SSE / NDJSON<br/>loopback only"| LLM["LM Studio (:1234)<br/>Ollama (:11434)"]
  UI -.->|"CORS fallback"| Core
```

Detailed editable diagrams live in [`docs/diagrams/`](docs/diagrams/):
- [`system-architecture.mmd`](docs/diagrams/system-architecture.mmd)
- [`data-flow.mmd`](docs/diagrams/data-flow.mmd)
- [`database-er.mmd`](docs/diagrams/database-er.mmd)
- [`release-pipeline.mmd`](docs/diagrams/release-pipeline.mmd)

---

## Installation

### Prebuilt Installers
Download installers from [GitHub Releases](https://github.com/Coderaryanyadav/LocalNote/releases):
- **macOS (Apple Silicon):** `.dmg`
- **Windows (x64):** `.exe` / `.msi`

> **Unsigned builds:** Current releases are unsigned. On macOS, right-click `LocalNote.app` → **Open** on first launch. Verify downloads against `SHA256SUMS-*.txt` when attached.

### Build from Source
**Prerequisites:** Node.js 22+, pnpm 10+, Rust stable (`rustup`), plus Xcode Command Line Tools (macOS) or WebView2 & C++ Build Tools (Windows).

```bash
git clone https://github.com/Coderaryanyadav/LocalNote.git
cd LocalNote
pnpm install
pnpm run tauri build
```

---

## Developer Commands

Verified against [`package.json`](package.json):

```bash
pnpm run dev                 # Vite browser preview (http://127.0.0.1:5173)
pnpm run typecheck           # TypeScript strict check (tsc --noEmit)
pnpm run build               # Typecheck + production Vite bundle
pnpm run preview             # Preview built dist/ (http://127.0.0.1:4174)
pnpm run tauri dev           # Launch native Tauri v2 desktop app
pnpm run tauri build         # Build production installers locally
cd src-tauri && cargo test   # Run 15 Rust backend & SQLite unit tests
```

---

## Project Structure

```text
LocalNote/
├── src/
│   ├── components/          # Rail, TopBar, Explorer, Editor, AiPanel, StatusBar,
│   │   │                    # IconPicker, MarkdownPreview, ResizeHandle, Tooltip
│   │   └── screens/         # Home, StudyWorkspace, Flashcards, TasksCalendar, Settings,
│   │                        # AILab, ContextInspector, DocumentStudio (lazy), SemanticSearchModal
│   ├── hooks/               # useTasks, useCalendarLayout
│   ├── lib/                 # backend.ts (IPC), aiProvider.ts (streaming), hooks.ts, format.ts
│   ├── styles/              # tokens.css, app.css, calendar.css, screens.css
│   └── types/               # models.ts, screens.ts (pure TypeScript domain types)
├── src-tauri/
│   ├── src/                 # commands, db, error, fs_ops, importer, lib, main, obsidian_compat,
│   │                        # productivity, services, vault_indexer, versioning, watcher,
│   │                        # action_queue, context_engine, search_graph
│   └── tauri.conf.json      # Tauri v2 config & strict loopback/blob CSP
├── docs/                    # Architecture, DB schema, threat model, diagrams, screenshots
└── .github/                 # CI & Release workflows, PR & issue templates
```

---

## Security & Privacy

- All AI calls are restricted to **loopback hosts only** (`127.0.0.1`, `localhost`, `::1`).
- Notes marked **Private** are excluded from AI context retrieval and locked in the Context Inspector.
- Filesystem operations use canonical path validation (`resolve_safe_path`) and atomic writes (`atomic_write`).
- See [SECURITY.md](SECURITY.md) and [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md) for boundaries and vulnerability reporting.

---

## Roadmap & Known Limitations

- **Done:** Focused 6-view Study Workspace, SQLite FSRS flashcards, streaming local AI with Stop button, vault PDF picker, YouTube timestamp notes, Pomodoro timer, `[[` wikilink autocomplete, inline Voice notes, two-click inline delete, dynamic live vault watcher, lazy-loaded Office/PDF Studio, zero sample data in production paths.
- **Planned / Not yet complete:**
  - Automated E2E desktop tests for restart persistence inside WKWebView / WebView2.
  - Local Whisper offline fallback for voice transcription on runtimes without Web Speech API.
  - Apple Developer ID code signing & notarization (current releases are unsigned).

---

## Contributing & Support

- [CONTRIBUTING.md](CONTRIBUTING.md) · [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) · [SUPPORT.md](SUPPORT.md) · [CHANGELOG.md](CHANGELOG.md)
