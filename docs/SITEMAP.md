# LocalNote — Application Sitemap

Status: Phase 0 draft. Waiting for approval.
Date: 2026-12-22.

Routes are frontend views. They do not map to URLs on the network; the app is a desktop application. MVP routes are marked. Post-MVP routes are marked P1.

## 1. App shell (all views)

```
+--------------------------------------------------------------+
| Top bar: workspace title | quick capture | search | AI toggle |
+----+-----------------+--------------------------------+------+
| N  | Sidebar         | Main area                      | Right|
| a  | (per section)   |  Tabs: [Note A] [Note B]       |panel |
| v  |                 |  +-------------+-------------+ |Chat  |
|    |                 |  | Pane 1      | Pane 2      | |Outline|
| r  |                 |  | editor      | editor      | |Links |
| a  |                 |  +-------------+-------------+ |Context|
| i  |                 |                                |Props |
| l  |                 |                                |      |
+----+-----------------+--------------------------------+------+
| Status bar: vault state | index state | AI runtime state      |
+--------------------------------------------------------------+
```

Zones:

| Zone | Purpose | Behavior |
| --- | --- | --- |
| Left navigation rail | Switch sections | Icons: Home, Notes, Projects, Tasks, Calendar, Graph (P1), Whiteboard (P1), Audio (P1), AI, Memory, Settings |
| Sidebar | Context for the active section (note tree, project list, task filters) | Collapsible. Width remembered. |
| Main area | Tabs plus 1 or 2 split panes | Tabs reorder. Pane can be split. Focused pane defines the active note for the context engine. |
| Right panel | Contextual tools for the active note | Tabs: AI Chat, Outline, Backlinks, Properties, Context Inspector. Can collapse. |
| Status bar | Vault, index queue, AI runtime state | Click opens the related settings or index view. |

Overlays:

- Command palette (`Cmd+Shift+P`).
- Quick switcher (`Cmd+K`).
- Quick capture modal (new note, new task, new event).
- Confirm and conflict dialogs.
- Toasts for background results (sync, index, embed, transcribe).

## 2. Views (MVP)

| Route | View | Purpose | Key elements |
| --- | --- | --- | --- |
| `/` | Home | Starting point for the day | Today's events, tasks due today and overdue, recent notes, active project, quick capture, "Ask AI about today" |
| `/notes` | Notes workspace | Note tree and editor | Folder tree, note list, editor tabs, split panes; right panel with AI, outline, backlinks, properties |
| `/notes/:noteId` | Note editor (direct open) | Open a specific note | Same as `/notes` with the note focused |
| `/projects` | Projects list | All projects | Cards or rows: name, status, open task count, next due date |
| `/projects/:projectId` | Project detail | Work on one project | Overview, linked notes, tasks, deadlines; "Set as active project" for AI context |
| `/tasks` | Tasks | Task management | Views: Today, Upcoming, All, By project. Filters: status, priority. Inline edit. |
| `/calendar` | Calendar | Plan by date | Month grid, event and task markers, selected day panel, open daily note |
| `/search` | Search results | Full-text search | Query box, type filters, tag and project filters, highlighted snippets, keyboard jump |
| `/ai` | AI full view | Long conversations | Conversation list, messages, source chips, context inspector toggle |
| `/ai/:conversationId` | AI conversation | Open a saved chat | Same as `/ai` with the conversation loaded |
| `/memory` | Memory | Manage persistent memories | List of approved memories, pending proposals, edit, delete, search, used-in-context indicator |
| `/settings` | Settings | Configuration | Redirects to `/settings/vault` |

## 3. Settings views (MVP)

| Route | Section | Contents |
| --- | --- | --- |
| `/settings/vault` | Vault | Vault path, change folder, rebuild index, open vault in Finder |
| `/settings/ai` | AI | Runtime preset (Ollama, LM Studio, custom), base URL, test connection, model list, chat model, embedding model (P1), context budget, streaming toggle |
| `/settings/appearance` | Appearance | Theme (light, dark, system), font size, editor width, density. Uses design tokens. |
| `/settings/privacy` | Privacy | Private notes explanation, AI data summary, clear conversations, clear memories, clear chunks, localhost-only note |
| `/settings/index` | Index | FTS status, chunk status, embedding queue (P1), rebuild actions, last sync time |
| `/settings/about` | About | Version, licenses, log folder, diagnostics |

## 4. Post-MVP views (P1)

| Route | Phase | Purpose |
| --- | --- | --- |
| `/graph` | 11 | Full knowledge graph with filters and search |
| `/whiteboards` and `/whiteboards/:whiteboardId` | 12 | Excalidraw whiteboard list and editor |
| `/audio` and `/audio/:recordingId` | 13 | Recordings, recorder controls, transcripts, linked notes |
| `/settings/audio` | 13 | Transcription model, language, microphone, sidecar path |

## 5. Modals and pickers

| Overlay | Opened from | Content |
| --- | --- | --- |
| Command palette | `Cmd+Shift+P`, top bar | Searchable command list |
| Quick switcher | `Cmd+K`, top bar | Fuzzy note and whiteboard (P1) search |
| Quick capture | Button, shortcut | Tabs: Note, Task, Event. Creates and opens the item. |
| New project | Projects view | Name, description, status, color |
| Note picker | Typing `[[` in editor | Search notes, create new note from text |
| Conflict dialog | Save with hash mismatch | Reload, Keep mine as copy, Cancel |
| Delete confirmation | Delete actions | Moves to app trash |
| Memory approval card | Inline in chat | Approve, edit, reject |
| Context inspector drawer | Right panel, chat sources | Items, reasons, token estimates, dropped items |
| Onboarding wizard (Phase 14) | First launch | Vault, runtime, first note |

## 6. Context panel modes (right side)

| Mode | Content | MVP |
| --- | --- | --- |
| AI Chat | Active conversation, composer, source chips, context toggle | Yes |
| Outline | Headings of the active note | Yes |
| Backlinks | Notes linking to the active note, with context lines | Yes |
| Properties | Title, tags, project, private flag | Yes |
| Context Inspector | Last request: included and dropped items, token counts | Yes |
| Related (P1) | Semantically similar notes | Phase 10 |
| Local graph (P1) | Neighborhood of the active note | Phase 11 |

## 7. Keyboard shortcuts (proposed)

| Shortcut | Action |
| --- | --- |
| `Cmd+K` | Quick switcher |
| `Cmd+Shift+P` | Command palette |
| `Cmd+N` | New note |
| `Cmd+Shift+N` | New task |
| `Cmd+S` | Save now (autosave also runs) |
| `Cmd+J` | Toggle AI panel |
| `Cmd+\` | Toggle sidebar |
| `Cmd+Shift+I` | Toggle context inspector |
| `Cmd+Shift+F` | Global search |
| `Cmd+W` | Close active tab |
| `Cmd+,` | Open settings |

Shortcuts are editable in a later phase (P2).
