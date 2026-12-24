# LocalNote — Complete Design Brief for Stitch

> Single-file product & UI specification for **Google Stitch** to redesign, polish, and propose better layouts, buttons, and workflows for **LocalNote** (an offline-first desktop study, knowledge, planning, and local-AI workspace).

---

## 1. Product Identity & Design System
- **Product Name:** LocalNote (`v1.0.0`, macOS & Windows desktop app via Tauri v2 + React 19 + SQLite)
- **Visual Direction:** Calm, editorial, utilitarian **Ink & Paper** desktop app (inspired by **Things 3**, **Linear**, **Craft**, **Obsidian**, **Notion Calendar**, and **Readwise Reader**). Zero neon gradients, zero glassmorphic bloat, zero rainbow KPI cards.
- **Color Palette (Light Mode):**
  - App Background: `#f5f3ee` (warm paper)
  - Subtle Surface / Subnav: `#efebe4`
  - Card Surface: `#ffffff`
  - Sunken Surface: `#faf8f4`
  - Hairline Border: `#dfdbd1` (subtle: `#eae6de`)
  - Primary Ink Text: `#1d1c19`
  - Secondary Text: `#565349`
  - Muted Text: `#7c776c`
  - **Brand Accent (Verdigris):** `#0b6e63` (use solid fill on **at most 1 primary CTA per screen**)
  - Semantic: Success green, Warning amber, Danger red
- **Dark Mode:** Mirrors every token on obsidian surfaces (`#111214` / `#18191c`) with crisp ≥ 4.5:1 contrast.
- **Radii & Sizing:** `10px` controls, `12px` cards, `16px` modals. Primary control height `44px` (compact `36px`). `tabular-nums` for dates, timers, counts, and percentages.
- **Typography:** Clean system sans-serif for UI, serif optional for editorial greeting, monospace reserved for shortcuts (`⌘K`), timestamps, and metrics.

---

## 2. Global Navigation Shell (`88px` Left Rail)
Fixed vertical left rail with `20px` icons and `11.5px` labels underneath:
1. **Home** (`⌘1`) — Daily Launchpad
2. **Notes** (`⌘2`) — Vault Explorer + Markdown / Office / PDF Editor + AI Panel
3. **Study** (`⌘3`) — Side-by-side Document + Notes (+ optional Video & AI)
4. **Calendar** (`⌘4`) — `Tasks & Calendar` | `AI Planner`
5. **Goals** (`⌘5`) — `Goals (LTM & CART)` | `Attendance & Time` | `Lab & Systems`
6. **Canvas** (`⌘6`) — Infinite Dot-Grid Knowledge Canvas
*(Bottom utility items: **Search `⌘K`** and **Settings `⌘,`**)*

---

## 3. Screens, Current Buttons & Suggested Enhancements

### 3.1 Home & Daily Briefing (`⌘1`)
- **Current Layout (`max-width: 1180px`):**
  - Header: Date eyebrow, greeting, inline status strip (`due today · overdue · notes in vault`).
  - Header Buttons: `Customize` (show/hide sections), `Search ⌘K`, `Plan with AI`, `+ New note` (primary).
  - 7-Day Horizontal Strip (clickable days with task counts).
  - 2-Column Hero (`1.45fr 1fr`):
    - Left: **Today's Focus** (inline `+ Add a task for today…`, circular checkboxes, overdue pills like `Yesterday`/`2d ago`, 6-row cap + `Show all (N)`, `j`/`k` + `Space` keyboard nav, collapsible `Completed (N)`).
    - Right: **Continue Studying** (`Study Workspace`, `Active Goal Next Up`, `Quick Capture`) stacked over compact 2×2 **At a Glance** (`Goals`, `Attendance`, `Open Tasks`, `Lab`).
  - Bottom: **Recent Notes** (3-column card grid with file icons, excerpts, folder name, word count/ext) + **Revisit from Vault**.
- **Design Opportunities for Stitch:** Clean empty-vault onboarding hero, drag-to-reorder sections inside Customize, subtle hover quick-actions on task rows (Schedule / Delete / Open).

### 3.2 Workspace Editor (`⌘2`)
- **Current Layout:** 3-pane split (Explorer + Editor/Viewer + AI Assistant closed by default on `< 1440px`).
- **Explorer Controls:** New Note, New Folder, Search, Refresh Vault, Recent Files, Collapsible Folder Tree (hover-reveal `Star`, `Rename`, `Delete`), Bottom Vault Switcher (`Open local folder`, `Manage vaults`).
- **Editor Controls:** Open tabs, Edit/Preview toggle, Formatting toolbar, Native spellcheck, Clickable `[[Wiki Links]]` & external links, Multi-format inline viewer (**PDF, PPTX, DOCX, XLSX, CSV, TXT, MD**).
- **AI Assistant Panel Controls:** 2-row compact header (status dot + `Load` / `Ready` + collapse; `Model` picker + `Chat` history with inline **Rename/Delete** + `+ New Chat`), OpenUI `<Card>` replies, `Copy` + `Insert into note` buttons, clickable Source pills, `Context:` chip above composer, Suggested Action chips.
- **Design Opportunities for Stitch:** Floating text-selection toolbar (Bold, Italic, Code, Link, **Ask AI**), `/` slash command menu, `Create New Note` button on AI replies, subtle file-type badges on open Editor tabs.

