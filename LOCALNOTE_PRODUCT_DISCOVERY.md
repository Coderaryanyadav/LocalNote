# LOCALNOTE — COMPLETE PRODUCT DISCOVERY & TECHNICAL AUDIT

> **Phase 0 Deliverable (Read-Only Audit)** — No application source files were modified. No user data was altered. All statements below are derived strictly from the current repository at `/Users/aryanyadav/Desktop/PROJECTS/LocalNote` (`v1.0.0`).

---

## 0. Project Overview

- **Product:** LocalNote (`localnote` / `app.localnote.desktop`)
- **Version:** `1.0.0` (consistent across `package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`)
- **Identity:** Offline-first personal study, knowledge management, planning, and local-AI desktop workspace.
- **Target Users:** Students, solo learners, researchers, and privacy-conscious knowledge workers managing local folders/vaults (Markdown, PDF, PPTX, DOCX, XLSX, CSV, TXT, images).
- **Primary Value Proposition:** Combines an Obsidian-style local vault, multi-format document viewer/editor, YouTube-synced study workspace, Tasks & Calendar with Eisenhower To-Do matrix, Goal-First tracking (`LTM` + `CART`), and local-only AI (Ollama / LM Studio) inside a single native macOS/Windows Tauri v2 app.

---

## 1. Technical Architecture

| Layer | Technology / Crates | Actual Entry Points & Key Files |
| :--- | :--- | :--- |
| **Desktop Shell** | Tauri v2 (`tauri = "2.13.1"`) | `src-tauri/src/main.rs`, `src-tauri/tauri.conf.json` |
| **Backend Language** | Rust (`rusqlite 0.32` bundled, `notify 7`, `serde`, `serde_json`, `thiserror`) | `src-tauri/src/lib.rs`, `src-tauri/src/commands.rs`, `src-tauri/src/db.rs` |
| **File Watching** | `notify` recursive watcher | `src-tauri/src/watcher.rs` |
| **Vault Indexing** | Recursive disk-to-SQLite sync | `src-tauri/src/vault_indexer.rs` |
| **Monitoring & Goals DB** | SQLite migrations `005` & `006` | `src-tauri/src/monitoring.rs`, `src-tauri/src/goals.rs` |
| **Frontend Framework** | React 19.3.1, TypeScript 7.1.2, Vite 8.4.4, Tailwind CSS v4.3.5 | `src/main.tsx`, `src/App.tsx` |
| **UI Libraries** | `lucide-react` 1.94.0, `@openuidev/react-lang` 1.4.0, `@openuidev/react-ui` 0.20.7 | `src/components/AiPanel.tsx`, `src/components/screens/PlannerScreen.tsx` |
| **Document Engines** | `xlsx` 0.18.5, `jszip` 3.10.2, `pdf-lib` 1.17.1, `docx-preview` 0.4.1 | `src/components/DocumentViewer.tsx` (lazy-loaded) |
| **Design System** | Custom CSS tokens (Ink & Paper / Verdigris) | `src/styles/tokens.css`, `src/styles/app.css`, `docs/DESIGN-SYSTEM.md` |

```mermaid
flowchart LR
  subgraph Frontend["React 19 + TypeScript (Vite)"]
    UI["Views & Components"]
    IPC["src/lib/backend.ts (Tauri invoke)"]
    AI["src/lib/aiProvider.ts"]
  end
  subgraph Backend["Tauri v2 Rust Core"]
    CMD["commands.rs"]
    DB["db.rs (SQLite schema v6)"]
    WATCH["watcher.rs (notify)"]
    IDX["vault_indexer.rs"]
  end
  subgraph Local["User Machine (Offline)"]
    VAULT["Local Vault Folder (.md, .pdf, .pptx, .docx, .xlsx)"]
    SQLITE["localnote.sqlite"]
    LLM["Ollama (:11434) / LM Studio (:1234)"]
  end

  UI --> IPC --> CMD --> DB --> SQLITE
  CMD --> IDX --> VAULT
  WATCH --> VAULT
  WATCH -. "vault-changed" .-> UI
  AI --> LLM
```

---

