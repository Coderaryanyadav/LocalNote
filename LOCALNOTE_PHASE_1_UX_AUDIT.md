# LOCALNOTE — PHASE 1: COMPLETE SCREEN-BY-SCREEN UX AUDIT & REDESIGN SPECIFICATION

> **Research & Design Spec Only** — Zero production UI or application logic files were modified. Based on `LOCALNOTE_PRODUCT_DISCOVERY.md` and actual source code in `/Users/aryanyadav/Desktop/PROJECTS/LocalNote`.

---

## 0. Executive Findings

- **What is already excellent:** Calm Ink & Paper + Verdigris (`#0b6e63`) identity, real local-first vault sync (`notify` + SQLite), 5-view labeled `88px` left rail, OpenUI `<Card>`/`<Callout>` AI views, folder-isolated AI context, 4-step **New Goal Wizard** with feasibility check, and Goal-to-Calendar delete cascade.
- **What needs improvement:**
  1. Dual persistence (`settings` JSON vs SQLite tables `005`/`006`).
  2. No two-way completion sync (`Calendar task done` does not yet mark `Goal topic done`).
  3. Initial bundle size (`index-*.js` ~2.5 MB after adding `@openuidev/react-ui`).
  4. `StudyWorkspaceScreen` defaults to 4 dense panes instead of a calm 2-pane default.
- **What makes LocalNote genuinely distinctive:** 100% offline vault + multi-format Office/PDF viewer + Goal-to-Calendar wizard + strict folder-scoped local AI in one native desktop app.

---

## 1. Screen-by-Screen Audits & 3 Improvement Directions

### 1. Home & Daily Briefing (`src/components/screens/HomeScreen.tsx`)
- **Current Layout:** Header (`Date`, `Greeting`, `Customize`, `Search ⌘K`, `Plan with AI`, `New note`) → inline status strip → 7-day strip → 2-col Hero (`Today's Focus` | `Continue Studying`) → 4-card `At a Glance` (`Goals`, `Attendance`, `Tasks`, `Lab`) → `Recent Notes` (6 cards) → `Revisit from Vault` (4 cards).
- **Strengths:** Real data only, per-vault visibility persistence (`ln:home:prefs:<ws>`), midnight-safe date refresh, binary file labels (`PDF Document`, `Word Document`).
- **Issues:** Slight overlap between `Today's Focus` (left) and `7-day strip` (above). No drag-to-reorder yet. Empty-vault state still shows 4 zeroed cards.
- **Benchmarks:** *Things 3* (calm Today focus), *Linear* (keyboard-first hierarchy), *Notion* (modular section toggles).
- **3 Directions:**
  - **A. Daily Command Centre *(Recommended)*** — Keep current hierarchy, collapse zero-count cards when empty, add drag-to-reorder in `Customize`. *Effort: Low.*
  - **B. Minimal Writing Launcher** — Greeting + `New Note` + `Recent Notes` only; move Tasks/Goals off Home. *Effort: Low.*
  - **C. Dashboard Modes Switcher** — Preset tabs (`Focus` / `Study` / `Overview`) swapping visible sections instantly. *Effort: Medium.*

### 2. Workspace Editor (`Explorer.tsx`, `Editor.tsx`, `DocumentViewer.tsx`, `AiPanel.tsx`)
- **Current Layout:** 3-pane split (Explorer + Editor/Viewer + AI Assistant).
- **Issues:** All 3 panes open at once feels dense on 13–14" laptops. Binary Office viewers are heavy.
- **Benchmarks:** *Obsidian* (fast file tree), *Craft* (editorial typography), *Typora* (distraction-free editing).
- **3 Directions:**
  - **A. AI-Collapsed Default *(Recommended)*** — Default AI panel closed (`⌘J` toggle) so writing gets maximum width. *Effort: Low.*
  - **B. Focus Reading Mode** — One-click Zen toggle hiding Explorer + AI. *Effort: Low.*
  - **C. Unified Quick Switcher** — Replace Explorer search box with `⌘K` inline filter. *Effort: Medium.*

