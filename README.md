<div align="center">

# LocalNote

**Local-first study workspace & AI note-taking desktop app built with Tauri v2, React 19, TypeScript, and Rust/SQLite.**

[![CI](https://github.com/Coderaryanyadav/LocalNote/actions/workflows/ci.yml/badge.svg)](https://github.com/Coderaryanyadav/LocalNote/actions/workflows/ci.yml)
[![Tauri v2](https://img.shields.io/badge/Tauri-v2-0b6e63?logo=tauri&logoColor=white)](https://tauri.app/)
[![React 19](https://img.shields.io/badge/React-19-1d1c19?logo=react&logoColor=61dafb)](https://react.dev/)
[![Rust](https://img.shields.io/badge/Rust-SQLite-a34f30?logo=rust&logoColor=white)](https://www.rust-lang.org/)
[![Platform](https://img.shields.io/badge/Platform-macOS%20%7C%20Windows-4a4842)](#installation)

*Plain Markdown files on your disk. Local-only SQLite index. Zero cloud AI.*

</div>

---

## What is LocalNote?

LocalNote is a calm, local-first desktop app designed for students and solo learners who want their **notes, PDF textbooks, YouTube lectures, flashcards, schedule, and local AI assistant** in one fast, private workspace—without accounts, subscriptions, or sending notes to the cloud.

Your notes remain ordinary `.md` files inside any folder you choose (compatible with Obsidian-style folders and `[[Wikilinks]]`).

---

## Screenshots

| Light Theme (Ink & Paper) | Dark Theme |
| :---: | :---: |
| ![LocalNote Light Theme](docs/screenshots/workspace-light.png) | ![LocalNote Dark Theme](docs/screenshots/workspace-dark.png) |

---

## Features (6 Focused Core Views)

- **Home & Daily Briefing (`⌘1`):** At-a-glance KPIs (overdue, due today, notes in vault, flashcards due), 7-day schedule chart, priority breakdown, quick actions, and recent notes.
- **Workspace Editor (`⌘2`):**
  - Ordinary Markdown files & nested folders synced two-way with disk (`notify` watcher).
  - Obsidian-style `[[Wikilinks]]` with live autocomplete popup, broken-link note creation, and Backlinks panel.
  - Inline **`Voice`** recording inside the editor toolbar with live Web Speech API transcription (when supported by the runtime) and inline audio playback fallback.
  - Front-and-center **`Private` / `AI Shared`** lock toggle and 1-click **`+ Card`** flashcard creation.
  - Lazy-loaded **PDF / Excel / PPTX Studio** tab to view and edit `.pdf`, `.xlsx`, `.csv`, and `.pptx` files locally.
- **Study Workspace (`⌘3`):**
  - Resizable, drag-and-drop 4-pane layout (**PDF · Video · Notes/Scratchpad · AI Agent**) with compact `32px` pane headers.
  - Vault PDF picker dropdown (renders local PDFs via `blob:` CSP).
  - YouTube lecture player with clickable **`[MM:SS]`** timestamp notes that seek the player.
  - Built-in **`25/5` / `50/10` Pomodoro timer** with per-subject logged focus minutes saved in SQLite.
  - Subject-scoped study sessions tied to vault folders.
- **Flashcards & FSRS Review (`⌘4`):** Spaced-repetition queue (`Again / Hard / Good / Easy` interval and due-date scheduling) persisted in SQLite and linked to source notes.
- **Tasks & Calendar (`⌘5`):** Unified Day / Week / Month / Agenda calendar with drag-and-drop rescheduling, mini calendar, filters, keyboard navigation, and customizable sidebar widgets.
- **Settings (`⌘,`):** Theme, local vault folder picker, SQLite backups, **AI Lab** (hardware tier recommendations & runtime diagnostics), and **Context Inspector** (per-source inclusion overrides wired directly into AI prompts, with private notes locked).
- **Local AI (Zero Cloud):**
  - Auto-detects **LM Studio** (`http://127.0.0.1:1234`) and **Ollama** (`http://127.0.0.1:11434`).
  - Token-by-token streaming responses with a **Stop** button and multi-turn conversation memory.
  - Strict loopback-only enforcement; distinguishes *server offline* vs *server running, no model loaded*.
  - Safe note editing tags (`<note_append>`, `<note_find_replace>`, `<note_replace>`) with 1-click **Undo AI edit**.
- **Global Search (`⌘K`):** Fast keyboard-navigable search across notes and tasks.

---

## Architecture Overview

```mermaid
flowchart LR
  subgraph UI["React 19 + TypeScript (Vite)"]
    Rail["6-View Rail & TopBar"]
    Views["Home · Editor · Study · Flashcards · Tasks · Settings"]
    Studio["Lazy DocumentStudio (PDF/XLSX/PPTX)"]
    AI["aiProvider.ts (SSE/NDJSON streaming)"]
  end

  subgraph Tauri["Tauri v2 Rust Backend (src-tauri)"]
    Cmd["commands.rs (IPC)"]
    Svc["services.rs & vault_indexer.rs"]
    FS["fs_ops.rs & watcher.rs (notify)"]
    DB["db.rs (SQLite WAL · schema v4)"]
    Proxy["local_ai_request (loopback proxy)"]
  end

  subgraph Local["Local Machine Only"]
    Vault[("Vault Folder (.md, .pdf, .xlsx, .pptx)")]
    SQLite[("localnote.sqlite")]
    LLM["LM Studio (:1234) / Ollama (:11434)"]
  end

  Rail --> Views
  Views --> Studio
  Views --> Cmd
  AI --> LLM
  AI -.fallback.-> Proxy
  Proxy --> LLM
  Cmd --> Svc
  Svc --> FS
  Svc --> DB
  FS <--> Vault
  DB <--> SQLite
```

Additional editable Mermaid diagrams live under [`docs/diagrams/`](docs/diagrams/):
- [`system-architecture.mmd`](docs/diagrams/system-architecture.mmd)
- [`data-flow.mmd`](docs/diagrams/data-flow.mmd)
- [`database-er.mmd`](docs/diagrams/database-er.mmd)
- [`release-pipeline.mmd`](docs/diagrams/release-pipeline.mmd)

---

## Installation

### Prebuilt Installers
Download builds for your platform from [GitHub Releases](https://github.com/Coderaryanyadav/LocalNote/releases):
- **macOS (Apple Silicon):** `.dmg`
- **Windows (x64):** `.exe` / `.msi`

> **Note on unsigned builds:** If signing credentials are not configured on the release runner, macOS/Windows installers are unsigned. On macOS, right-click `LocalNote.app` → **Open** on first launch. Verify downloads against `SHA256SUMS.txt` when attached.

### Build from Source
**Prerequisites:** Node.js 22+, pnpm 10+, Rust stable toolchain (`rustup`), plus Xcode Command Line Tools (macOS) or WebView2 & C++ Build Tools (Windows).

```bash
git clone https://github.com/Coderaryanyadav/LocalNote.git
cd LocalNote
pnpm install

# Launch native desktop app in dev mode
npm run tauri dev

# Build production installers locally
npm run tauri build
```

---

## Developer Commands

```bash
npm run dev                  # Vite dev server (browser preview, 127.0.0.1:5173)
npm run typecheck            # TypeScript strict check (tsc --noEmit)
npm run build                # Typecheck + production Vite bundle (main chunk ~445 kB)
npm run tauri dev            # Run Tauri v2 desktop app
cd src-tauri && cargo test   # Run 15 Rust backend & SQLite unit tests
```

---

## Project Structure

```text
LocalNote/
├── src/
│   ├── components/          # Rail, TopBar, Explorer, Editor, AiPanel, StatusBar, Tooltip
│   │   └── screens/         # Home, StudyWorkspace, Flashcards, TasksCalendar, Settings,
│   │                        # AILab, ContextInspector, DocumentStudio (lazy), SemanticSearchModal
│   ├── hooks/               # useTasks, useCalendarLayout
│   ├── lib/                 # backend.ts (IPC), aiProvider.ts (streaming), hooks.ts, format.ts
│   ├── styles/              # tokens.css, app.css, calendar.css, screens.css
│   └── types/               # models.ts, screens.ts (pure TypeScript domain types)
├── src-tauri/
│   ├── src/                 # commands, db, services, vault_indexer, watcher, fs_ops,
│   │                        # productivity, versioning, context_engine, search_graph, action_queue
│   └── tauri.conf.json      # Tauri v2 config & strict loopback/blob CSP
├── docs/                    # Architecture, DB schema, threat model, diagrams, screenshots
└── .github/                 # CI & Release workflows, PR & issue templates
```

---

## Security & Privacy

- All AI calls are validated to allow **only loopback hosts** (`127.0.0.1`, `localhost`, `::1`).
- Notes marked **Private** are excluded from AI context retrieval and locked in the Context Inspector.
- Filesystem operations use canonical path validation (`resolve_safe_path`) and atomic writes (`atomic_write`).
- See [SECURITY.md](SECURITY.md) and [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md) for details and vulnerability reporting.

---

## Roadmap & Known Limitations

- **Done:** Focused 6-view Study Workspace, SQLite FSRS flashcards, streaming local AI with Stop button, vault PDF picker, YouTube timestamp notes, Pomodoro timer, `[[` wikilink autocomplete, inline Voice notes, lazy-loaded Office/PDF Studio, zero sample data in production paths.
- **Planned / Not yet complete:**
  - Live automated E2E desktop tests (Playwright/WebDriver) for restart persistence.
  - Local Whisper offline fallback for voice transcription on runtimes without Web Speech API.
  - Apple Developer ID code signing & notarization (requires maintainer secrets in GitHub Actions).
  - Choose and add a `LICENSE` file (pending maintainer confirmation).

---

## Contributing & Support

- [CONTRIBUTING.md](CONTRIBUTING.md) · [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) · [SUPPORT.md](SUPPORT.md) · [CHANGELOG.md](CHANGELOG.md)
