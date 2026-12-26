import { lazy, Suspense, useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { X } from "lucide-react";
const AiPanel = lazy(() => import("./components/AiPanel").then((m) => ({ default: m.AiPanel })));
import { Editor } from "./components/Editor";
import { Explorer } from "./components/Explorer";
import { Rail, type AppView } from "./components/Rail";
import { ResizeHandle } from "./components/ResizeHandle";
import { StatusBar } from "./components/StatusBar";
import { LAYOUT_PRESETS, TopBar, type LayoutPreset } from "./components/TopBar";
import { VaultLauncher } from "./components/VaultLauncher";
import type { DraftBlock } from "./components/screens/PlannerScreen";
const PlannerScreen = lazy(() =>
  import("./components/screens/PlannerScreen").then((m) => ({ default: m.PlannerScreen })),
);
const CanvasScreen = lazy(() =>
  import("./components/screens/CanvasScreen").then((m) => ({ default: m.CanvasScreen })),
);
import { MonitorScreen } from "./features/monitoring/MonitorScreen";
import { LabSystemsScreen } from "./features/monitoring/LabSystemsScreen";
import { GoalsScreen } from "./features/goals/GoalsScreen";
import { isAiPlannedTask } from "./lib/studyPlanner";
function domainToTaskCategory(domain: string) {
  if (domain === "study" || domain === "flashcards") return "research" as const;
  if (domain === "project") return "document_prep" as const;
  return "follow_up" as const;
}
import { AILabScreen } from "./components/screens/AILabScreen";
import { ContextInspectorScreen } from "./components/screens/ContextInspectorScreen";
import { isCardDue } from "./components/screens/FlashcardsScreen";
import { HomeScreen } from "./components/screens/HomeScreen";
import { SemanticSearchModal } from "./components/screens/SemanticSearchModal";
import { SettingsScreen } from "./components/screens/SettingsScreen";
import { StudyWorkspaceScreen } from "./components/screens/StudyWorkspaceScreen";
import { TasksCalendarScreen } from "./components/screens/TasksCalendarScreen";
import type {
  ChatMessage,
  Conversation,
  Doc,
  Folder,
} from "./types/models";
import type {
  CalendarEvent,
  FlashcardItem,
  ProjectItem,
  TaskItem,
} from "./types/screens";
import { clamp, usePersistentState } from "./lib/hooks";
import { formatError } from "./lib/format";
import { useTasks } from "./hooks/useTasks";
import { backend, isDesktopRuntime } from "./lib/backend";
import {
  createLMStudioProvider,
  createOllamaProvider,
  detectActiveLocalProvider,
  diagnoseLocalAI,
} from "./lib/aiProvider";
import { listen } from "@tauri-apps/api/event";

const VIEW_LABELS: Record<AppView, string> = {
  home: "Home & Daily Briefing",
  workspace: "Workspace Editor",
  tasks: "Tasks & Calendar",
  graph: "Knowledge Graph",
  whiteboard: "Whiteboard",
  "ai-lab": "AI Lab & Models",
  flashcards: "Flashcards & FSRS",
  "study-workspace": "Study Workspace",
  planner: "AI Routine Planner",
  monitor: "LTM Monitor",
  lab: "Lab & Systems",
  goals: "Goals (LTM & CART)",
  "version-history": "Version History & Diff",
  "context-inspector": "Context Inspector",
  settings: "Settings & Privacy",
};

export default function App() {
  const [theme, setTheme] = usePersistentState<"light" | "dark">("ln:theme", "light");
  const [explorerWidth, setExplorerWidth] = usePersistentState<number>("ln:explorer-width", 268);
  const [aiWidth, setAiWidth] = usePersistentState<number>("ln:ai-width", 372);

  const [activeView, setActiveView] = useState<AppView>("home");
  const [searchOpen, setSearchOpen] = useState(false);

  const [workspaceId, setWorkspaceId] = useState<string>("");
  const [vaultsChecked, setVaultsChecked] = useState<boolean>(() => !isDesktopRuntime());
  const [vaultLauncherOpen, setVaultLauncherOpen] = useState<boolean>(false);
  const [desktopWorkspaces, setDesktopWorkspaces] = useState<
    { id: string; name: string; detail: string }[]
  >([]);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [docs, setDocs] = useState<Doc[]>([]);
  const [openTabs, setOpenTabs] = useState<string[]>([]);
  const [activeDocId, setActiveDocId] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<"saved" | "saving">("saved");
  const [schemaVersion, setSchemaVersion] = useState<number | undefined>(undefined);
  const [aiOnline, setAiOnline] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiGenerating, setAiGenerating] = useState(false);
  const aiAbortRef = useRef<AbortController | null>(null);

  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [flashcards, setFlashcards] = useState<FlashcardItem[]>(() => {
    try {
      const raw = window.localStorage.getItem("ln:flashcards");
      if (raw) return JSON.parse(raw) as FlashcardItem[];
    } catch {
      /* ignore */
    }
    return [];
  });
  const [contextOverrides, setContextOverrides] = useState<Record<string, boolean>>({});
  const flashcardDueCount = flashcards.filter(isCardDue).length;

  useEffect(() => {
    if (!isDesktopRuntime()) return;
    let cancelled = false;
    backend
      .getSetting(`context_overrides:${workspaceId}`)
      .then((raw) => {
        if (cancelled) return;
        if (!raw) {
          setContextOverrides({});
          return;
        }
        const parsed = JSON.parse(raw) as Record<string, boolean>;
        setContextOverrides(parsed && typeof parsed === "object" ? parsed : {});
      })
      .catch(() => {
        if (!cancelled) setContextOverrides({});
      });
    return () => {
      cancelled = true;
    };
  }, [workspaceId]);

  useEffect(() => {
    if (!isDesktopRuntime()) return;
    let cancelled = false;
    backend
      .getSetting(`flashcards:${workspaceId}`)
      .then((raw) => {
        if (cancelled) return;
        if (!raw) {
          setFlashcards([]);
          return;
        }
        const parsed = JSON.parse(raw) as FlashcardItem[];
        setFlashcards(Array.isArray(parsed) ? parsed : []);
      })
      .catch(() => {
        if (!cancelled) setFlashcards([]);
      });
    return () => {
      cancelled = true;
    };
  }, [workspaceId]);

  const persistFlashcards = useCallback(
    (next: FlashcardItem[]) => {
      setFlashcards(next);
      try {
        window.localStorage.setItem("ln:flashcards", JSON.stringify(next));
      } catch {
        /* ignore */
      }
      if (isDesktopRuntime()) {
        backend.setSetting(`flashcards:${workspaceId}`, JSON.stringify(next)).catch(() => {});
      }
    },
    [workspaceId],
  );

  const addFlashcard = useCallback(
    (deck: string, front: string, back: string, sourceDocId?: string) => {
      const card: FlashcardItem = {
        id: `fc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        deck,
        front,
        back,
        interval: "New",
        ease: 2.5,
        intervalDays: 0,
        reps: 0,
        nextDueAt: new Date().toISOString(),
        sourceDocId,
      };
      persistFlashcards([card, ...flashcards]);
      showToast("Flashcard added to FSRS queue.");
    },
    [flashcards, persistFlashcards], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const [explorerOpen, setExplorerOpen] = useState<boolean>(() => window.innerWidth >= 860);
  const [aiOpen, setAiOpen] = useState<boolean>(() => window.innerWidth >= 1440);

  const [selectedModelId, setSelectedModelId] = usePersistentState<string>("ln:model", "");
  const [liveModels, setLiveModels] = useState<
    { id: string; label: string; meta: string }[]
  >([]);
  const [conversations, setConversations] = useState<Conversation[]>(() => [
    {
      id: "conv-default",
      title: "New conversation",
      updatedLabel: "Just now",
      messages: [
        {
          id: "m-welcome",
          role: "assistant",
          content:
            "Ask a question about your active document. Messages stay on your device via local LM Studio (127.0.0.1:1234) or Ollama (127.0.0.1:11434).",
          isPreview: false,
          sources: [],
        },
      ],
    },
  ]);
  const [activeConversationId, setActiveConversationId] = useState<string>("conv-default");

  // Persist AI conversations to SQLite on desktop so chat history survives restarts.
  useEffect(() => {
    if (!isDesktopRuntime()) return;
    let cancelled = false;
    backend
      .getSetting(`ai_conversations:${workspaceId}`)
      .then((raw) => {
        if (cancelled) return;
        if (!raw) {
          setConversations([
            {
              id: "conv-default",
              title: "New conversation",
              updatedLabel: "Just now",
              messages: [
                {
                  id: "m-welcome",
                  role: "assistant",
                  content:
                    "Ask a question about your active document. Messages stay on your device via local LM Studio (127.0.0.1:1234) or Ollama (127.0.0.1:11434).",
                  isPreview: false,
                  sources: [],
                },
              ],
            },
          ]);
          setActiveConversationId("conv-default");
          return;
        }
        const parsed = JSON.parse(raw) as Conversation[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setConversations(parsed);
          setActiveConversationId(parsed[0].id);
        }
      })
      .catch(() => {
        /* keep initial conversation */
      });
    return () => {
      cancelled = true;
    };
  }, [workspaceId]);

  useEffect(() => {
    if (!isDesktopRuntime()) return;
    const timer = window.setTimeout(() => {
      backend
        .setSetting(`ai_conversations:${workspaceId}`, JSON.stringify(conversations))
        .catch(() => {
          /* ignore */
        });
    }, 700);
    return () => window.clearTimeout(timer);
  }, [conversations, workspaceId]);

  const [folderModalOpen, setFolderModalOpen] = useState(false);
  const [folderName, setFolderName] = useState("");

  const [toast, setToast] = useState<string | null>(null);
  const [vaultSyncTick, setVaultSyncTick] = useState(0);
  const toastTimer = useRef<number | null>(null);
  const saveTimersRef = useRef<Map<string, number>>(new Map());
  const pendingPatchesRef = useRef<Map<string, Partial<Doc>>>(new Map());

  const activeDoc = docs.find((doc) => doc.id === activeDocId);
  const workspace =
    desktopWorkspaces.find((w) => w.id === workspaceId) ?? {
      id: workspaceId,
      name: "LocalNote",
      detail: `Local folder · ${docs.length} files`,
    };
  const currentPreset: LayoutPreset | null =
    LAYOUT_PRESETS.find((preset) => preset.explorer === explorerOpen && preset.ai === aiOpen) ?? null;

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  useEffect(() => {
    return () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
      saveTimersRef.current.forEach((timer) => window.clearTimeout(timer));
      saveTimersRef.current.clear();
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
    const isError = /fail|error|unavailable|blocked/i.test(message);
    toastTimer.current = window.setTimeout(() => setToast(null), isError ? 5000 : 2400);
  }, []);

  useEffect(() => {
    if (!isDesktopRuntime()) return;
    let unlisten: (() => void) | undefined;
    listen<string>("vault-changed", (event) => {
      if (!event.payload || event.payload === workspaceId) {
        setVaultSyncTick((n) => n + 1);
      }
    })
      .then((fn) => {
        unlisten = fn;
      })
      .catch(() => {
        /* ignore outside Tauri */
      });
    return () => {
      unlisten?.();
    };
  }, [workspaceId]);

  // Whenever the active vault changes, re-index new/deleted files and move the live watcher to it.
  useEffect(() => {
    if (!isDesktopRuntime() || !workspaceId) return;
    backend.setSetting("last_workspace_id", workspaceId).catch(() => {});
    backend
      .syncVaultFromDisk(workspaceId)
      .then(() => setVaultSyncTick((n) => n + 1))
      .catch(() => {
        /* ignore if workspace is missing on disk */
      });
  }, [workspaceId]);

  useEffect(() => {
    if (!isDesktopRuntime()) return;
    let cancelled = false;
    (async () => {
      try {
        if (!workspaceId) {
          const [dbWorkspaces, lastId] = await Promise.all([
            backend.listWorkspaces(),
            backend.getSetting("last_workspace_id").catch(() => null),
          ]);
          if (cancelled) return;
          setDesktopWorkspaces(
            dbWorkspaces.map((w) => ({
              id: w.id,
              name: w.name,
              detail: w.root_path,
            })),
          );
          const matched = lastId ? dbWorkspaces.find((w) => w.id === lastId) : undefined;
          const initial = matched ?? dbWorkspaces[0];
          if (initial) {
            setWorkspaceId(initial.id);
          }
          setVaultsChecked(true);
          return;
        }
        const [health, info, integrity, dbWorkspaces, dbTasks, dbEvents, dbFolders, dbDocs, dbProjects] = await Promise.all([
          backend.healthCheck(),
          backend.dbInfo(),
          backend.dbIntegrityCheck(),
          backend.listWorkspaces(),
          backend.listTasks(workspaceId),
          backend.listEvents(workspaceId),
          backend.listFolders(workspaceId),
          backend.listDocuments(workspaceId),
          backend.listProjects(workspaceId),
        ]);
        if (cancelled) return;
        setDesktopWorkspaces(
          dbWorkspaces.map((w) => ({
            id: w.id,
            name: w.name,
            detail: w.root_path,
          })),
        );
        if (cancelled) return;
        setProjects(
          dbProjects.map((p) => ({
            id: p.id,
            name: p.name,
            description: p.description,
            status: p.status,
            progress: p.progress,
            updatedLabel: "Saved locally",
            docIds: dbDocs.filter((d) => d.project_id === p.id).map((d) => d.id),
            milestones: 0,
            milestonesDone: 0,
            color: "accent" as const,
          })),
        );
        setFolders(dbFolders.map((f) => ({ id: f.id, name: f.name, parentId: f.parent_id })));
        const loadedDocs: Doc[] = await Promise.all(
          dbDocs.map(async (meta) => {
            const ext = meta.content_path.split(".").pop()?.toLowerCase() ?? "";
            const isText = ext === "md" || ext === "txt" || ext === "csv" || ext === "json" || ext === "html";
            if (!isText) {
              return {
                id: meta.id,
                title: meta.title,
                kind: meta.kind,
                folderId: meta.folder_id ?? "inbox",
                content: "",
                contentPath: meta.content_path,
                updatedLabel: ext.toUpperCase() || "File",
                starred: meta.starred,
                isPrivate: meta.is_private,
              };
            }
            try {
              const [, content] = await backend.readDocument(meta.id);
              return {
                id: meta.id,
                title: meta.title,
                kind: meta.kind,
                folderId: meta.folder_id ?? "inbox",
                content,
                contentPath: meta.content_path,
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
                contentPath: meta.content_path,
                updatedLabel: "Missing on disk",
                starred: meta.starred,
                isPrivate: meta.is_private,
              };
            }
          }),
        );
        if (cancelled) return;
        setSchemaVersion(info.schema_version);
        setDocs(loadedDocs);
        // Preload BOTH local AI runtimes (Ollama & LM Studio) + all installed models right on startup.
        const preloadModels = async () => {
          const [lmList, olList, savedModel] = await Promise.all([
            createLMStudioProvider()
              .listModels(2500)
              .catch(() => []),
            createOllamaProvider()
              .listModels(2500)
              .catch(() => []),
            backend.getSetting("ai_model").catch(() => null),
          ]);
          if (cancelled) return;
          const allModels = [...lmList, ...olList].map((m) => ({
            id: m.id,
            label: m.name,
            meta: `${m.provider === "ollama" ? "Ollama" : "LM Studio"} · Live local model`,
          }));
          setLiveModels(allModels);
          setAiOnline(allModels.length > 0);
          if (allModels.length > 0) {
            const preferred = savedModel?.trim();
            const match =
              (preferred && allModels.find((m) => m.id === preferred)) ||
              allModels.find((m) => !m.id.toLowerCase().includes("embedding")) ||
              allModels[0];
            setSelectedModelId((prev) =>
              prev && allModels.some((m) => m.id === prev) ? prev : match.id,
            );
          }
        };
        void preloadModels();
        setTasks(
          dbTasks.map((t) => {
            let attachments: string[] = [];
            if (t.attachments) {
              try {
                const parsed = JSON.parse(t.attachments);
                if (Array.isArray(parsed)) attachments = parsed.map(String);
              } catch {
                attachments = [];
              }
            }
            const now = new Date();
            const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
            const dueDate = t.due_date ?? undefined;
            const group: TaskItem["group"] = !dueDate
              ? "backlog"
              : dueDate <= todayIso
                ? "today"
                : "upcoming";
            return {
              id: t.id,
              title: t.title,
              description: t.description ?? "",
              group,
              priority: t.priority,
              dueLabel: dueDate ?? "Unscheduled",
              dueDate,
              startTime: t.start_time ?? undefined,
              endTime: t.end_time ?? undefined,
              allDay: Boolean(t.all_day),
              assignee: t.assignee ?? "",
              category: (t.category ?? "internal") as TaskItem["category"],
              status: (t.done ? "done" : (t.status ?? "todo")) as TaskItem["status"],
              reminder: t.reminder ?? "",
              recurrence: (t.recurrence ?? "none") as TaskItem["recurrence"],
              attachments,
              done: t.done,
              projectId: t.project_id ?? undefined,
              docId: t.doc_id ?? undefined,
            };
          }),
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
  }, [showToast, workspaceId, vaultSyncTick]);

  const openDoc = useCallback((id: string) => {
    const target = docs.find((d) => d.id === id);
    if (!target) {
      showToast("Document not found in the active workspace.");
      return;
    }
    setOpenTabs((prev) => (prev.includes(id) ? prev : [...prev, id]));
    setActiveDocId(id);
    setActiveView("workspace");
  }, [docs, showToast]);

  const toggleStar = useCallback(
    (id: string) => {
      const target = docs.find((d) => d.id === id);
      if (!target) return;
      const next = !target.starred;
      setDocs((prev) => prev.map((d) => (d.id === id ? { ...d, starred: next } : d)));
      if (isDesktopRuntime()) {
        backend
          .updateDocumentMeta(id, { starred: next })
          .catch((err) => {
            setDocs((prev) => prev.map((d) => (d.id === id ? { ...d, starred: !next } : d)));
            showToast(`Failed to update star: ${err instanceof Error ? err.message : String(err)}`);
          });
      }
    },
    [docs, showToast],
  );

  const deleteDocById = useCallback(
    (id: string) => {
      const removed = docs.find((d) => d.id === id);
      setDocs((prev) => prev.filter((d) => d.id !== id));
      setOpenTabs((prev) => prev.filter((t) => t !== id));
      setActiveDocId((prev) => (prev === id ? null : prev));
      if (isDesktopRuntime()) {
        backend
          .deleteDocument(id)
          .then(() => showToast("Note deleted."))
          .catch((err) => {
            if (removed) setDocs((prev) => [removed, ...prev]);
            showToast(`Delete failed: ${formatError(err)}`);
          });
      }
    },
    [docs, showToast],
  );

  const refreshModelsNow = useCallback(
    async (startServerIfOffline = false) => {
      setAiLoading(true);
      try {
        let [lmList, olList] = await Promise.all([
          createLMStudioProvider()
            .listModels(2500)
            .catch(() => []),
          createOllamaProvider()
            .listModels(2500)
            .catch(() => []),
        ]);
        if (lmList.length === 0 && olList.length === 0 && startServerIfOffline && isDesktopRuntime()) {
          showToast("Starting LM Studio server…");
          try {
            await backend.startLmStudioServer();
          } catch (err) {
            showToast(`Could not start LM Studio: ${formatError(err)}`);
            setAiOnline(false);
            return;
          }
          await new Promise((r) => window.setTimeout(r, 1200));
          [lmList, olList] = await Promise.all([
            createLMStudioProvider()
              .listModels(4000)
              .catch(() => []),
            createOllamaProvider()
              .listModels(2500)
              .catch(() => []),
          ]);
        }
        const allModels = [...lmList, ...olList].map((m) => ({
          id: m.id,
          label: m.name,
          meta: `${m.provider === "ollama" ? "Ollama" : "LM Studio"} · Live local model`,
        }));
        setLiveModels(allModels);
        const ready = allModels.length > 0;
        setAiOnline(ready);
        if (ready) {
          const preferred =
            allModels.find((m) => !m.id.toLowerCase().includes("embedding")) ?? allModels[0];
          setSelectedModelId((prev) =>
            prev && allModels.some((m) => m.id === prev) ? prev : preferred.id,
          );
          if (startServerIfOffline) showToast(`Ready — loaded ${allModels.length} local model(s).`);
        } else if (startServerIfOffline) {
          showToast("No models responded. Open LM Studio or Ollama and verify a model is loaded.");
        }
      } finally {
        setAiLoading(false);
      }
    },
    [setSelectedModelId, showToast],
  );

  // Live-refresh ALL local AI models immediately and every 10s so starting/stopping LM Studio or Ollama updates UI automatically.
  useEffect(() => {
    let cancelled = false;
    async function refreshModels() {
      const [lmList, olList] = await Promise.all([
        createLMStudioProvider()
          .listModels(2500)
          .catch(() => []),
        createOllamaProvider()
          .listModels(2500)
          .catch(() => []),
      ]);
      if (cancelled) return;
      const allModels = [...lmList, ...olList].map((m) => ({
        id: m.id,
        label: m.name,
        meta: `${m.provider === "ollama" ? "Ollama" : "LM Studio"} · Live local model`,
      }));
      setLiveModels(allModels);
      setAiOnline(allModels.length > 0);
      if (allModels.length > 0) {
        const preferred =
          allModels.find((m) => !m.id.toLowerCase().includes("embedding")) ?? allModels[0];
        setSelectedModelId((prev) =>
          prev && allModels.some((m) => m.id === prev) ? prev : preferred.id,
        );
      }
    }
    void refreshModels();
    const timer = window.setInterval(() => {
      void refreshModels();
    }, 10_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [setSelectedModelId]);

  const openLocalFolder = useCallback(() => {
    if (!isDesktopRuntime()) {
      showToast("Open the desktop app (npm run tauri dev) to pick a local folder.");
      return;
    }
    backend
      .pickFolder()
      .then((selectedPath) => {
        if (!selectedPath) return;
        const folderName = selectedPath.split(/[/\\]/).filter(Boolean).pop() ?? "My Folder";
        return backend.openVaultFolder(selectedPath, folderName).then(([ws, report]) => {
          setOpenTabs([]);
          setActiveDocId(null);
          setWorkspaceId(ws.id);
          setVaultSyncTick((n) => n + 1);
          setActiveView("workspace");
          showToast(
            `Opened “${ws.name}” (${report.docs_indexed} notes, ${report.folders_indexed} folders).`,
          );
        });
      })
      .catch((err) => {
        showToast(`Open folder failed: ${formatError(err)}`);
      });
  }, [showToast]);

  // Global keyboard shortcuts: Cmd/Ctrl + 1..5 for core views, Cmd/Ctrl + , for Settings.
  useEffect(() => {
    const viewKeys: Record<string, AppView> = {
      "1": "home",
      "2": "workspace",
      "3": "study-workspace",
      "4": "tasks",
      "5": "goals",
      "6": "whiteboard",
      ",": "settings",
    };
    function onKey(e: KeyboardEvent) {
      if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey) return;
      const target = viewKeys[e.key];
      if (target) {
        e.preventDefault();
        setActiveView(target);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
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
    const merged: Partial<Doc> = { ...(pendingPatchesRef.current.get(id) ?? {}), ...patch };
    pendingPatchesRef.current.set(id, merged);
    setSaveState("saving");
    const existingTimer = saveTimersRef.current.get(id);
    if (existingTimer) window.clearTimeout(existingTimer);
    const timer = window.setTimeout(() => {
      saveTimersRef.current.delete(id);
      const flushed = pendingPatchesRef.current.get(id) ?? merged;
      pendingPatchesRef.current.delete(id);
      if (!isDesktopRuntime()) {
        setSaveState("saved");
        return;
      }
      const jobs: Promise<unknown>[] = [];
      if (flushed.content !== undefined) {
        jobs.push(backend.updateDocument(id, flushed.content));
      }
      if (
        flushed.title !== undefined ||
        flushed.isPrivate !== undefined ||
        flushed.starred !== undefined ||
        flushed.folderId !== undefined
      ) {
        jobs.push(
          backend.updateDocumentMeta(id, {
            title: flushed.title,
            isPrivate: flushed.isPrivate,
            starred: flushed.starred,
            folderId: flushed.folderId,
          }),
        );
      }
      Promise.all(jobs)
        .then(() => setSaveState("saved"))
        .catch((err) => {
          setSaveState("saved");
          showToast(`Save failed: ${formatError(err)}`);
        });
    }, 600);
    saveTimersRef.current.set(id, timer);
  }, [showToast]);

  const renameDoc = useCallback(
    (id: string, title: string) => {
      changeDoc(id, { title });
    },
    [changeDoc],
  );

  function createDoc(customTitle?: string) {
    const id = `doc-${Date.now()}`;
    const prevActive = activeDocId;
    const title = customTitle?.trim() || "Untitled document";
    const defaultFolder =
      folders.find((f) => f.id === "inbox") ??
      folders.find((f) => f.name.toLowerCase() === "inbox") ??
      null;
    const targetFolderId = defaultFolder?.id ?? null;
    const safeSlug = title.replace(/[^a-zA-Z0-9 _-]+/g, "").trim() || id;
    const basePath = defaultFolder ? `${defaultFolder.name}/${safeSlug}.md` : `${safeSlug}.md`;
    const taken = new Set(docs.map((d) => (d.contentPath ?? "").toLowerCase()));
    const contentPath = taken.has(basePath.toLowerCase())
      ? defaultFolder
        ? `${defaultFolder.name}/${safeSlug}-${id.slice(-6)}.md`
        : `${safeSlug}-${id.slice(-6)}.md`
      : basePath;
    const newDoc: Doc = {
      id,
      title,
      kind: "document",
      folderId: targetFolderId ?? "",
      content: "",
      contentPath,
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
            folder_id: targetFolderId,
            project_id: null,
            title: newDoc.title,
            kind: "document",
            content_path: contentPath,
            is_private: false,
            starred: false,
          },
          "",
        )
        .then(() => showToast("Document created on disk and in SQLite."))
        .catch((err) => {
          setDocs((prev) => prev.filter((d) => d.id !== id));
          setOpenTabs((prev) => prev.filter((t) => t !== id));
          setActiveDocId(prevActive);
          showToast(`Create failed: ${err instanceof Error ? err.message : String(err)}`);
        });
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

  const { toggleTask, addTask, updateTask, deleteTask } = useTasks(
    workspaceId,
    setTasks,
    showToast,
  );

  const toggleTaskWithGoalSync = useCallback(
    (id: string) => {
      const target = tasks.find((t) => t.id === id);
      toggleTask(id);
      if (!target || !isDesktopRuntime() || !workspaceId) return;
      const attachments = target.attachments ?? [];
      const goalIdTag = attachments.find((a) => a.startsWith("goal-id:"));
      const goalItemTag = attachments.find((a) => a.startsWith("goal-item:"));
      const goalTag = attachments.find((a) => a.startsWith("goal:"));
      if (!goalIdTag && !goalTag) return;
      const goalId = goalIdTag ? goalIdTag.slice("goal-id:".length).trim() : null;
      const goalItemId = goalItemTag ? goalItemTag.slice("goal-item:".length).trim() : null;
      const goalTitle = goalTag ? goalTag.slice("goal:".length).trim() : "";
      const prefix = goalTitle ? `${goalTitle}: ` : "";
      const topicTitle =
        prefix && target.title.startsWith(prefix)
          ? target.title.slice(prefix.length).trim()
          : target.title.trim();
      const nextDone = !target.done;
      backend
        .getSetting(`goals_data:${workspaceId}`)
        .then((raw) => {
          if (!raw) return;
          const parsed = JSON.parse(raw) as {
            id?: string;
            title: string;
            items: { id?: string; title: string; status: string; cartConcept: boolean; cartAnswer: boolean; cartRevision: boolean; cartTest: boolean }[];
            logs?: { id: string; logDate: string; subLabel: string; status: string; actualHours: number }[];
          }[];
          const updated = parsed.map((g) => {
            const matchesGoal = goalId ? g.id === goalId : g.title === goalTitle;
            if (!matchesGoal) return g;
            const items = g.items.map((it) => {
              const matchesItem = goalItemId
                ? it.id === goalItemId
                : it.title.trim().toLowerCase() === topicTitle.toLowerCase();
              return !matchesItem
                ? it
                : {
                    ...it,
                    status: nextDone ? "completed" : "not_started",
                    ...(nextDone ? { cartConcept: true, cartAnswer: true, cartRevision: true, cartTest: true } : {}),
                  };
            });
            const logs = nextDone
              ? [
                  {
                    id: `gl-sync-${Date.now()}`,
                    logDate: new Date().toISOString().slice(0, 10),
                    subLabel: topicTitle,
                    status: "done",
                    actualHours: 1,
                  },
                  ...(g.logs ?? []),
                ]
              : (g.logs ?? []);
            return { ...g, items, logs };
          });
          return backend.setSetting(`goals_data:${workspaceId}`, JSON.stringify(updated));
        })
        .catch(() => {});
    },
    [tasks, toggleTask, workspaceId],
  );

  function togglePrivacy(docId: string) {
    const target = docs.find((d) => d.id === docId);
    if (!target) return;
    const nextPrivate = !target.isPrivate;
    setDocs((prev) =>
      prev.map((d) => (d.id === docId ? { ...d, isPrivate: nextPrivate } : d)),
    );
    if (isDesktopRuntime()) {
      backend
        .updateDocumentMeta(docId, { isPrivate: nextPrivate })
        .then(() => showToast(nextPrivate ? "Marked private in SQLite." : "Marked shared in SQLite."))
        .catch((err) => {
          setDocs((prev) =>
            prev.map((d) => (d.id === docId ? { ...d, isPrivate: !nextPrivate } : d)),
          );
          showToast(`Failed to update privacy: ${err instanceof Error ? err.message : String(err)}`);
        });
    } else {
      showToast("Privacy setting updated (browser preview state).");
    }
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

  useEffect(() => {
    function onWindowResize() {
      const maxExplorer = Math.max(210, Math.min(400, window.innerWidth - 420));
      const maxAi = Math.max(
        300,
        Math.min(540, window.innerWidth - (explorerOpen ? Math.min(explorerWidth, maxExplorer) : 0) - 360),
      );
      setExplorerWidth((prev) => clamp(prev, 210, maxExplorer));
      setAiWidth((prev) => clamp(prev, 300, maxAi));
    }
    window.addEventListener("resize", onWindowResize);
    return () => window.removeEventListener("resize", onWindowResize);
  }, [explorerOpen, explorerWidth, setAiWidth, setExplorerWidth]);

  function selectModel(id: string) {
    setSelectedModelId(id);
    if (isDesktopRuntime()) {
      backend.setSetting("ai_model", id).catch(() => {});
    }
    showToast(`Active local model: ${id}`);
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
          content: isDesktopRuntime()
            ? "Ask a question about your active document. Messages stay on your device via localhost AI."
            : "Ask a question about the active note (browser preview mode).",
          isPreview: !isDesktopRuntime(),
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
        content: `Thinking with ${selectedModelId || "local model"}…`,
        isPreview: false,
        sources: [],
      };

      // Capture last 8 conversation turns for real multi-turn memory.
      const activeConv = conversations.find((c) => c.id === activeConversationId);
      const historyTurns = (activeConv?.messages ?? [])
        .filter((m) => !m.content.startsWith("Thinking with "))
        .slice(-8)
        .map((m) => ({
          role: m.role as "user" | "assistant",
          content: m.content.slice(0, 1200),
        }));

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

      // Strict same-folder retrieval: only include non-private notes from the active document's folder.
      const terms = Array.from(
        new Set(
          text
            .toLowerCase()
            .split(/[^a-z0-9]+/)
            .filter((w) => w.length >= 3),
        ),
      );
      const folderOnly = localStorage.getItem("ln:ai-folder-only") !== "false";
      const activeFolderId = activeDoc?.folderId ?? null;
      const authorizedDocs = docs.filter(
        (d) =>
          !d.isPrivate &&
          contextOverrides[d.id] !== false &&
          (folderOnly && activeDoc ? (d.folderId ?? null) === activeFolderId : true),
      );
      const ranked = authorizedDocs
        .map((d) => {
          const hay = `${d.title} ${d.content}`.toLowerCase();
          let score = d.id === activeDoc?.id ? 10 : 0;
          for (const t of terms) {
            if (hay.includes(t)) score += 2;
          }
          return { doc: d, score };
        })
        .filter((x) => x.score > 0 || x.doc.id === activeDoc?.id)
        .sort((a, b) => b.score - a.score)
        .slice(0, 4);

      const contextBlock =
        (ranked.length > 0
          ? ranked
              .map(
                ({ doc }) =>
                  `### Note: "${doc.title}"${doc.id === activeDoc?.id ? " (ACTIVE)" : ""}\n${doc.content.slice(0, doc.id === activeDoc?.id ? 3200 : 900)}`,
              )
              .join("\n\n")
          : "No authorized shared notes matched (private notes are always excluded).");

      const usedSources = ranked.map(({ doc }) => ({
        id: `src-${now}-${doc.id}`,
        title: doc.title,
        kind: "note" as const,
        docId: doc.id,
      }));

      detectActiveLocalProvider(selectedModelId)
        .then(async (detected) => {
          if (!detected) {
            const diag = await diagnoseLocalAI();
            if (diag.status === "no_model") {
              throw new Error(
                `${diag.provider === "lmstudio" ? "LM Studio" : "Ollama"} is running, but no chat model is loaded. Load a model in ${diag.provider === "lmstudio" ? "LM Studio" : "Ollama"} first.`,
              );
            }
            throw new Error(
              "No local AI server is running. Click Load model to start LM Studio (127.0.0.1:1234) or start Ollama (127.0.0.1:11434).",
            );
          }

          aiAbortRef.current?.abort();
          const controller = new AbortController();
          aiAbortRef.current = controller;
          setAiGenerating(true);

          const reply = await detected.provider.streamChat(
            {
              model: detected.model,
              signal: controller.signal,
              messages: [
                {
                  role: "system",
                  content:
                    `You are LocalNote's offline local assistant with permission to edit the active shared note when the user asks you to add, write, update, organize, or remove content.\n` +
                    `- Answer strictly from the active folder's authorized context below. Do not pull facts from other folders or previous topics.\n` +
                    `- To ADD text at the end: <note_append>...</note_append>\n` +
                    `- For a SMALL targeted edit (preferred for long notes): <note_find_replace><find>exact text</find><replace>new text</replace></note_find_replace>\n` +
                    `- To REWRITE the whole note: <note_replace>...</note_replace>\n` +
                    `- Never emit edit tags unless the user asks to change their note.\n\n` +
                    `Authorized folder context:\n${contextBlock}`,
                },
                ...historyTurns,
                { role: "user", content: text },
              ],
            },
            (partial) => {
              setConversations((prev) =>
                prev.map((c) =>
                  c.id !== activeConversationId
                    ? c
                    : {
                        ...c,
                        messages: c.messages.map((m) =>
                          m.id === pendingId ? { ...m, content: partial } : m,
                        ),
                      },
                ),
              );
            },
          );
          setAiGenerating(false);
          aiAbortRef.current = null;

          // Apply <note_find_replace>, <note_replace>, or <note_append> with one-click undo snapshot.
          let displayReply = reply || "(Empty response from local model)";
          let undoEdit: ChatMessage["undoEdit"] | undefined;
          if (activeDoc && !activeDoc.isPrivate) {
            const findReplaceMatch = reply.match(
              /<note_find_replace>\s*<find>([\s\S]*?)<\/find>\s*<replace>([\s\S]*?)<\/replace>\s*<\/note_find_replace>/i,
            );
            const replaceMatch = reply.match(/<note_replace>([\s\S]*?)<\/note_replace>/i);
            const appendMatch = reply.match(/<note_append>([\s\S]*?)<\/note_append>/i);
            const prevContent = activeDoc.content;

            if (findReplaceMatch) {
              const findStr = findReplaceMatch[1];
              const repStr = findReplaceMatch[2];
              if (findStr && prevContent.includes(findStr)) {
                changeDoc(activeDoc.id, { content: prevContent.replace(findStr, repStr) });
                undoEdit = { docId: activeDoc.id, docTitle: activeDoc.title, previousContent: prevContent };
                const cleaned = reply.replace(findReplaceMatch[0], "").trim();
                displayReply = `${cleaned ? `${cleaned}\n\n` : ""}✅ Edited “${activeDoc.title}” on disk.`;
                showToast(`AI edited “${activeDoc.title}”.`);
              } else {
                const cleaned = reply.replace(findReplaceMatch[0], "").trim();
                displayReply = `${cleaned ? `${cleaned}\n\n` : ""}⚠️ Could not find exact text to replace in “${activeDoc.title}”.`;
              }
            } else if (replaceMatch) {
              const updated = replaceMatch[1].replace(/^\n+|\n+$/g, "");
              changeDoc(activeDoc.id, { content: updated });
              undoEdit = { docId: activeDoc.id, docTitle: activeDoc.title, previousContent: prevContent };
              const cleaned = reply.replace(replaceMatch[0], "").trim();
              displayReply = `${cleaned ? `${cleaned}\n\n` : ""}✅ Updated “${activeDoc.title}” on disk.`;
              showToast(`AI updated “${activeDoc.title}”.`);
            } else if (appendMatch) {
              const addition = appendMatch[1].replace(/^\n+|\n+$/g, "");
              const sep = prevContent.trim().length > 0 ? "\n\n" : "";
              changeDoc(activeDoc.id, { content: `${prevContent}${sep}${addition}` });
              undoEdit = { docId: activeDoc.id, docTitle: activeDoc.title, previousContent: prevContent };
              const cleaned = reply.replace(appendMatch[0], "").trim();
              displayReply = `${cleaned ? `${cleaned}\n\n` : ""}✅ Added to “${activeDoc.title}”.`;
              showToast(`AI added content to “${activeDoc.title}”.`);
            }
          }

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
                            content: displayReply,
                            undoEdit,
                            sources: usedSources,
                          }
                        : m,
                    ),
                  },
            ),
          );
        })
        .catch((err) => {
          setAiGenerating(false);
          aiAbortRef.current = null;
          const aborted = err instanceof DOMException && err.name === "AbortError";
          const msg = aborted ? "Stopped." : formatError(err);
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
                            content: aborted
                              ? m.content && !m.content.startsWith("Thinking with ")
                                ? `${m.content}\n\n_(Stopped)_`
                                : "_(Stopped)_"
                              : `Local AI error: ${msg}`,
                          }
                        : m,
                    ),
                  },
            ),
          );
        });
    },
    [activeConversationId, activeDoc, contextOverrides, docs, conversations, selectedModelId, changeDoc, showToast],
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
            showWorkspaceControls={
              activeView === "workspace" ||
              activeView === "graph" ||
              activeView === "version-history"
            }
            onToggleExplorer={() => setExplorerOpen((value) => !value)}
            onToggleTheme={() => setTheme(theme === "light" ? "dark" : "light")}
            onToggleAi={() => setAiOpen((value) => !value)}
            onApplyPreset={applyPreset}
          />

          <div className="workspace">
            {(activeView === "workspace" || activeView === "graph" || activeView === "version-history") && explorerOpen ? (
              <>
                <Explorer
                  width={explorerWidth}
                  activeDocId={activeDocId}
                  docs={docs}
                  folders={folders}
                  recents={docs.slice(0, 5).map((d) => d.id)}
                  workspaceId={workspaceId}
                  workspaces={
                    desktopWorkspaces.length > 0
                      ? desktopWorkspaces
                      : [{ id: workspaceId, name: workspace.name, detail: `Local folder · ${docs.length} files` }]
                  }
                  onOpenDoc={openDoc}
                  onWorkspaceChange={(id) => {
                    setOpenTabs([]);
                    setActiveDocId(null);
                    setWorkspaceId(id);
                    setVaultSyncTick((n) => n + 1);
                    showToast("Switched local folder.");
                  }}
                  onCreateDoc={createDoc}
                  onCreateFolder={() => {
                    setFolderName("");
                    setFolderModalOpen(true);
                  }}
                  onOpenLocalFolder={openLocalFolder}
                  onOpenVaultLauncher={() => setVaultLauncherOpen(true)}
                  onToggleStar={toggleStar}
                  onRenameDoc={renameDoc}
                  onDeleteDoc={deleteDocById}
                />
                <ResizeHandle
                  label="Resize explorer"
                  testId="resize-explorer"
                  onResize={handleResizeExplorer}
                  onReset={() => setExplorerWidth(268)}
                />
              </>
            ) : null}

            {activeView === "workspace" || activeView === "graph" || activeView === "version-history" ? (
              <div style={{ flex: 1, minWidth: 0, minHeight: 0, display: "flex", flexDirection: "column" }}>
                <Editor
                  docs={docs}
                  folders={folders}
                  activeDocId={activeDocId}
                  activeDoc={activeDoc}
                  openTabs={openTabs}
                  saveState={saveState}
                  onOpenDoc={openDoc}
                  onCloseTab={closeTab}
                  onCreateDoc={() => createDoc()}
                  onCreateDocWithTitle={(title) => createDoc(title)}
                  onChangeDoc={changeDoc}
                  onTogglePrivacy={togglePrivacy}
                  onCreateFlashcard={addFlashcard}
                />
              </div>
            ) : null}

            {activeView === "home" ? (
              <HomeScreen
                workspaceId={workspaceId}
                docs={docs}
                folders={folders}
                tasks={tasks}
                flashcardDueCount={flashcardDueCount}
                onToggleTask={toggleTaskWithGoalSync}
                onAddTask={addTask}
                onOpenDoc={openDoc}
                onCreateDoc={createDoc}
                onNavigate={navigate}
                onOpenSearch={() => setSearchOpen(true)}
                onOpenPlanner={() => setActiveView("planner")}
              />
            ) : null}

            {activeView === "tasks" || activeView === "planner" ? (
              <div style={{ flex: 1, minWidth: 0, minHeight: 0, display: "flex", flexDirection: "column" }}>
                <div className="view-subnav" role="tablist" aria-label="Calendar and planner sections">
                  <div className="ln-tabs">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeView === "tasks"}
                      className={`ln-tab${activeView === "tasks" ? " is-active" : ""}`}
                      onClick={() => setActiveView("tasks")}
                    >
                      Tasks &amp; Calendar
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeView === "planner"}
                      className={`ln-tab${activeView === "planner" ? " is-active" : ""}`}
                      onClick={() => setActiveView("planner")}
                    >
                      AI Planner
                    </button>
                  </div>
                </div>
                {activeView === "tasks" ? (
                  <TasksCalendarScreen
                    workspaceId={workspaceId}
                    tasks={tasks}
                    events={events}
                    projects={projects}
                    docs={docs}
                    onToggleTask={toggleTaskWithGoalSync}
                    onAddTask={addTask}
                    onUpdateTask={updateTask}
                    onDeleteTask={deleteTask}
                    onOpenDoc={openDoc}
                    onOpenCase={() => {
                      setActiveView("workspace");
                    }}
                    onOpenPlanner={() => setActiveView("planner")}
                  />
                ) : (
                  <Suspense fallback={<div style={{ padding: 24, fontSize: 13 }}>Loading AI Planner…</div>}>
                    <PlannerScreen
                    workspaceId={workspaceId}
                    folders={folders}
                    docs={docs}
                    tasks={tasks}
                    flashcardDueCount={flashcardDueCount}
                    selectedModelId={selectedModelId}
                    onOpenAiLab={() => setActiveView("ai-lab")}
                    onToast={showToast}
                    onApplyBlocks={(blocks: DraftBlock[], replaceExisting: boolean) => {
                      const planId = `plan-${Date.now()}`;
                      if (replaceExisting) {
                        tasks
                          .filter((t) => !t.done && isAiPlannedTask(t))
                          .forEach((t) => deleteTask(t.id));
                      }
                      blocks.forEach((b) => {
                        addTask({
                          title: b.title,
                          description: b.notes,
                          group: "today",
                          priority: b.priority,
                          dueLabel: b.dueDate,
                          dueDate: b.dueDate,
                          startTime: b.startTime,
                          endTime: b.endTime,
                          allDay: false,
                          category: domainToTaskCategory(b.domain),
                          status: "todo",
                          done: false,
                          docId: b.linkedDocId,
                          attachments: [
                            `ai-plan:${planId}`,
                            `domain:${b.domain}`,
                            ...(b.subjectFolderId ? [`subject:${b.subjectFolderId}`] : []),
                          ],
                        });
                      });
                    }}
                  />
                  </Suspense>
                )}
              </div>
            ) : null}

            {activeView === "goals" || activeView === "monitor" || activeView === "lab" ? (
              <div style={{ flex: 1, minWidth: 0, minHeight: 0, display: "flex", flexDirection: "column" }}>
                <div className="view-subnav" role="tablist" aria-label="Goals and monitoring sections">
                  <div style={{ maxWidth: 1180, width: "100%", margin: "0 auto", padding: "0 16px" }}>
                    <div className="ln-tabs">
                      <button
                        type="button"
                        role="tab"
                        aria-selected={activeView === "goals"}
                        className={`ln-tab${activeView === "goals" ? " is-active" : ""}`}
                        onClick={() => setActiveView("goals")}
                      >
                        Goals (LTM &amp; CART)
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={activeView === "monitor"}
                        className={`ln-tab${activeView === "monitor" ? " is-active" : ""}`}
                        onClick={() => setActiveView("monitor")}
                      >
                        Attendance &amp; Time
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={activeView === "lab"}
                        className={`ln-tab${activeView === "lab" ? " is-active" : ""}`}
                        onClick={() => setActiveView("lab")}
                      >
                        Lab &amp; Systems
                      </button>
                    </div>
                  </div>
                </div>
                {activeView === "goals" ? (
                  <GoalsScreen
                    workspaceId={workspaceId}
                    selectedModelId={selectedModelId}
                    onScheduleTasks={(scheduled, replaceGoalId) => {
                      if (replaceGoalId) {
                        const idTag = `goal-id:${replaceGoalId}`;
                        tasks
                          .filter((t) => !t.done && (t.attachments ?? []).includes(idTag))
                          .forEach((t) => deleteTask(t.id));
                      }
                      scheduled.forEach((t) => addTask(t));
                    }}
                    onDeleteGoalTasks={(goalTitle, goalId) => {
                      const titleTag = `goal:${goalTitle}`;
                      const idTag = goalId ? `goal-id:${goalId}` : null;
                      tasks
                        .filter((t) => {
                          const att = t.attachments ?? [];
                          return (idTag && att.includes(idTag)) || att.includes(titleTag);
                        })
                        .forEach((t) => deleteTask(t.id));
                    }}
                    onCreateGoalFolders={(goalFolder, subFolders) => {
                      if (!isDesktopRuntime()) return;
                      const safeGoal = goalFolder.replace(/[/\\:*?"<>|]/g, "-").trim() || "Goal";
                      const goalFolderId = `fld-${Date.now()}-${safeGoal.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 24)}`;
                      backend
                        .createFolder(goalFolderId, workspaceId, null, safeGoal)
                        .then(() => {
                          subFolders.forEach((sub, idx) => {
                            const safeSub = sub.replace(/[/\\:*?"<>|]/g, "-").trim();
                            if (!safeSub) return;
                            const subId = `fld-${Date.now()}-${idx}-${safeSub.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 20)}`;
                            backend
                              .createFolder(subId, workspaceId, goalFolderId, safeSub)
                              .catch(() => {});
                          });
                        })
                        .catch(() => {});
                    }}
                    onToast={showToast}
                  />
                ) : activeView === "monitor" ? (
                  <MonitorScreen workspaceId={workspaceId} onToast={showToast} />
                ) : (
                  <LabSystemsScreen workspaceId={workspaceId} onToast={showToast} />
                )}
              </div>
            ) : null}

            {activeView === "whiteboard" ? (
              <Suspense fallback={<div style={{ padding: 24, fontSize: 13 }}>Loading Canvas…</div>}>
                <CanvasScreen workspaceId={workspaceId} />
              </Suspense>
            ) : null}

            {activeView === "settings" || activeView === "ai-lab" || activeView === "context-inspector" ? (
              <div style={{ flex: 1, minWidth: 0, minHeight: 0, display: "flex", flexDirection: "column" }}>
                <div className="view-subnav" role="tablist" aria-label="Settings sections">
                  <div className="ln-tabs">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeView === "settings"}
                      className={`ln-tab${activeView === "settings" ? " is-active" : ""}`}
                      onClick={() => setActiveView("settings")}
                    >
                      General &amp; Vault
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeView === "ai-lab"}
                      className={`ln-tab${activeView === "ai-lab" ? " is-active" : ""}`}
                      onClick={() => setActiveView("ai-lab")}
                    >
                      AI Lab
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeView === "context-inspector"}
                      className={`ln-tab${activeView === "context-inspector" ? " is-active" : ""}`}
                      onClick={() => setActiveView("context-inspector")}
                    >
                      Context Inspector
                    </button>
                  </div>
                </div>
                {activeView === "settings" ? (
                  <SettingsScreen
                    workspaceId={workspaceId}
                    theme={theme}
                    docs={docs}
                    onToggleTheme={() => setTheme(theme === "light" ? "dark" : "light")}
                    onTogglePrivacy={togglePrivacy}
                    onVaultOpened={(newWsId) => {
                      setOpenTabs([]);
                      setActiveDocId(null);
                      setWorkspaceId(newWsId);
                      setVaultSyncTick((n) => n + 1);
                      setActiveView("workspace");
                    }}
                    onToast={showToast}
                  />
                ) : activeView === "ai-lab" ? (
                  <AILabScreen
                    models={liveModels}
                    selectedModelId={selectedModelId}
                    onSelectModel={selectModel}
                    onToast={showToast}
                  />
                ) : (
                  <ContextInspectorScreen
                    workspaceId={workspaceId}
                    overrides={contextOverrides}
                    initialSources={[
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
                    ]}
                    onOpenDoc={openDoc}
                    onOverridesChange={setContextOverrides}
                  />
                )}
              </div>
            ) : null}

            {activeView === "study-workspace" || activeView === "flashcards" ? (
              <StudyWorkspaceScreen
                workspaceId={workspaceId}
                folders={folders}
                docs={docs}
                doc={activeDoc}
                highlights={[]}
                onOpenFlashcards={() => {}}
                onOpenDoc={openDoc}
                onChangeDoc={changeDoc}
                onCreateFlashcard={addFlashcard}
                onToast={showToast}
              />
            ) : null}

            {(activeView === "workspace" || activeView === "graph" || activeView === "version-history") && aiOpen ? (
              <>
                <ResizeHandle
                  label="Resize AI panel"
                  testId="resize-ai"
                  onResize={handleResizeAi}
                  onReset={() => setAiWidth(372)}
                />
                <Suspense fallback={null}>
                <AiPanel
                  width={aiWidth}
                  models={liveModels.filter((m) => !m.id.toLowerCase().includes("embedding"))}
                  selectedModelId={selectedModelId}
                  onSelectModel={selectModel}
                  conversations={conversations}
                  activeConversationId={activeConversationId}
                  onSelectConversation={setActiveConversationId}
                  onNewConversation={newConversation}
                  onRenameConversation={(id, title) =>
                    setConversations((prev) =>
                      prev.map((c) => (c.id === id ? { ...c, title } : c)),
                    )
                  }
                  onDeleteConversation={(id) => {
                    setConversations((prev) => {
                      const next = prev.filter((c) => c.id !== id);
                      if (activeConversationId === id && next.length > 0) {
                        setActiveConversationId(next[0].id);
                      }
                      return next;
                    });
                    showToast("Conversation deleted.");
                  }}
                  onSendMessage={sendMessage}
                  activeDocTitle={activeDoc?.title ?? ""}
                  aiOnline={aiOnline}
                  aiLoading={aiLoading}
                  aiGenerating={aiGenerating}
                  onStopGeneration={() => {
                    aiAbortRef.current?.abort();
                    setAiGenerating(false);
                  }}
                  onUndoAiEdit={(docId, previousContent, messageId) => {
                    changeDoc(docId, { content: previousContent });
                    setConversations((prev) =>
                      prev.map((c) =>
                        c.id !== activeConversationId
                          ? c
                          : {
                              ...c,
                              messages: c.messages.map((m) =>
                                m.id === messageId
                                  ? { ...m, undoEdit: undefined, content: `${m.content}\n\n↩️ Undone.` }
                                  : m,
                              ),
                            },
                      ),
                    );
                    showToast("Reverted AI edit.");
                  }}
                  onStartLmStudio={() => {
                    void refreshModelsNow(true);
                  }}
                  onOpenDoc={openDoc}
                  onInsertIntoNote={(text) => {
                    if (!activeDoc) return;
                    changeDoc(activeDoc.id, {
                      content: `${activeDoc.content}${activeDoc.content.trim() ? "\n\n" : ""}${text}`,
                    });
                    showToast(`Inserted into “${activeDoc.title}”.`);
                  }}
                  onClose={() => setAiOpen(false)}
                  onToast={showToast}
                />
                </Suspense>
              </>
            ) : null}
          </div>

          <StatusBar
            modelId={selectedModelId}
            saveState={saveState}
            schemaVersion={schemaVersion}
            aiOnline={aiOnline}
          />
        </div>
      </div>

      <SemanticSearchModal
        open={searchOpen}
        docs={docs}
        tasks={tasks}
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
                <span className="ln-hint">
                  {isDesktopRuntime()
                    ? "Saved to your local SQLite database."
                    : "Browser preview only. Run inside the desktop app to persist."}
                </span>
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

      {isDesktopRuntime() && vaultsChecked && (!workspaceId || vaultLauncherOpen) ? (
        <VaultLauncher
          vaults={desktopWorkspaces}
          canClose={Boolean(workspaceId)}
          onClose={() => setVaultLauncherOpen(false)}
          onSelectVault={(id) => {
            setOpenTabs([]);
            setActiveDocId(null);
            setWorkspaceId(id);
            setVaultLauncherOpen(false);
            setVaultSyncTick((n) => n + 1);
          }}
          onOpenFolderVault={() => {
            setVaultLauncherOpen(false);
            openLocalFolder();
          }}
          onCreateNewVault={async (name) => {
            const safeName = name.replace(/[\\/]+/g, "-").replace(/\.\./g, "").trim();
            if (!safeName) {
              showToast("Enter a valid vault name.");
              return;
            }
            const parent = await backend.pickFolder().catch((err) => {
              showToast(`Could not pick folder: ${formatError(err)}`);
              return null;
            });
            if (!parent) return;
            const sep = parent.includes("\\") && !parent.includes("/") ? "\\" : "/";
            const fullPath = `${parent.replace(/[\\/]+$/, "")}${sep}${safeName}`;
            const [ws, report] = await backend.openVaultFolder(fullPath, safeName);
            setDesktopWorkspaces((prev) =>
              prev.some((w) => w.id === ws.id)
                ? prev
                : [{ id: ws.id, name: ws.name, detail: ws.root_path }, ...prev],
            );
            setOpenTabs([]);
            setActiveDocId(null);
            setWorkspaceId(ws.id);
            setVaultLauncherOpen(false);
            setVaultSyncTick((n) => n + 1);
            showToast(`Created vault “${ws.name}” (${report.docs_indexed} notes).`);
          }}
          onRemoveVault={(id) => {
            backend
              .removeVault(id)
              .then(() => {
                setDesktopWorkspaces((prev) => prev.filter((w) => w.id !== id));
                if (workspaceId === id) {
                  setOpenTabs([]);
                  setActiveDocId(null);
                  setDocs([]);
                  setFolders([]);
                  setTasks([]);
                  setEvents([]);
                  setProjects([]);
                  setFlashcards([]);
                  setConversations([
                    {
                      id: "conv-default",
                      title: "New conversation",
                      updatedLabel: "Just now",
                      messages: [
                        {
                          id: "m-welcome",
                          role: "assistant",
                          content:
                            "Ask a question about your active document. Messages stay on your device via local LM Studio (127.0.0.1:1234) or Ollama (127.0.0.1:11434).",
                          isPreview: false,
                          sources: [],
                        },
                      ],
                    },
                  ]);
                  setActiveConversationId("conv-default");
                  setWorkspaceId("");
                }
                showToast("Vault removed from list (files on disk untouched).");
              })
              .catch((err) => showToast(`Remove failed: ${formatError(err)}`));
          }}
        />
      ) : null}

      {toast ? (
        <div className="app-toast" role="status" aria-live="polite">
          {toast}
        </div>
      ) : null}
    </>
  );
}
