import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { AiPanel } from "./components/AiPanel";
import { Editor } from "./components/Editor";
import { Explorer } from "./components/Explorer";
import { Rail, type AppView } from "./components/Rail";
import { StatusBar } from "./components/StatusBar";
import { LAYOUT_PRESETS, TopBar, type LayoutPreset } from "./components/TopBar";
import { AILabScreen } from "./components/screens/AILabScreen";
import { AudioWorkspaceScreen } from "./components/screens/AudioWorkspaceScreen";
import { ContextInspectorScreen } from "./components/screens/ContextInspectorScreen";
import { FlashcardsScreen } from "./components/screens/FlashcardsScreen";
import { HomeScreen } from "./components/screens/HomeScreen";
import { KnowledgeGraphScreen } from "./components/screens/KnowledgeGraphScreen";
import { ProjectsScreen } from "./components/screens/ProjectsScreen";
import { SemanticSearchModal } from "./components/screens/SemanticSearchModal";
import { SettingsScreen } from "./components/screens/SettingsScreen";
import { StudyWorkspaceScreen } from "./components/screens/StudyWorkspaceScreen";
import { TasksCalendarScreen } from "./components/screens/TasksCalendarScreen";
import { VersionHistoryScreen } from "./components/screens/VersionHistoryScreen";
import { WhiteboardScreen } from "./components/screens/WhiteboardScreen";
import {
  SAMPLE_CONVERSATIONS,
  SAMPLE_DOCS,
  SAMPLE_FOLDERS,
  SAMPLE_MODELS,
  SAMPLE_RECENTS,
  SAMPLE_WORKSPACES,
  type ChatMessage,
  type Conversation,
  type Doc,
  type Folder,
} from "./data/sample";
import {
  SAMPLE_CONTEXT_SOURCES,
  SAMPLE_EVENTS,
  SAMPLE_FLASHCARDS,
  SAMPLE_HIGHLIGHTS,
  SAMPLE_PROJECTS,
  SAMPLE_RECORDINGS,
  SAMPLE_TASKS,
  SAMPLE_VERSIONS,
  SAMPLE_WHITEBOARD_CARDS,
  type TaskItem,
} from "./data/sampleScreens";
import { clamp, usePersistentState } from "./lib/hooks";
import { backend, isDesktopRuntime } from "./lib/backend";
import { detectActiveLocalProvider } from "./lib/aiProvider";

const VIEW_LABELS: Record<AppView, string> = {
  home: "Home & Daily Briefing",
  workspace: "Workspace Editor",
  projects: "Projects",
  tasks: "Tasks & Calendar",
  graph: "Knowledge Graph",
  whiteboard: "Whiteboard",
  audio: "Audio Workspace",
  "ai-lab": "AI Lab & Models",
  flashcards: "Flashcards & FSRS",
  "study-workspace": "Study Workspace",
  "version-history": "Version History & Diff",
  "context-inspector": "Context Inspector",
  settings: "Settings & Privacy",
};

function ResizeHandle({
  onResize,
  label,
  testId,
}: {
  onResize: (deltaX: number) => void;
  label: string;
  testId: string;
}) {
  const lastX = useRef<number | null>(null);

  return (
    <div
      className="resize-handle"
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      data-testid={testId}
      onPointerDown={(event) => {
        event.preventDefault();
        lastX.current = event.clientX;
        event.currentTarget.setPointerCapture(event.pointerId);
        document.body.classList.add("is-resizing");
      }}
      onPointerMove={(event) => {
        if (lastX.current === null) return;
        const delta = event.clientX - lastX.current;
        lastX.current = event.clientX;
        onResize(delta);
      }}
      onPointerUp={(event) => {
        lastX.current = null;
        document.body.classList.remove("is-resizing");
        try {
          event.currentTarget.releasePointerCapture(event.pointerId);
        } catch {
          /* pointer capture already released */
        }
      }}
      onPointerCancel={() => {
        lastX.current = null;
        document.body.classList.remove("is-resizing");
      }}
    />
  );
}

