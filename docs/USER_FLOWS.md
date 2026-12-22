# LocalNote — Important User Flows

Status: Phase 0 draft. Waiting for approval.
Date: 2026-12-22.

Each flow lists the user steps, the system behavior, and acceptance checks. Phase tags show when the flow becomes testable.

---

## UF-01 — First run and onboarding (Phase 2 basic; Phase 14 full wizard)

1. User launches the app for the first time.
2. App creates the default vault at `~/Documents/LocalNote` or asks the user to choose a folder.
3. App creates the SQLite database and runs migrations.
4. App shows 3 steps: vault folder, connect AI runtime (skippable), create first note.
5. User skips the runtime step. AI shows "Not connected" with a setup hint.
6. User writes a title and saves. The note appears in the tree and as a `.md` file in the vault.

Acceptance:
- First launch to a saved note: <= 2 minutes.
- First launch with a skipped runtime: no errors, no repeated prompts.
- The saved note exists on disk with the correct content.

---

## UF-02 — Create and edit a note (Phases 2–3)

1. User clicks New note or presses `Cmd+N`.
2. App creates `Note title.md` from the untitled note name in the chosen folder (for example `inbox/`).
3. Editor opens with focus in the body.
4. User types Markdown content with headings, a list and a `[[link]]`.
5. Autosave writes the file after a short pause.
6. FTS index, links and chunks update in the background.
7. The note appears in the tree with the new title and updated time.
8. When the user types `[[`, a note picker opens. Selecting a note inserts the link. After save, the target note shows a backlink.

Acceptance:
- The file on disk matches editor content within 1 s of the last edit.
- Reopening the app shows the same content.
- Round-trip inside the supported Markdown subset has no loss.
- The target note shows the backlink without a manual refresh.

---

## UF-03 — Edit a note outside the app (Phase 2)

1. User edits `Project plan.md` in another editor and saves.
2. The watcher receives the file event, debounces, computes the content hash and parses frontmatter.
3. Sync service updates the note row, FTS index and links in one transaction.
4. An open tab for that note shows the new content, or shows "updated on disk" if the user has unsaved changes (conflict dialog).
5. The note list shows the new title and time.

Acceptance:
- The note tree and search reflect the change within 2 s (p95).
- No extra write happens from the app (no write loop).
- A conflict never overwrites the user's unsaved editor text.

---

## UF-04 — Ask the AI about current work (Phase 8, core differentiator)

Setup: User has Project "Thesis" active, an open note "Chapter 3 outline", a task "Send draft to advisor" due tomorrow, and a prior conversation about sources.

1. User presses `Cmd+J` to open the AI panel while the cursor is in "Chapter 3 outline".
2. Context tracker reports: focused note, open tabs, active project, tasks due soon, recent notes, links, last conversation summary, approved memories.
3. User asks: "What should I do today for the thesis?"
4. App builds the context package in priority order with the FTS matches for the question, fits it into the token budget, and numbers the sources.
5. App sends the prompt to the local runtime and streams the answer.
6. Answer shows source chips: the open note, the task, project notes, a linked note. Each chip opens the source.
7. User opens the context inspector and sees every included and dropped item with the reason.

Acceptance:
- Context includes the active note, active project, due tasks, linked notes and recent notes without user action.
- Every answer that uses workspace content shows at least one source chip.
- Source chips open the correct note.
- Context build time <= 300 ms p95 on 2,000 notes.
- Changing the active note or active project changes the context of the next question.

---

## UF-05 — Change a note and ask again (Phase 8)

1. User asks the AI a question about "Chapter 3 outline".
2. User edits the note and adds a new section titled "Data collection".
3. User saves (autosave).
4. The FTS index and chunks update within 1 s.
5. User asks a follow-up question about "Data collection".
6. The new content is in the context with no manual action.

Acceptance:
- Fixture test: edit + save + next question includes the new text.
- The context inspector shows the updated chunk hash and time.
- No manual refresh, attach or re-index step is needed.

---

## UF-06 — Plan a project with tasks and deadlines (Phases 4–8)

1. User opens Projects and creates "Website redesign" with description and status.
2. User sets it as the active project for AI context.
3. User links two existing notes to the project.
4. User adds tasks: "Draft sitemap" (due Friday, high), "Review copy" (no due date), "Pick colors" (due in 10 days).
5. Task view Upcoming lists tasks in date order. Overdue tasks are marked.
6. User asks the AI: "What is at risk in the website redesign project?"
7. Context includes the project, its notes and its open tasks with due dates.
8. Answer refers to the tasks and notes, with sources.

Acceptance:
- Project detail shows notes and tasks.
- Tasks appear in Today and Upcoming views by due date.
- AI context includes the active project, its notes and open tasks with due dates.
- Completing a task removes it from the context.

---

## UF-07 — Plan the day in the calendar (Phase 5)