## 2. Complete Screen Inventory (10 Active Surfaces + Modals)

### Core Left Rail Navigation (`88px` labeled rail, `⌘1`–`⌘5` + `⌘K` + `⌘,`)

| # | Screen / Tab | Route ID | Primary Source File | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| 1 | **Home & Daily Briefing** | `home` (`⌘1`) | `src/components/screens/HomeScreen.tsx` | Editorial daily launchpad, 7-day strip, Today's Focus, Continue Studying, 4-card At a Glance (`Goals`, `Attendance`, `Tasks`, `Lab`), Recent Notes, Revisit from Vault, and Customize visibility popover. |
| 2 | **Workspace Editor** | `workspace` (`⌘2`) | `src/components/Explorer.tsx`, `src/components/Editor.tsx`, `src/components/DocumentViewer.tsx`, `src/components/AiPanel.tsx` | 3-pane Obsidian-style vault explorer + Markdown / PDF / PPTX / DOCX / XLSX editor & viewer + right-hand AI Assistant. |
| 3 | **Study Workspace** | `study-workspace` (`⌘3`) | `src/components/screens/StudyWorkspaceScreen.tsx` | 4-pane side-by-side reader (Vault Document + YouTube Lecture + Synced Notes/Scratchpad + Local AI Agent) with Pomodoro timer and hierarchical subject dropdown (`Parent / Child`). |
| 4 | **Tasks & Calendar** | `tasks` (`⌘4`, tab 1) | `src/components/screens/TasksCalendarScreen.tsx`, `src/components/screens/EisenhowerMatrixView.tsx` | Day / Week / Month calendar grid + 2×2 color-coded Eisenhower **To-Do** matrix (`DO NOW`, `DECIDE`, `DELEGATE`, `DELETE`). |
| 5 | **AI Routine Planner** | `planner` (`⌘4`, tab 2) | `src/components/screens/PlannerScreen.tsx` | Split-pane conversational routine planner with Fixed Daily Anchors, OpenUI `<Callout>` summary banner, domain-colored draft timeline, and Apply to Workspace. |
| 6 | **Goals (LTM & CART)** | `goals` (`⌘5`, tab 1) | `src/features/goals/GoalsScreen.tsx`, `src/features/goals/GoalWizardModal.tsx` | Summary strip (Active Goals, Avg Progress, Hours Logged), Goal Hero Card (Countdown, 4-bar CART breakdown, Next Up), Rebalance Schedule, Roadmap & CART table, LTM Tracker, Reflections, inline Rename, two-click Delete (cascades to Calendar), and 4-step **New Goal Wizard**. |
| 7 | **Attendance & Time** | `monitor` (`⌘5`, tab 2) | `src/features/monitoring/MonitorScreen.tsx` | Subject attendance tracker (75% threshold + `Attend next N` alert) and 24-hour daily time block log. |
| 8 | **Lab & Systems** | `lab` (`⌘5`, tab 3) | `src/features/monitoring/LabSystemsScreen.tsx` | VM inventory (IP copy, no passwords), Troubleshooting Error Log, and 3-2-1 Backup Matrix. |
| 9 | **Settings & Privacy** | `settings` (`⌘,`, tab 1) | `src/components/screens/SettingsScreen.tsx` | Light/Dark theme, safe `font-size` scaling (`100%`/`106%`/`112%`), AI folder isolation toggle, Reset layout, note privacy toggles, and Vault management. |
| 10 | **AI Lab & Context Inspector** | `ai-lab`, `context-inspector` (`⌘,`, tabs 2–3) | `src/components/screens/AILabScreen.tsx`, `src/components/screens/ContextInspectorScreen.tsx` | Local model detection/status, hardware tier recommendations, and per-note AI context inclusion/exclusion overrides. |