### 3. Study Workspace (`src/components/screens/StudyWorkspaceScreen.tsx`)
- **Current Layout:** Subject dropdown (`Parent / Child`, sorted) + Pomodoro timer + 4-pane grid (Document + YouTube + Notes/Scratchpad + Local AI).
- **Strengths:** Hierarchical subject paths fixed duplicate names (`0 - PeriodicPaper`), Pomodoro only ticks YouTube timer when active.
- **Issues:** 4 simultaneous panes shrink PDF slides and notes on standard laptops.
- **Benchmarks:** *Readwise Reader* (calm reading), *LiquidText* (side-by-side notes), *NotebookLM* (source-grounded AI).
- **3 Directions:**
  - **A. 2-Pane Default + AI Popover *(Recommended)*** — Document/Video left, Notes right; toggle AI drawer as needed. *Effort: Medium.*
  - **B. Tabbed Left Pane** — Single left pane switching `Document | Video` with larger Notes right. *Effort: Low.*
  - **C. Preset Layouts** — Buttons for `Read`, `Watch`, `Split-4`. *Effort: Low.*

### 4. Tasks & Calendar (`TasksCalendarScreen.tsx`, `EisenhowerMatrixView.tsx`)
- **Current Layout:** Subnav (`Tasks & Calendar | AI Planner`) → Sidebar (Mini calendar, Overview, Unscheduled, 4 stacked Filters) → Grid (`Day | Week | Month | To-Do`).
- **Issues:** `Unscheduled` appears twice in sidebar; 4 stacked filter dropdowns add visual noise.
- **Benchmarks:** *Notion Calendar* (clean time grid), *Morgen* (task-to-slot flow), *Todoist* (fast capture).
- **3 Directions:**
  - **A. Clean Collapsible Sidebar *(Recommended)*** — Remove duplicate `Unscheduled` block, collapse 4 filters into 1 `Filter` popover. *Effort: Low.*
  - **B. Full-Width Calendar + Floating Inbox** — Hide sidebar by default. *Effort: Medium.*
  - **C. Goal-Color Coding** — Tint calendar blocks by parent Goal automatically. *Effort: Low.*

### 5. AI Routine Planner (`src/components/screens/PlannerScreen.tsx`)
- **Current Layout:** Left chat + Fixed Daily Anchors; right OpenUI `<Callout>` summary + domain-colored timeline draft.
- **Issues:** Manual anchor entry is separate from `GoalWizardModal` fixed blocks.
- **Benchmarks:** *Sunsama* (realistic daily capacity), *Motion* (auto-scheduling).
- **3 Directions:**
  - **A. Shared Fixed Anchors *(Recommended)*** — Share one `planner_anchors:<ws>` list between AI Planner and Goal Wizard. *Effort: Low.*
  - **B. One-Click Replan Missed** — Button to pull overdue tasks into tomorrow's free windows. *Effort: Medium.*
  - **C. Offline Rule-Based Draft** — Instant non-LLM draft fallback when Ollama/LM Studio is offline. *Effort: Low (partially live).*

### 6. Goals (LTM & CART) (`GoalsScreen.tsx`, `GoalWizardModal.tsx`)
- **Current Layout:** 3-card Summary Strip + Goal cards → Detail view with Rename/Delete (cascades to Calendar), **Rebalance Schedule**, **Goal Hero Card** (Countdown, 4-bar CART, Next Up), tabs (`Roadmap & CART | LTM Tracker | Reflections`).
- **Issues:** Completing a Calendar task does not yet update the Goal item automatically. Topic rows lack direct "Open Note" link.
- **Benchmarks:** *Things 3* (clear progress rings), *Todoist* (milestone clarity).
- **3 Directions:**
  - **A. Full Two-Way Sync *(Recommended)*** — Link `itemId` onto Calendar tasks so checking off either side updates both. *Effort: Medium.*
  - **B. Topic → Note Deep Link** — Button on each topic row opening/creating its note inside that unit's folder. *Effort: Low.*
  - **C. Goal Archive Tab** — Move completed goals out of active view cleanly. *Effort: Low.*

### 7. Attendance & Time (`src/features/monitoring/MonitorScreen.tsx`)
- **Strengths:** Clean `12px 16px` table rows, exact 75% threshold + `Attend next N` math.
- **Issues:** Uses `settings` JSON instead of SQLite `005` tables.
- **Recommended Direction:** Wire directly to Rust SQLite commands & surface lowest subject on Home (already live). *Effort: Medium.*