1. User opens Calendar.
2. Month grid shows a task deadline on Thursday and a meeting event on Friday.
3. User clicks today's date. The daily note opens (created if missing).
4. User adds a local event "Focus block 9:00–11:00" with a linked note.
5. Home view shows today's events and tasks due today.
6. User asks the AI "Plan my day". Context includes today's events, tasks due today and overdue, and the daily note.

Acceptance:
- Events and tasks show on correct dates.
- Daily note path follows `daily/YYYY-MM-DD.md`.
- Home Today panel matches the calendar data.
- AI context includes today's agenda.

---

## UF-08 — Approve, edit and delete a memory (Phase 9)

1. During a chat, the AI proposes a memory: "Prefers concise answers with bullet points."
2. The UI shows an approval card. The memory is not saved yet.
3. User approves. The memory appears in Memory with status approved.
4. In a new conversation, answers follow the memory. The context inspector lists it under Memory.
5. User edits the memory text. The next request uses the new text.
6. User deletes the memory. The next request does not include it.

Acceptance:
- No memory is used or stored before approval.
- Rejected proposals are not saved.
- Edit and delete take effect on the next request.

---

## UF-09 — Mark a note private (Phase 9)

1. User opens a sensitive note and turns on Private in Properties.
2. The note shows a private badge in the tree and editor.
3. User asks the AI a question that would match the note. The note does not appear in context or citations. Search still finds it locally.
4. A public note links to the private note. In AI context, the link shows as "private note excluded".
5. User turns Private off. The note can appear in context again after re-index.

Acceptance:
- Private notes never appear in prompt context, chunks, or citations.
- Private notes stay searchable in local FTS.
- Turning private off restores normal context behavior.

---

## UF-10 — AI runtime not running (Phase 7)

1. Ollama is not started. User opens the AI panel and sends a message.
2. App shows a clear state: "Runtime not reachable at 127.0.0.1:11434", with steps to start Ollama or open AI settings.
3. User can still edit notes, search, plan tasks and use the calendar.
4. User starts Ollama and clicks Retry. Model list loads and chat works.

Acceptance:
- No crash, no stacked error toasts.
- Clear next steps in the message.
- No network call to any address other than the configured runtime.

---

## UF-11 — Find a note with search (Phase 6)

1. User presses `Cmd+Shift+F` and types "data collection".
2. Results show notes, tasks and projects, with highlighted snippets.
3. User filters by Type: Note and by project.
4. User selects a result with arrow keys and presses Enter. The note opens in the focused pane.
5. Alternatively, `Cmd+K` and typing part of a title jumps to the note quickly.

Acceptance:
- Search works offline on 10,000 notes in <= 150 ms p95.
- Filters combine correctly.
- Enter opens the correct note.

---

## UF-12 — Rebuild the index (Phases 2, 10)

1. User deletes the SQLite database file and restarts the app.
2. App recreates the schema and scans the vault.
3. Notes, FTS, links and tasks linked by note path are restored. Note text is identical.
4. When embeddings exist (Phase 10), the queue rebuilds vectors in the background and the status bar shows progress.

Acceptance:
- Note text and search results match the state before deletion.
- The user can keep working while the index rebuilds.

---

## UF-13 — Explore the graph (Phase 11, P1)

1. User opens Graph. Nodes for notes, projects and tags show with link edges.
2. User filters by project and searches a node name.
3. User clicks a node. The note opens; the right panel shows a local graph of its neighbors.

Acceptance:
- Graph edges match the `links` table.
- 2,000 nodes open in <= 2 s.
- Click opens the correct note.

---

## UF-14 — Sketch on a whiteboard (Phase 12, P1)

1. User opens Whiteboards and creates "Architecture sketch".
2. Excalidraw canvas opens. User draws boxes, arrows and text labels.
3. Scene autosaves as `.excalidraw` JSON in the vault.
4. After restart, the scene opens with the same content.
5. (P2) Text labels can enter AI context through the index.

Acceptance:
- Scene persists across restarts.
- Files are readable Excalidraw JSON.

---

## UF-15 — Record a meeting and get action items (Phase 13, P1)

1. User opens Audio and starts recording. Microphone permission is requested once.
2. Recording saves to `recordings/` in the vault.
3. User stops. App transcribes locally with timestamps and saves a transcript note linked to the recording.
4. Transcript chunks enter the index.
5. User asks AI to summarize and extract tasks. Proposed tasks appear as approval cards.
6. User approves two tasks. They appear in Tasks with a link to the transcript note.

Acceptance:
- Recording and transcript work offline.
- No task is created without approval.
- The transcript is searchable and usable in AI context.

---

## UF-16 — Conflict when the file changes during an edit (Phase 3)

1. User edits a note in the app. Autosave is pending or the user has unsaved changes.
2. Another program changes and saves the same file.
3. The watcher sees a content hash that differs from the editor base.
4. App shows a conflict dialog: Reload from disk, Keep mine as copy, Cancel.
5. Reload loads the disk version. Keep mine saves the editor text to `Note title (conflict copy).md` and keeps the disk version in the original file.

Acceptance:
- No path silently overwrites user text.
- Both recovery options result in readable Markdown files.