### Modals, Overlays & Removed Screens
- **Vault Launcher** (`src/components/VaultLauncher.tsx`): Open existing folder, create new vault, switch/remove recent vaults.
- **Global Search (`⌘K`)**: Instant vault search modal triggered from rail, top bar, or Home.
- **New Goal Setup Wizard** (`src/features/goals/GoalWizardModal.tsx`): 4-step modal (Templates → Drag-and-drop CSV/TXT/MD or AI Syllabus → Awake hours / Fixed Blocks / Peak Focus / Rest Days / Revision Buffer → Folder & Schedule Preview).
- **Removed / Retired from UI:** Flashcards tab bar & rail icon, separate DocumentStudioScreen, Audio Workspace, standalone Whiteboard, Projects, Knowledge Graph, Version History.

---

## 3. Core User Flows

```mermaid
flowchart TD
  Start([Launch LocalNote]) --> VaultCheck{Vault Configured?}
  VaultCheck -- No --> Launcher[Vault Launcher: Open or Create Folder]
  VaultCheck -- Yes --> Home[Home & Daily Briefing]
  Launcher --> Sync[sync_vault_from_disk] --> Home

  Home --> Notes[Workspace Editor]
  Home --> Study[Study Workspace]
  Home --> Cal[Tasks & Calendar / AI Planner]
  Home --> Goals[Goals / New Goal Wizard]

  Goals --> Wizard[Goal -> Syllabus -> Free Time -> Build]
  Wizard --> Folders[Create Vault Folders & Subfolders]
  Wizard --> Sched[Schedule Blocks onto Calendar]
  Goals -. Delete Goal .-> Cascade[Remove Linked Calendar Tasks]
```

1. **Goal-to-Calendar Flow:** `Goals` → `New Goal Wizard` → select template or paste/drop/AI-generate syllabus → set fixed blocks, peak focus, rest days → `Create Goal & Build Schedule` → creates vault folders, saves goal to SQLite `settings`, schedules tasks on `Calendar`, and surfaces live progress on `Home`.
2. **Goal Deletion Cascade:** `Goals` → open Goal → click Trash → `Confirm delete` → deletes goal record AND removes all Calendar tasks tagged `goal:<title>`.
3. **Folder-Scoped AI Chat:** Open a document in `Workspace Editor` → ask question in `AI Assistant` → retrieval filters strictly to `(d.folderId ?? null) === (activeDoc.folderId ?? null)` and non-private docs → streams reply through OpenUI `<Card>` + `normalizeAiMarkdown()` + `<MarkdownPreview />`.

---

## 4. Database & Storage Architecture

```mermaid
erDiagram
  WORKSPACES ||--o{ FOLDERS : contains
  WORKSPACES ||--o{ DOCUMENTS : stores
  WORKSPACES ||--o{ TASKS : tracks
  WORKSPACES ||--o{ EVENTS : schedules
  WORKSPACES ||--o{ GOALS : defines
  GOALS ||--o{ GOAL_ITEMS : breaks_into
  GOALS ||--o{ GOAL_DAILY_LOGS : records
  GOALS ||--o{ GOAL_REFLECTIONS : logs
  SETTINGS {
    string key PK
    string value
  }
```

- **SQLite location:** `<appDataDir>/localnote.sqlite` (schema v6).
- **Files on disk:** Real `.md`, `.pdf`, `.pptx`, `.docx`, `.xlsx`, `.csv`, `.txt`, and image files live inside the user's chosen vault folder.
- **Data-Integrity Note (Important):** SQLite tables from migrations `005` (`monitoring.rs`) and `006` (`goals.rs`) exist in Rust, while the React UI for `Goals`, `Monitor`, and `Lab` currently persists JSON arrays inside the `settings` table (`goals_data:<ws>`, `monitor_attendance:<ws>`, `lab_vms:<ws>`, `lab_errors:<ws>`, `lab_backups:<ws>`). Unifying UI persistence onto the dedicated SQLite tables is the top backend cleanup opportunity.

---

## 5. Local AI System Documentation