### 3.3 Study Workspace (`⌘3`)
- **Current Layout:** Top bar (hierarchical `Parent / Child` Subject dropdown, logged minutes badge, Pomodoro `25/5 | 50/10` timer with Play/Pause/Reset, segmented `Document | Notes | Video | AI Agent` toggles, Reset layout). Calm **2-pane default** (`Document` left, `Notes` right); Video & AI open on demand.
- **Design Opportunities for Stitch:** Text-selection popover (`Quote to Notes [p. X]`, `Explain with AI`), single merged `36px` pane header per quadrant, hover-only pane move/close icons, `⌘⇧T` timestamp hotkey.

### 3.4 Tasks & Calendar (`⌘4`, tab 1)
- **Current Layout:** Subnav (`Tasks & Calendar | AI Planner`), left sidebar (Create Task, Quick Add, Mini Month, Overview, Unscheduled, Filters), main view switcher (`Day | Week | Month | To-Do` Eisenhower 2×2 matrix).
- **Design Opportunities for Stitch:** Collapse 4 stacked filter dropdowns into **1 `Filter` popover** with active count badge; remove duplicate `Unscheduled` list; clean right-side Task Inspector drawer on click; side-by-side layout for overlapping events.

### 3.5 AI Routine Planner (`⌘4`, tab 2)
- **Current Layout:** Split-pane (Left: Fixed Daily Anchors + conversational chat + quick chips; Right: OpenUI `<Callout>` active draft summary + domain-colored timeline + `Add block`, `Discard`, `Apply to Workspace`).
- **Design Opportunities for Stitch:** One-click `Replan Missed Tasks` button, shared anchors with Goal Wizard, drag-to-nudge draft blocks.

### 3.6 Goals — LTM & CART (`⌘5`, tab 1)
- **Current Layout (`max-width: 1180px`):** Auto-selects first active goal. Header with inline **Rename**, two-click **Delete** (cascades to Calendar), **Rebalance Schedule**, tabs (`Roadmap & CART | LTM Tracker | Reflections`). **Goal Hero Card** (countdown badge, 4-bar CART breakdown, `Next Up` + `Mark done`). **New Goal Wizard** (4-step modal: Quick-Start Templates, drag-and-drop CSV/TXT/MD import, AI auto-generate, live Feasibility Bar, Peak Focus, Rest Days, Revision Buffer, visual schedule preview).
- **Design Opportunities for Stitch:** Persistent left Goal rail (`260px`) with circular SVG progress rings next to the right Goal Canvas; hover-reveal **`Open Note`** button on every topic row.

### 3.7 Attendance & Time (`⌘5`, tab 2) & Lab & Systems (`⌘5`, tab 3)
- **Current Controls:** Attendance table (75% threshold, `Attend next N` badge, `+ Present` / `+ Absent` / Delete), 24h Time Log, VM Inventory (password-free + IP copy), Troubleshooting Error Log, 3-2-1 Backup Matrix.
- **Design Opportunities for Stitch:** Sticky table headers, quick-log streak pills, compact "Can miss N more classes" indicator, CSV export button.

### 3.8 Knowledge Canvas (`⌘6`)
- **Current Layout:** Infinite dot-grid canvas (`50%`–`200%` zoom), draggable concept cards & section groups (snap-to-10px), inline title/body edit, SVG Bezier arrows via **Connect**, Miro-style floating bottom dock (`Select`, `Card`, `Section`, `Connect`), zoom controls.
- **Design Opportunities for Stitch:** Vault Drawer to drag real `.md`/PDF notes onto the canvas, labeled arrows, undo/redo, minimap, card color picker pills (muted paper tints).

### 3.9 Settings & Privacy (`⌘,`)
- **Current Tabs:** `General & Vault | AI Lab | Context Inspector`.
- **Current Controls:** Light/Dark toggle, safe `font-size` scaler (`100%` / `106%` / `112%`), **AI Folder Isolation** toggle, **Reset Workspace Layout**, per-note Privacy Lock list, native folder picker.
- **Design Opportunities for Stitch:** Keyboard shortcuts cheat sheet card, single search input across settings, backup/restore status indicator.

---

## 4. What Stitch Should Prioritize
1. Keep **Ink & Paper + Verdigris (`#0b6e63`)** — calm, crisp, professional macOS feel.
2. One primary solid Verdigris CTA per screen; everything else neutral/hairline.
3. Improve visual polish, spacing, empty states, and discoverable buttons across every screen above.
4. Design both **Light** and **Dark** mode variants.