export default function App() {
  const [theme, setTheme] = usePersistentState<"light" | "dark">("ln:theme", "light");
  const [explorerWidth, setExplorerWidth] = usePersistentState<number>("ln:explorer-width", 268);
  const [aiWidth, setAiWidth] = usePersistentState<number>("ln:ai-width", 372);

  const [activeView, setActiveView] = useState<AppView>("home");
  const [searchOpen, setSearchOpen] = useState(false);

  const [workspaceId, setWorkspaceId] = useState("studio");
  const [folders, setFolders] = useState<Folder[]>(() =>
    isDesktopRuntime() ? [] : SAMPLE_FOLDERS,
  );
  const [docs, setDocs] = useState<Doc[]>(() =>
    isDesktopRuntime() ? [] : SAMPLE_DOCS,
  );
  const [openTabs, setOpenTabs] = useState<string[]>(() =>
    isDesktopRuntime() ? [] : ["ch3", "data-plan", "reading-list"],
  );
  const [activeDocId, setActiveDocId] = useState<string | null>(() =>
    isDesktopRuntime() ? null : "ch3",
  );
  const [saveState, setSaveState] = useState<"saved" | "saving">("saved");

  const [tasks, setTasks] = useState<TaskItem[]>(() =>
    isDesktopRuntime() ? [] : SAMPLE_TASKS,
  );
  const [events, setEvents] = useState(() =>
    isDesktopRuntime() ? [] : SAMPLE_EVENTS,
  );
  const [flashcardDueCount, setFlashcardDueCount] = useState(() =>
    isDesktopRuntime() ? 0 : SAMPLE_FLASHCARDS.length,
  );

  const [explorerOpen, setExplorerOpen] = useState<boolean>(() => window.innerWidth >= 860);
  const [aiOpen, setAiOpen] = useState<boolean>(() => window.innerWidth >= 1180);

  const [selectedModelId, setSelectedModelId] = usePersistentState<string>(
    "ln:model",
    SAMPLE_MODELS[0].id,
  );
  const [conversations, setConversations] = useState<Conversation[]>(() =>
    isDesktopRuntime()
      ? [
          {
            id: "conv-default",
            title: "New conversation",
            updatedLabel: "Just now",
            messages: [
              {
                id: "m-welcome",
                role: "assistant",
                content:
                  "Ask a question about your active document. Messages are sent strictly to your local Ollama runtime at 127.0.0.1:11434.",
                isPreview: false,
                sources: [],
              },
            ],
          },
        ]
      : SAMPLE_CONVERSATIONS,
  );
  const [activeConversationId, setActiveConversationId] = useState<string>(() =>
    isDesktopRuntime() ? "conv-default" : SAMPLE_CONVERSATIONS[0].id,
  );

  const [folderModalOpen, setFolderModalOpen] = useState(false);
  const [folderName, setFolderName] = useState("");

  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);
  const saveTimer = useRef<number | null>(null);

  const activeDoc = docs.find((doc) => doc.id === activeDocId);
  const workspace = SAMPLE_WORKSPACES.find((w) => w.id === workspaceId) ?? SAMPLE_WORKSPACES[0];
  const currentPreset: LayoutPreset | null =
    LAYOUT_PRESETS.find((preset) => preset.explorer === explorerOpen && preset.ai === aiOpen) ?? null;

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  useEffect(() => {
    return () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
      if (saveTimer.current) window.clearTimeout(saveTimer.current);
      document.body.classList.remove("is-resizing");
    };
  }, []);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setSearchOpen(false);
        setFolderModalOpen(false);
        return;
      }
      if (!(event.metaKey || event.ctrlKey)) return;
      if (event.key === "\\") {
        event.preventDefault();
        setExplorerOpen((value) => !value);
      } else if (event.key.toLowerCase() === "j") {
        event.preventDefault();
        setAiOpen((value) => !value);
      } else if (event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen((value) => !value);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

  useEffect(() => {
    if (!isDesktopRuntime()) return;
    let cancelled = false;
    (async () => {
      try {
        const [health, info, integrity, dbTasks, dbEvents, dbFolders, dbDocs] = await Promise.all([
          backend.healthCheck(),
          backend.dbInfo(),
          backend.dbIntegrityCheck(),
          backend.listTasks(workspaceId).catch(() => []),
          backend.listEvents(workspaceId).catch(() => []),
          backend.listFolders(workspaceId).catch(() => []),
          backend.listDocuments(workspaceId).catch(() => []),
        ]);
        if (cancelled) return;
        setFolders(dbFolders.map((f) => ({ id: f.id, name: f.name, parentId: f.parent_id })));
        const loadedDocs: Doc[] = await Promise.all(
          dbDocs.map(async (meta) => {
            try {
              const [, content] = await backend.readDocument(meta.id);
              return {
                id: meta.id,
                title: meta.title,
                kind: meta.kind,
                folderId: meta.folder_id ?? "inbox",
                content,
                updatedLabel: "On disk",
                starred: meta.starred,
                isPrivate: meta.is_private,
              };
            } catch {
              return {
                id: meta.id,
                title: meta.title,
                kind: meta.kind,
                folderId: meta.folder_id ?? "inbox",
                content: "",
                updatedLabel: "Missing on disk",
                starred: meta.starred,
                isPrivate: meta.is_private,
              };
            }
          }),
        );
        if (cancelled) return;
        setDocs(loadedDocs);
        setTasks(
          dbTasks.map((t) => ({
            id: t.id,
            title: t.title,
            group: "today",
            priority: t.priority,
            dueLabel: t.due_date ?? "Today",
            done: t.done,
            projectId: t.project_id ?? undefined,
            docId: t.doc_id ?? undefined,
          })),
        );
        setEvents(
          dbEvents.map((ev) => ({
            id: ev.id,
            day: Number(ev.start_iso.slice(8, 10)) || 22,
            time: ev.start_iso.slice(11, 16) || "09:00",
            title: ev.title,
            kind: ev.kind,
          })),
        );
        showToast(
          `Desktop backend ready (${health.runtime}, schema v${info.schema_version}, SQLite: ${integrity}).`,
        );
      } catch (err) {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : String(err);
        showToast(`Backend initialization error: ${msg}`);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [showToast, workspaceId]);

  const openDoc = useCallback((id: string) => {
    setOpenTabs((prev) => (prev.includes(id) ? prev : [...prev, id]));
    setActiveDocId(id);
    setActiveView("workspace");
  }, []);

  const navigate = useCallback((view: string) => {
    setActiveView(view as AppView);
  }, []);

  function closeTab(id: string) {
    const index = openTabs.indexOf(id);
    const nextTabs = openTabs.filter((tab) => tab !== id);
    setOpenTabs(nextTabs);
    if (activeDocId === id) {
      const nextActive = nextTabs[Math.min(Math.max(index, 0), nextTabs.length - 1)] ?? null;
      setActiveDocId(nextActive);
    }
  }

  const changeDoc = useCallback((id: string, patch: Partial<Doc>) => {
    setDocs((prev) =>
      prev.map((doc) =>
        doc.id === id ? { ...doc, ...patch, updatedLabel: "Just now" } : doc,
      ),
    );
    setSaveState("saving");
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      if (isDesktopRuntime() && patch.content !== undefined) {
        backend
          .updateDocument(id, patch.content)
          .then(() => setSaveState("saved"))
          .catch((err) => {
            setSaveState("saved");
            showToast(`Save failed: ${err instanceof Error ? err.message : String(err)}`);
          });
      } else {
        setSaveState("saved");
      }
    }, 600);
  }, [showToast]);

  function createDoc() {
    const id = `doc-${Date.now()}`;
    const newDoc: Doc = {
      id,
      title: "Untitled document",
      kind: "document",
      folderId: "inbox",
      content: "",
      updatedLabel: "Just now",
    };
    setDocs((prev) => [newDoc, ...prev]);
    setOpenTabs((prev) => [...prev, id]);
    setActiveDocId(id);
    setActiveView("workspace");
    if (isDesktopRuntime()) {
      backend
        .createDocument(
          {
            id,
            workspace_id: workspaceId,
            folder_id: "inbox",
            project_id: null,
            title: newDoc.title,
            kind: "document",
            content_path: `inbox/${id}.md`,
            is_private: false,
            starred: false,
          },
          "",
        )
        .then(() => showToast("Document created on disk and in SQLite."))
        .catch((err) =>
          showToast(`Create failed: ${err instanceof Error ? err.message : String(err)}`),
        );
    } else {
      showToast("New document created (browser preview state).");
    }
  }

  function createFolder(event: FormEvent) {
    event.preventDefault();
    const name = folderName.trim();
    if (!name) return;
    const id = `folder-${Date.now()}`;
    setFolders((prev) => [...prev, { id, name, parentId: null }]);
    setFolderName("");
    setFolderModalOpen(false);
    if (isDesktopRuntime()) {
      backend
        .createFolder(id, workspaceId, null, name)
        .then(() => showToast(`Folder “${name}” saved to SQLite.`))
        .catch((err) => {
          setFolders((prev) => prev.filter((f) => f.id !== id));
          showToast(`Failed to save folder: ${err instanceof Error ? err.message : String(err)}`);
        });
    } else {
      showToast(`Folder “${name}” created (browser preview state).`);
    }
  }

  function toggleTask(id: string) {
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, done: !t.done } : t)));
    if (isDesktopRuntime()) {
      backend.toggleTask(id).catch((err) => {
        setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, done: !t.done } : t)));
        showToast(`Failed to persist task toggle: ${err instanceof Error ? err.message : String(err)}`);
      });
    }
  }

  function addTask(title: string) {
    const id = `t-${Date.now()}`;
    const newTask: TaskItem = {
      id,
      title,
      group: "today",
      priority: "medium",
      dueLabel: "Today",
      done: false,
    };
    setTasks((prev) => [newTask, ...prev]);
    if (isDesktopRuntime()) {
      backend
        .createTask({
          id,
          workspace_id: workspaceId,
          project_id: null,
          doc_id: null,
          title,
          priority: "medium",
          due_date: null,
          done: false,
        })
        .then(() => showToast("Task saved to SQLite."))
        .catch((err) => {
          setTasks((prev) => prev.filter((t) => t.id !== id));
          showToast(`Failed to save task: ${err instanceof Error ? err.message : String(err)}`);
        });
    } else {
      showToast("Task added (browser preview state — run `npm run tauri dev` for SQLite persistence).");
    }
  }

  function togglePrivacy(docId: string) {
    setDocs((prev) =>
      prev.map((d) => (d.id === docId ? { ...d, isPrivate: !d.isPrivate } : d)),
    );
    showToast("Privacy setting updated (sample state).");
  }

  function restoreVersion(content: string, version: string) {
    if (!activeDocId) return;
    changeDoc(activeDocId, { content });
    setActiveView("workspace");
    showToast(`Restored ${version} into active editor (sample state).`);
  }

  function applyPreset(preset: LayoutPreset) {
    setExplorerOpen(preset.explorer);
    setAiOpen(preset.ai);
    setActiveView("workspace");
    showToast(`Layout: ${preset.label}`);
  }

  function handleResizeExplorer(delta: number) {
    setExplorerWidth((prev) => {
      const maxByWindow = Math.max(
        216,
        Math.min(360, window.innerWidth - (aiOpen ? aiWidth : 0) - 360),
      );
      return clamp(prev + delta, 216, maxByWindow);
    });
  }

  function handleResizeAi(delta: number) {
    setAiWidth((prev) => {
      const maxByWindow = Math.max(
        300,
        Math.min(540, window.innerWidth - (explorerOpen ? explorerWidth : 0) - 360),
      );
      return clamp(prev - delta, 300, maxByWindow);
    });
  }

  function selectModel(id: string) {
    setSelectedModelId(id);
    showToast(`Selected ${id} (visual preview state only).`);
  }

  function newConversation() {
    const id = `conv-${Date.now()}`;
    const conversation: Conversation = {
      id,
      title: "New conversation",
      updatedLabel: "Just now",
      messages: [
        {
          id: `m-${Date.now()}`,
          role: "assistant",
          content:
            "Ask a question about the active note, project or tasks. Answers will use your local workspace context once the AI phase is connected.",
          isPreview: true,
          sources: [],
        },
      ],
    };
    setConversations((prev) => [conversation, ...prev]);
    setActiveConversationId(id);
  }

  const sendMessage = useCallback(
    (text: string) => {
      const now = Date.now();
      const userMessage: ChatMessage = { id: `m-${now}-u`, role: "user", content: text };
      const pendingId = `m-${now}-a`;
      const pendingMessage: ChatMessage = {
        id: pendingId,
        role: "assistant",
        content: `Thinking with ${selectedModelId}…`,
        isPreview: false,
        sources: [],
      };
      setConversations((prev) =>
        prev.map((conversation) => {
          if (conversation.id !== activeConversationId) return conversation;
          const title =
            conversation.title === "New conversation"
              ? text.slice(0, 32) + (text.length > 32 ? "…" : "")
              : conversation.title;
          return {
            ...conversation,
            title,
            updatedLabel: "Just now",
            messages: [...conversation.messages, userMessage, pendingMessage],
          };
        }),
      );

      const contextBlock =
        activeDoc && !activeDoc.isPrivate
          ? `Active document ("${activeDoc.title}"):\n${activeDoc.content.slice(0, 3000)}`
          : "No active shared document (private notes are excluded).";

      detectActiveLocalProvider(selectedModelId)
        .then(async (detected) => {
          if (!detected) {
            throw new Error(
              "No local AI runtime is running. Start LM Studio (127.0.0.1:1234) or Ollama (127.0.0.1:11434).",
            );
          }
          const reply = await detected.provider.chat({
            model: detected.model,
            messages: [
              {
                role: "system",
                content: `You are LocalNote's offline local assistant. Answer concisely using only this authorized workspace context:\n\n${contextBlock}`,
              },
              { role: "user", content: text },
            ],
          });
          setConversations((prev) =>
            prev.map((c) =>
              c.id !== activeConversationId
                ? c
                : {
                    ...c,
                    messages: c.messages.map((m) =>
                      m.id === pendingId
                        ? {
                            ...m,
                            content: reply || "(Empty response from local model)",
                            sources:
                              activeDoc && !activeDoc.isPrivate
                                ? [{ id: `src-${now}`, title: activeDoc.title, kind: "note", docId: activeDoc.id }]
                                : [],
                          }
                        : m,
                    ),
                  },
            ),
          );
        })
        .catch((err) => {
          const msg = err instanceof Error ? err.message : String(err);
          setConversations((prev) =>
            prev.map((c) =>
              c.id !== activeConversationId
                ? c
                : {
                    ...c,
                    messages: c.messages.map((m) =>
                      m.id === pendingId
                        ? {
                            ...m,
                            content: `Local AI error: ${msg}`,
                          }
                        : m,
                    ),
                  },
            ),
          );
        });
    },
    [activeConversationId, activeDoc, selectedModelId],
  );

  const topbarTitle =
    activeView === "workspace" ? activeDoc?.title ?? "" : VIEW_LABELS[activeView];

  return (
    <>
      <div className="app">
        <Rail
          activeView={activeView}
          onSelectView={setActiveView}
          onOpenSearch={() => setSearchOpen(true)}
        />
        <div className="app-body">
          <TopBar
            workspaceName={workspace.name}
            activeTitle={topbarTitle}
            theme={theme}
            explorerOpen={explorerOpen}
            aiOpen={aiOpen}
            currentPreset={currentPreset}
            onToggleExplorer={() => setExplorerOpen((value) => !value)}
            onToggleTheme={() => setTheme(theme === "light" ? "dark" : "light")}
            onToggleAi={() => setAiOpen((value) => !value)}
            onApplyPreset={applyPreset}
          />

          <div className="workspace">
            {activeView === "workspace" && explorerOpen ? (
              <>
                <Explorer
                  width={explorerWidth}
                  activeDocId={activeDocId}
                  docs={docs}
                  folders={folders}
                  recents={isDesktopRuntime() ? docs.slice(0, 5).map((d) => d.id) : SAMPLE_RECENTS}
                  workspaceId={workspaceId}
                  workspaces={
                    isDesktopRuntime()
                      ? [{ id: workspaceId, name: workspace.name, detail: `Local folder · ${docs.length} files` }]
                      : SAMPLE_WORKSPACES
                  }
                  onOpenDoc={openDoc}
                  onWorkspaceChange={(id) => {
                    setWorkspaceId(id);
                    showToast("Workspace switched (sample data).");
                  }}
                  onCreateDoc={createDoc}
                  onCreateFolder={() => {
                    setFolderName("");
                    setFolderModalOpen(true);
                  }}
                />
                <ResizeHandle
                  label="Resize explorer"
                  testId="resize-explorer"
                  onResize={handleResizeExplorer}
                />
              </>
            ) : null}

            {activeView === "workspace" ? (
              <Editor
                docs={docs}
                folders={folders}
                activeDocId={activeDocId}
                activeDoc={activeDoc}
                openTabs={openTabs}
                saveState={saveState}
                onOpenDoc={openDoc}
                onCloseTab={closeTab}
                onCreateDoc={createDoc}
                onChangeDoc={changeDoc}
              />
            ) : null}

            {activeView === "home" ? (
              <HomeScreen
                docs={docs}
                tasks={tasks}
                flashcardDueCount={flashcardDueCount}
                onToggleTask={toggleTask}
                onOpenDoc={openDoc}
                onCreateDoc={createDoc}
                onNavigate={navigate}
                onOpenSearch={() => setSearchOpen(true)}
              />
            ) : null}

            {activeView === "projects" ? (
              <ProjectsScreen
                projects={isDesktopRuntime() ? [] : SAMPLE_PROJECTS}
                docs={docs}
                onOpenDoc={openDoc}
                onToast={showToast}
              />
            ) : null}

            {activeView === "tasks" ? (
              <TasksCalendarScreen
                tasks={tasks}
                events={events}
                onToggleTask={toggleTask}
                onAddTask={addTask}
                onOpenDoc={openDoc}
              />
            ) : null}

            {activeView === "whiteboard" ? (
              <WhiteboardScreen initialCards={isDesktopRuntime() ? [] : SAMPLE_WHITEBOARD_CARDS} onOpenDoc={openDoc} />
            ) : null}

            {activeView === "graph" ? (
              <KnowledgeGraphScreen docs={docs} onOpenDoc={openDoc} />
            ) : null}

            {activeView === "ai-lab" ? (
              <AILabScreen
                models={SAMPLE_MODELS}
                selectedModelId={selectedModelId}
                onSelectModel={selectModel}
                onToast={showToast}
              />
            ) : null}

            {activeView === "settings" ? (
              <SettingsScreen
                theme={theme}
                docs={docs}
                onToggleTheme={() => setTheme(theme === "light" ? "dark" : "light")}
                onTogglePrivacy={togglePrivacy}
                onToast={showToast}
              />
            ) : null}

            {activeView === "audio" ? (
              <AudioWorkspaceScreen
                recordings={isDesktopRuntime() ? [] : SAMPLE_RECORDINGS}
                onOpenDoc={openDoc}
                onToast={showToast}
              />
            ) : null}

            {activeView === "flashcards" ? (
              <FlashcardsScreen
                cards={isDesktopRuntime() ? [] : SAMPLE_FLASHCARDS}
                onOpenDoc={openDoc}
                onCompleteCount={setFlashcardDueCount}
              />
            ) : null}

            {activeView === "version-history" ? (
              <VersionHistoryScreen
                docTitle={activeDoc?.title ?? "Untitled"}
                versions={isDesktopRuntime() ? [] : SAMPLE_VERSIONS}
                onRestore={restoreVersion}
              />
            ) : null}

            {activeView === "context-inspector" ? (
              <ContextInspectorScreen
                initialSources={
                  isDesktopRuntime()
                    ? [
                        ...docs.map((d) => ({
                          id: d.id,
                          title: d.title,
                          kind: "note" as const,
                          tokens: Math.max(1, Math.ceil(d.content.length / 4)),
                          included: !d.isPrivate,
                          reason: d.isPrivate ? "Private note" : undefined,
                          docId: d.id,
                        })),
                        ...tasks
                          .filter((t) => !t.done)
                          .map((t) => ({
                            id: t.id,
                            title: t.title,
                            kind: "task" as const,
                            tokens: Math.max(1, Math.ceil(t.title.length / 4)),
                            included: true,
                          })),
                      ]
                    : SAMPLE_CONTEXT_SOURCES
                }
                onOpenDoc={openDoc}
              />
            ) : null}

            {activeView === "study-workspace" ? (
              <StudyWorkspaceScreen
                doc={activeDoc}
                highlights={isDesktopRuntime() ? [] : SAMPLE_HIGHLIGHTS}
                onOpenFlashcards={() => setActiveView("flashcards")}
                onOpenDoc={openDoc}
              />
            ) : null}

            {activeView === "workspace" && aiOpen ? (
              <>
                <ResizeHandle
                  label="Resize AI panel"
                  testId="resize-ai"
                  onResize={handleResizeAi}
                />
                <AiPanel
                  width={aiWidth}
                  models={SAMPLE_MODELS}
                  selectedModelId={selectedModelId}
                  onSelectModel={selectModel}
                  conversations={conversations}
                  activeConversationId={activeConversationId}
                  onSelectConversation={setActiveConversationId}
                  onNewConversation={newConversation}
                  onSendMessage={sendMessage}
                  activeDocTitle={activeDoc?.title ?? ""}
                  onOpenDoc={openDoc}
                  onClose={() => setAiOpen(false)}
                  onToast={showToast}
                />
              </>
            ) : null}
          </div>

          <StatusBar modelId={selectedModelId} saveState={saveState} />
        </div>
      </div>

      <SemanticSearchModal
        open={searchOpen}
        docs={docs}
        tasks={tasks}
        projects={SAMPLE_PROJECTS}
        onClose={() => setSearchOpen(false)}
        onOpenDoc={openDoc}
        onNavigate={navigate}
      />

      {folderModalOpen ? (
        <div
          className="modal-scrim"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setFolderModalOpen(false);
          }}
        >
          <form
            className="ln-modal"
            role="dialog"
            aria-modal="true"
            aria-label="New folder"
            onSubmit={createFolder}
          >
            <div className="ln-modal-head">
              <div>
                <h3 className="ln-modal-title">New folder</h3>
                <p className="ln-modal-desc">Folders group documents in the workspace explorer.</p>
              </div>
              <button
                type="button"
                className="ln-btn ln-btn--ghost ln-btn--icon ln-btn--sm"
                aria-label="Close dialog"
                onClick={() => setFolderModalOpen(false)}
              >
                <X size={15} />
              </button>
            </div>
            <div className="ln-modal-body">
              <div className="ln-field">
                <label className="ln-label" htmlFor="new-folder-name">
                  Folder name
                </label>
                <input
                  id="new-folder-name"
                  className="ln-input"
                  autoFocus
                  data-testid="folder-name-input"
                  placeholder="For example: Research"
                  value={folderName}
                  onChange={(event) => setFolderName(event.target.value)}
                />
                <span className="ln-hint">Sample data only. Nothing is written to disk in this phase.</span>
              </div>
            </div>
            <div className="ln-modal-foot">
              <button
                type="button"
                className="ln-btn ln-btn--ghost"
                data-testid="folder-cancel"
                onClick={() => setFolderModalOpen(false)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="ln-btn ln-btn--primary"
                data-testid="folder-create"
                disabled={folderName.trim() === ""}
              >
                Create folder
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {toast ? (
        <div className="app-toast" role="status" aria-live="polite">
          {toast}
        </div>
      ) : null}
    </>
  );
}