- **Providers:** Ollama (`http://127.0.0.1:11434`) and LM Studio (`http://127.0.0.1:1234`) via `src/lib/aiProvider.ts`.
- **Privacy Boundary:** Notes with `isPrivate === true` or excluded in `ContextInspectorScreen` are never sent in prompts. Blocked Excel sheets (`*PASS*`, `KYC*`, `BankAccount`, `CONTACTS`, `Education`) and password columns are stripped in Rust (`src-tauri/src/monitoring.rs`).
- **Context Scoping:** `sendMessage` in `src/App.tsx` now restricts retrieval strictly to the active document's folder.
- **Rendering:** Assistant messages render inside OpenUI `<Card>` (`@openuidev/react-ui`) wrapping `normalizeAiMarkdown()` + `<MarkdownPreview />`.
- **Chat Management:** Model picker, new conversation, inline **Rename**, and **Delete** conversation right inside the Conversation History popover.
- **OpenUI Usage:** `@openuidev/react-lang@1.4.0` and `@openuidev/react-ui@0.20.7` installed; `<Card>` wired in `AiPanel.tsx` and `<Callout>` wired in `PlannerScreen.tsx`.

---

## 6. Feature Completeness Matrix

| Feature | Status | Evidence |
| :--- | :--- | :--- |
| Obsidian-style Vault Launcher & Sync | **IMPLEMENTED AND VERIFIED** (build) | `VaultLauncher.tsx`, `vault_indexer.rs`, `watcher.rs` |
| Multi-format Viewer (PDF/PPTX/DOCX/XLSX) | **IMPLEMENTED BUT UNVERIFIED** (runtime varies by file) | `DocumentViewer.tsx` (lazy-loaded) |
| Home Dashboard + Customize Popover | **IMPLEMENTED AND VERIFIED** (typecheck/build) | `HomeScreen.tsx` (`ln:home:prefs:<ws>`) |
| Revisit from Vault (Knowledge Activity) | **IMPLEMENTED AND VERIFIED** (typecheck/build) | `HomeScreen.tsx` |
| New Goal Wizard (6 upgrades + file import) | **IMPLEMENTED AND VERIFIED** (typecheck/build) | `GoalWizardModal.tsx` |
| Goal Hero Card, CART bars, Rebalance, Rename/Delete | **IMPLEMENTED AND VERIFIED** (typecheck/build) | `GoalsScreen.tsx` |
| Goal Delete → Calendar Cascade | **IMPLEMENTED AND VERIFIED** (typecheck/build) | `App.tsx`, `GoalsScreen.tsx` |
| AI Folder Isolation + Markdown Normalizer | **IMPLEMENTED AND VERIFIED** (typecheck/build) | `App.tsx`, `AiPanel.tsx` |
| AI Chat Rename & Delete | **IMPLEMENTED AND VERIFIED** (typecheck/build) | `AiPanel.tsx`, `App.tsx` |
| Tasks & Calendar + Eisenhower To-Do Matrix | **IMPLEMENTED AND VERIFIED** (typecheck/build) | `TasksCalendarScreen.tsx`, `EisenhowerMatrixView.tsx` |
| AI Routine Planner (OpenUI Callout) | **IMPLEMENTED AND VERIFIED** (typecheck/build) | `PlannerScreen.tsx` |
| Attendance & Time Log (`MonitorScreen`) | **IMPLEMENTED AND VERIFIED** (typecheck/build) | `MonitorScreen.tsx` |
| Lab & Systems (`LabSystemsScreen`) | **IMPLEMENTED AND VERIFIED** (typecheck/build) | `LabSystemsScreen.tsx` |
| Dedicated SQLite CRUD wiring for Goals/Monitor/Lab | **PARTIALLY IMPLEMENTED** | Tables exist in Rust; UI uses `settings` JSON |
| Two-way Calendar Task Done → Goal Topic Done | **NOT IMPLEMENTED** | Only delete cascade is wired so far |
| Interactive Drag-to-Reorder Home Widgets | **NOT IMPLEMENTED** | Show/hide + Reset works; drag reorder pending |
| Flashcards UI | **REMOVED** (by user request) | Removed from rail, Study subnav, and Home |

---

## 7. Design System Summary