### 8. Lab & Systems (`src/features/monitoring/LabSystemsScreen.tsx`)
- **Strengths:** Safe password-free VM inventory, IP copy button, error log, 3-2-1 backup matrix.
- **Issues:** Backup matrix cells lack quick export summary.
- **Recommended Direction:** Keep lightweight inside Goals rail tab; wire to SQLite `005` tables. *Effort: Medium.*

### 9. Settings & Privacy (`src/components/screens/SettingsScreen.tsx`)
- **Strengths:** Theme toggle, safe `font-size` scaling (`100%`/`106%`/`112%`), AI folder isolation toggle, reset layout, note privacy list, native folder picker.
- **Issues:** Split between `Appearance | Privacy | Storage` lacks search or keyboard shortcut cheat sheet.
- **Recommended Direction:** Add a concise **Keyboard Shortcuts** card inside Settings. *Effort: Low.*

### 10. AI Lab & Context Inspector (`AILabScreen.tsx`, `ContextInspectorScreen.tsx`)
- **Strengths:** Live model status, embedding filter, per-note inclusion toggles.
- **Recommended Direction:** Add a 1-line live token estimate + folder filter inside Context Inspector. *Effort: Low.*

---

## 2. Dashboard Deep Dive (`HomeScreen.tsx` Answers)

1. **Too crowded?** Slightly when all 5 sections + alerts are active.
2. **Above the fold:** Greeting, Quick Actions, 7-day strip, and `Today's Focus | Continue Studying`.
3. **Permanent visibility:** Header, inline status strip, `Today's Focus`.
4. **Optional:** `7-Day Strip`, `At a Glance`, `Recent Notes`, `Revisit from Vault` (already toggleable in **Customize**).
5. **Redundant:** `due today` count appears in both status strip and 7-day strip (acceptable for quick scan).
6. **Priority:** Daily execution first (Tasks + Active Study), knowledge second (Recent + Revisit).
7. **Full customization?** Section show/hide is live; add drag-to-reorder next.
8. **Dashboard modes?** Nice-to-have (`Focus` vs `Overview`).
9. **Empty vault state?** Show a single calm **Open / Create First Goal or Note** hero card instead of empty grids.
10. **What beats normal note apps?** Live **goal consistency + attendance alerts + vault files + local AI** in one zero-cloud command centre.

### 3 Complete Dashboard Layouts
- **Layout A — Balanced Command Centre *(Current Recommended)***: Header → 7-day strip (full width, `64px`) → Hero (`1.5fr` Focus | `1fr` Continue) → At a Glance (`4 cols`) → Recent Notes (`3 cols`) → Revisit (`4 cols`).
- **Layout B — Morning Focus**: Header → Single centered column (`760px`) with `Today's Focus` + `Next Up Goal Topic` + `Resume Last File`.
- **Layout C — Knowledge Hub**: Header → `Pinned / Starred` (`3 cols`) → `Recent Notes` (`3 cols`) → slim bottom strip (`Tasks due` · `Active Goals`).

---

## 3. Priority Matrix

| Tier | Item | Impact | Effort | Risk |
| :--- | :--- | :--- | :--- | :--- |
| **Critical** | Unify `Goals`/`Monitor`/`Lab` persistence onto SQLite `005`/`006` | High | Medium | Medium |
| **Critical** | Code-split `PlannerScreen` / OpenUI to cut `index-*.js` (~2.5 MB) | High | Low | Low |
| **High Value** | Two-way Calendar task completion → Goal topic completion sync | High | Medium | Low |
| **High Value** | Share `Fixed Daily Anchors` between AI Planner & Goal Wizard | High | Low | Low |
| **High Value** | Clean duplicate `Unscheduled` & collapse 4 filters in Calendar sidebar | Medium | Low | Low |
| **High Value** | Study Workspace 2-pane default layout toggle | High | Low | Low |
| **Nice-to-Have** | Drag-to-reorder Home dashboard sections | Medium | Medium | Low |
| **Nice-to-Have** | Keyboard shortcuts reference card in Settings | Low | Low | Low |
| **Reject** | Re-adding Flashcards UI or cloud AI by default | — | — | — |
