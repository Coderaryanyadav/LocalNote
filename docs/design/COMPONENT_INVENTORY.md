# LocalNote — Component Inventory

Status: Phase 1 draft. Waiting for approval.
Date: 2026-12-22.
Tokens: `src/styles/tokens.css`
Preview: `design/preview/index.html`

This is the component set for the design system. Components are built in the app phases when needed. Items marked "Phase N" are not built yet.

## Candidate file plan (when the app scaffold exists)

```
src/styles/tokens.css          Design tokens (created in this phase)
src/styles/base.css            Reset, typography defaults, focus rules
src/components/ui/             Primitives: Button, Input, ...
src/components/layout/         Shell, rail, sidebar, tabs, right panel, status bar
```

## 1. Primitives

| Component | Variants | Sizes | States | Phase | Notes |
| --- | --- | --- | --- | --- | --- |
| Button | primary, secondary, ghost, subtle, danger, danger-ghost | sm 28, md 32, lg 36; icon sm/md | default, hover, active, focus, disabled, loading | 1 | Loading keeps label + spinner. One primary per view. |
| Icon button | ghost, secondary | 28, 32 | default, hover, active, focus, disabled, loading | 1 | Requires aria-label + tooltip. |
| Button group | segmented | 26 inner | default, hover, selected, focus, disabled | 1 | Used for view switches (Note/Task/Event, theme). |
| Input | text, search, with prefix icon, with suffix kbd | md 32 | default, hover, focus, disabled, invalid | 2 | Search input adds icon at 9 px and kbd at right. |
| Textarea | default | min 64 or 84 px | default, hover, focus, disabled, invalid | 2 | Resizable vertically. |
| Select | native select with custom chevron | md 32 | default, hover, focus, disabled, invalid | 2 | Native popup for reliability on macOS. |
| Field wrapper | label, hint, error | — | — | 2 | Handles `for`, `aria-describedby`, `aria-invalid`. |
| Checkbox | box 16 px | — | default, hover, checked, focus, disabled | 2 | Check mark uses on-accent color. |
| Switch | track 32×18, knob 14 | — | off, on, hover, focus, disabled | 4 | Used for settings (auto-save, stream answers). |
| Badge | neutral, accent, secondary, success, warning, danger; dot variant | 20 px height | static | 2 | Text 11 px medium. Never the only status signal. |
| Chip (source chip) | default | 24 px height (22 px compact in chat) | default, hover, focus | 8 | Shows a source type icon and a truncated title. Click opens the source. |
| Kbd | — | 18 px height | static | 1 | Mono 10 px. Used in tooltips, palette footer, search. |
| Spinner | inherit color | 14 px | — | 1 | 0.7 s rotation. Respects reduced motion. |
| Skeleton | line | — | — | 4 | Shimmer for lists; reduce motion = static block. |

## 2. Overlays and feedback

| Component | Parts | States | Phase | Notes |
| --- | --- | --- | --- | --- |
| Dropdown menu | label, item, icon, shortcut, separator, danger item | item: default, hover, active/selected, focus, disabled | 2 | `surface-raised`, `shadow-md`, `radius-lg`, 4 px padding, 30 px rows. |
| Tooltip | text, optional kbd | visible | 1 | Inverse surface, one line, no rich content. Delay 400 ms. |
| Context menu | same as dropdown | same | 2 | Right-click in notes and tabs. |
| Modal / dialog | header (title, description, close), body, footer | open, closing; buttons have their own states | 1 | Traps focus, closes on Esc, scrim uses overlay token. |
| Alert (inline) | icon, title, body | neutral, accent, warning, danger | 4 | Inline in panels; not dismissible by default. |
| Toast | icon, message, optional action | entering, visible, leaving | 4 | Bottom-right above status bar. Auto-dismiss 4 s for info, manual for errors. |
| Progress bar | track, fill | determinate, indeterminate | 6 | 4 px height. Used for index and embedding. |
| Command palette / quick switcher | search row, group label, result row, footer | open, filtered, empty, keyboard active row | 6 | Max width 520 px, `surface-raised`, `shadow-md`. |
| Conflict dialog | modal + destructive-safe choices | open | 3 | Choices: Reload from disk, Keep mine as copy, Cancel. |

## 3. Editor components

| Component | States | Phase | Notes |
| --- | --- | --- | --- |
| Editor surface | empty, editing, saving, saved, conflict | 3 | 14 px body, 22 px line, 72ch width, 16–22 px padding. |
| Outline panel | default, empty | 3 | Heading list in the right panel. |
| Backlinks panel | default, empty | 3 | Source title + context line. |
| Properties panel | default, editing | 3 | Title, tags, project, private flag. |
| Wiki link node | default, hover, broken | 3 | Accent text, broken link uses danger text. |
| Tag pill | default, removable | 3 | Small badge style. |

## 4. Workspace navigation and layout

| Component | Variants / sizes | States | Phase | Notes |
| --- | --- | --- | --- | --- |
| App shell | grid: rail, top bar, sidebar, main, right panel, status bar | — | 1 | Uses layout metrics tokens. |
| Activity rail | 48 px wide; 32 px icon buttons | default, hover, active/selected, focus, disabled | 1 | Active: selected surface, accent icon. |
| Sidebar | 264 px; tree, section header, list row | row: default, hover, selected, focus, disabled | 2 | Collapsible. Width remembered. |
| Tree row | folder, note, chevron | default, hover, selected, focus | 2 | Dense 26 px rows. Indent 12 px per level. |
| Top bar | breadcrumb / view title, actions | — | 1 | 40 px height. |
| Tab strip / tab | active, inactive, dirty dot, close button | default, hover, active, focus | 1 | 34 px height; 2 px accent top bar on active tab. |
| Split pane divider | horizontal | idle, hover, dragging | 1 | 1 px line, 5 px hit area, accent tint on drag. |
| Right panel | tabs + body | open, collapsed; panel tabs: underline | 1 | 360 px default. |
| Status bar | status items with dot | live states | 1 | 24 px height; tiny text. |

## 5. Feature components (later phases)

| Component | Phase | Notes |
| --- | --- | --- |
| Note picker (wiki link autocomplete) | 3 | Small menu under the cursor, max 8 items. |
| Task row / task card | 4 | Checkbox, title, due badge, priority dot, project badge. |
| Project card | 4 | Border, no heavy shadow; name, status badge, counts. |
| Calendar month grid | 5 | 7 columns, day cells with event dots / task labels. |
| Calendar event block | 5 | Accent-subtle fill, accent border, 12 px text. |
| Chat message (user / assistant) | 7 | User: accent-subtle block. Assistant: plain text on surface with source chips. |
| Composer | 7 | Input + send/stop, model badge, context toggle. |
| Context inspector item | 8 | Type icon, title, reason, token estimate, dropped list. |
| Memory approval card | 9 | Inline card in chat: Approve, Edit, Reject. |
| Related notes list | 10 | Semantic similarity list. |
| Whiteboard frame | 12 | Full-height canvas tab with title bar. |
| Recorder control | 13 | Record, pause, stop, timer, waveform placeholder (no fake waveform). |

## 6. Icons in the set

Lucide (MIT), 24 px grid, 1.75 px stroke: note, folder, search, projects, task, calendar, ai (sparkle), graph, pen, mic, memory, link, tag, clock, settings, trash, edit, panel, sidebar, command, send, plus, chevron-down, check, x, alert, info, sun, moon, layers.

## 7. Not planned

- Data tables with sorting (future, if needed for memory/tasks).
- Charts and dashboards.
- Rich tooltips with images.
- Toast stacks with more than 3 items.
- Animated illustrations.