- Full source of truth: `docs/DESIGN-SYSTEM.md` & `src/styles/tokens.css`.
- **Palette:** Ink & Paper light (`#f5f3ee` bg, `#ffffff` surface, `#1d1c19` text, `#0b6e63` Verdigris accent) + dark mode.
- **Left Rail:** `width: var(--ln-rail-width)` (`88px`), `72×54px` buttons, `20px` icons, `11.5px` labels.
- **Radii (Apple Native):** `10px` controls, `12px` cards, `16px` modals.
- **Control Heights:** `36px` small, `44px` medium (Apple HIG), `48px` large.
- **Installed Design Skills:** `ui-ux-pro-max-skill`, `hig-doctor`, `platform-design-skills`, `mobile-taste-skill`, `mobile-app-design`, `expo-skills` in `~/.gemini/antigravity/skills/`.

---

## 8. Competitor Benchmark Takeaways

| Product | Strongest Principle to Adapt | What LocalNote Should Avoid |
| :--- | :--- | :--- |
| **Things 3** | Quiet typography, generous whitespace, calm Today view | Over-simplifying away power tools |
| **Linear** | Crisp keyboard navigation, consistent spacing, restrained color | Enterprise issue-tracker complexity |
| **Obsidian** | Real local files on disk, zero vendor lock-in | Plugin sprawl overwhelming beginners |
| **Notion** | Modular blocks, customizable overview | Slow cloud-first bloat |
| **Raycast** | Fast `⌘K` command-driven workflows | Hiding everything behind shortcuts |
| **Notion Calendar** | Clean time-blocking density | Disconnected task lists |

---

## 9. Top UX Problems & Opportunities

1. **Dual persistence (SQLite tables vs `settings` JSON)** — *High priority.* Wire Goals/Monitor/Lab directly to migrations `005`/`006`.
2. **Two-way Goal ↔ Calendar completion sync** — *High impact.* Checking off a goal task in Home/Calendar should auto-complete the topic and log hours in Goals.
3. **Chunk size warning** — `@openuidev/react-ui` increased `index-*.js` to ~2.5 MB. Lazy-loading `AiPanel` / `PlannerScreen` or importing subpaths will shrink initial load.
4. **Known `xlsx@0.18.5` dependency** — Plan future migration to Rust `calamine` parsing or a patched spreadsheet engine.

---

## 10. Dashboard Design Options Compared

| Concept | Pros | Cons |
| :--- | :--- | :--- |
| **Daily Command Centre** *(Current)* | Shows Focus, Goals, Attendance, Tasks, Lab, Recent Notes, and Revisit in one glance | Can feel busy if user enables all sections |
| **Minimal Document Launcher** | Zero distraction, instant writing | Hides goal alerts and schedule |
| **Project / Goal-Centric** | Strong exam/deadline accountability | Weak for casual note-takers |
| **Customizable Modular Grid** *(Partially live)* | Fits both minimalists and power users | Requires drag/resize polish |

---

## 11. Decision Log

- Collapsed left rail from **9 icons → 5 core views** (`Home`, `Notes`, `Study`, `Calendar`, `Goals`).
- Removed **Flashcards** from UI per user request.
- Fixed `.rail` hardcoded `42px` → `width: var(--ln-rail-width)` (`88px`).
- Switched `Settings` scaler from CSS `zoom` (broke WKWebView viewport math) to safe `font-size`.
- Scoped AI retrieval strictly to the active document's folder.
- Installed `@openuidev/react-lang` & `@openuidev/react-ui` and layered `<Card>` / `<Callout>`.
- Added Goal-to-Calendar delete cascade.

---

## 12. Risk Register

| Risk | Severity | Mitigation |
| :--- | :--- | :--- |
| Bundle size (`index-*.js` ~2.5 MB with OpenUI) | Medium | Code-split `PlannerScreen` / `AiPanel` when ready |
| Local AI offline/timeout | Medium | Graceful fallback messages + starter syllabus + manual editing |
| `settings` JSON vs SQLite table divergence | Medium | Migrate UI reads/writes to Rust commands in next backend sprint |
| `xlsx@0.18.5` advisories | High (if opening untrusted spreadsheets) | Prefer Rust `calamine` for untrusted `.xlsx` parsing |
| Untested live multi-format Office files on Windows | Medium | Test real `.pptx`, `.docx`, `.xlsx`, `.pdf` on both macOS and Windows |
