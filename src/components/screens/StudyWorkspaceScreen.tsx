import { lazy, Suspense, useEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookOpen,
  Clock,
  FileText,
  FileUp,
  GripVertical,
  Layers,
  Pause,
  PenTool,
  Play,
  PlayCircle,
  RotateCcw,
  Send,
  Timer,
  Trash2,
  X,
} from "lucide-react";
import type { Doc, Folder } from "../../types/models";
import type { StudyHighlight } from "../../types/screens";
import { detectActiveLocalProvider } from "../../lib/aiProvider";
import { backend, isDesktopRuntime } from "../../lib/backend";
import { formatError } from "../../lib/format";
import { usePersistentState } from "../../lib/hooks";
import { ResizableSplit } from "../ResizeHandle";
import type { LoadedStudyDoc } from "../DocumentViewer";

const DocumentViewer = lazy(() =>
  import("../DocumentViewer").then((m) => ({ default: m.DocumentViewer })),
);

interface StudyWorkspaceScreenProps {
  workspaceId: string;
  folders: Folder[];
  docs?: Doc[];
  doc?: Doc;
  highlights: StudyHighlight[];
  onOpenFlashcards: () => void;
  onOpenDoc: (id: string) => void;
  onChangeDoc?: (id: string, patch: Partial<Doc>) => void;
  onCreateFlashcard?: (deck: string, front: string, back: string, sourceDocId?: string) => void;
  onToast?: (msg: string) => void;
}

type StudyPaneId = "pdf" | "video" | "notes" | "ai";
type ColumnKey = "left" | "right";

interface StudyColumnsState {
  left: StudyPaneId[];
  right: StudyPaneId[];
}

const DEFAULT_COLUMNS: StudyColumnsState = {
  left: ["pdf", "notes"],
  right: ["video", "ai"],
};

const PANE_META: Record<StudyPaneId, { label: string }> = {
  pdf: { label: "PDF" },
  video: { label: "Video" },
  notes: { label: "Notes" },
  ai: { label: "AI Agent" },
};

const ALLOWED_YT_HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com"]);

function toYouTubeEmbed(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    const host = url.hostname.toLowerCase();
    if (host === "youtu.be") {
      const id = url.pathname.replace(/^\/+/, "").split("/")[0];
      return id ? `https://www.youtube.com/embed/${encodeURIComponent(id)}` : null;
    }
    if (ALLOWED_YT_HOSTS.has(host)) {
      const id = url.searchParams.get("v");
      if (id) return `https://www.youtube.com/embed/${encodeURIComponent(id)}`;
      if (url.pathname.startsWith("/embed/")) {
        const embedId = url.pathname.slice("/embed/".length).split("/")[0];
        return embedId ? `https://www.youtube.com/embed/${encodeURIComponent(embedId)}` : null;
      }
      if (url.pathname.startsWith("/shorts/")) {
        const shortsId = url.pathname.slice("/shorts/".length).split("/")[0];
        return shortsId ? `https://www.youtube.com/embed/${encodeURIComponent(shortsId)}` : null;
      }
      if (url.pathname.startsWith("/live/")) {
        const liveId = url.pathname.slice("/live/".length).split("/")[0];
        return liveId ? `https://www.youtube.com/embed/${encodeURIComponent(liveId)}` : null;
      }
    }
  } catch {
    return null;
  }
  return null;
}

export function StudyWorkspaceScreen({
  workspaceId,
  folders,
  docs = [],
  doc,
  highlights,
  onOpenFlashcards: _onOpenFlashcards,
  onOpenDoc,
  onChangeDoc,
  onCreateFlashcard,
  onToast,
}: StudyWorkspaceScreenProps) {
  const [columns, setColumns] = usePersistentState<StudyColumnsState>(
    "ln:study-columns-v3",
    DEFAULT_COLUMNS,
  );
  const [dragPane, setDragPane] = useState<StudyPaneId | null>(null);
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);
  const [dropInfo, setDropInfo] = useState<{
    col: ColumnKey;
    targetId?: StudyPaneId;
    pos: "above" | "below";
  } | null>(null);
  const paneRefs = useRef<Partial<Record<StudyPaneId, HTMLDivElement | null>>>({});

  // Reliable pointer-based drag & drop (works everywhere in macOS WKWebView, mouse, trackpad, touch).
  useEffect(() => {
    if (!dragPane) return;
    function onPointerMove(e: PointerEvent) {
      setDragPos({ x: e.clientX, y: e.clientY });
      let found: { col: ColumnKey; targetId: StudyPaneId; pos: "above" | "below" } | null = null;
      for (const col of ["left", "right"] as ColumnKey[]) {
        for (const pid of columns[col]) {
          if (pid === dragPane) continue;
          const el = paneRefs.current[pid];
          if (!el) continue;
          const r = el.getBoundingClientRect();
          if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) {
            const pos = e.clientY < r.top + r.height / 2 ? "above" : "below";
            found = { col, targetId: pid, pos };
            break;
          }
        }
        if (found) break;
      }
      setDropInfo(found);
    }
    function onPointerUp() {
      if (dragPane && dropInfo) {
        movePane(dragPane, dropInfo.col, dropInfo.targetId, dropInfo.pos);
      }
      setDragPane(null);
      setDragPos(null);
      setDropInfo(null);
      document.body.classList.remove("is-resizing");
    }
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
    };
  }, [dragPane, dropInfo, columns]); // eslint-disable-line react-hooks/exhaustive-deps
  const [bottomLeftTab, setBottomLeftTab] = useState<"notes" | "whiteboard">("notes");
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [pdfName, setPdfName] = useState<string | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [loadedStudyDoc, setLoadedStudyDoc] = useState<LoadedStudyDoc | null>(null);
  const [studyDocContext, setStudyDocContext] = useState<{ label: string; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [notesText, setNotesText] = useState<string>(() => {
    try {
      const saved = window.localStorage.getItem("ln:study-notes");
      if (saved !== null) return saved;
    } catch {
      /* ignore */
    }
    return doc?.content ?? "";
  });

  const [ytInput, setYtInput] = useState("");
  const [ytEmbed, setYtEmbed] = useState<string | null>(null);
  const [ytError, setYtError] = useState<string | null>(null);

  // Subject-scoped session state
  const [subjectId, setSubjectId] = useState<string>("general");
  const [scratchText, setScratchText] = useState<string>("");
  const [studyMinutesBySubject, setStudyMinutesBySubject] = useState<Record<string, number>>({});
  const notesRef = useRef<HTMLTextAreaElement | null>(null);

  // Built-in Pomodoro timer (25m / 50m)
  const [pomoDurationMin, setPomoDurationMin] = useState<25 | 50>(25);
  const [pomoRemainingSec, setPomoRemainingSec] = useState<number>(25 * 60);
  const [pomoRunning, setPomoRunning] = useState(false);

  // Lecture watch timer (for inserting accurate YouTube timestamps)
  const [ytElapsedSec, setYtElapsedSec] = useState(0);

  useEffect(() => {
    if (!pomoRunning) return;
    const t = window.setInterval(() => {
      setPomoRemainingSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(t);
  }, [pomoRunning]);

  useEffect(() => {
    if (!pomoRunning || pomoRemainingSec > 0) return;
    setPomoRunning(false);
    setPomoRemainingSec(pomoDurationMin * 60);
    setStudyMinutesBySubject((m) => {
      const next = { ...m, [subjectId]: (m[subjectId] ?? 0) + pomoDurationMin };
      if (isDesktopRuntime()) {
        backend.setSetting(`study_minutes:${workspaceId}`, JSON.stringify(next)).catch(() => { });
      }
      return next;
    });
    onToast?.(`Focus session complete! +${pomoDurationMin}m logged.`);
  }, [pomoRunning, pomoRemainingSec, pomoDurationMin, subjectId, workspaceId, onToast]);

  useEffect(() => {
    if (!ytEmbed || !pomoRunning) return;
    const t = window.setInterval(() => setYtElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [ytEmbed, pomoRunning]);

  useEffect(() => {
    if (!isDesktopRuntime()) return;
    backend
      .getSetting(`study_minutes:${workspaceId}`)
      .then((raw) => {
        if (raw) setStudyMinutesBySubject(JSON.parse(raw) as Record<string, number>);
      })
      .catch(() => { });
  }, [workspaceId]);

  useEffect(() => {
    if (!isDesktopRuntime()) return;
    let cancelled = false;
    backend
      .getSetting(`study_session:${workspaceId}:${subjectId}`)
      .then((raw) => {
        if (cancelled) return;
        if (!raw) {
          setScratchText("");
          setYtInput("");
          setYtEmbed(null);
          setYtElapsedSec(0);
          return;
        }
        const parsed = JSON.parse(raw) as { ytInput?: string; notesText?: string; scratchText?: string };
        setNotesText(typeof parsed.notesText === "string" ? parsed.notesText : "");
        setScratchText(typeof parsed.scratchText === "string" ? parsed.scratchText : "");
        const nextYt = typeof parsed.ytInput === "string" ? parsed.ytInput : "";
        setYtInput(nextYt);
        setYtEmbed(nextYt ? toYouTubeEmbed(nextYt) : null);
        setYtElapsedSec(0);
      })
      .catch(() => { });
    return () => {
      cancelled = true;
    };
  }, [workspaceId, subjectId]);

  useEffect(() => {
    if (!isDesktopRuntime()) return;
    const timer = window.setTimeout(() => {
      backend
        .setSetting(
          `study_session:${workspaceId}:${subjectId}`,
          JSON.stringify({ ytInput, notesText, scratchText }),
        )
        .catch(() => { });
    }, 500);
    return () => window.clearTimeout(timer);
  }, [workspaceId, subjectId, ytInput, notesText, scratchText]);

  // Sync Study Notes directly with the active SQLite document when one is open.
  useEffect(() => {
    if (doc) setNotesText(doc.content);
  }, [doc?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  function updateNotesText(next: string) {
    setNotesText(next);
    if (doc && onChangeDoc) {
      onChangeDoc(doc.id, { content: next });
    }
  }

  const activeSubjectLabel =
    folders.find((f) => f.id === subjectId)?.name ?? "General";

  function formatMmSs(totalSec: number) {
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  function insertTimestamp() {
    const stamp = `[${formatMmSs(ytElapsedSec)}] `;
    const el = notesRef.current;
    if (el) {
      const pos = el.selectionStart ?? notesText.length;
      const next = notesText.slice(0, pos) + stamp + notesText.slice(pos);
      updateNotesText(next);
      window.setTimeout(() => {
        el.focus();
        el.setSelectionRange(pos + stamp.length, pos + stamp.length);
      }, 0);
    } else {
      updateNotesText(notesText ? `${notesText}\n${stamp}` : stamp);
    }
  }

  function jumpToTimestamp(sec: number) {
    const base = toYouTubeEmbed(ytInput) ?? ytEmbed?.split("?")[0];
    if (!base) {
      onToast?.("Load a YouTube video first to jump to timestamps.");
      return;
    }
    setYtElapsedSec(sec);
    setYtEmbed(`${base}?start=${sec}&autoplay=1`);
  }

  const timestamps = Array.from(notesText.matchAll(/\[(\d{1,2}):(\d{2})(?::(\d{2}))?\]/g)).map(
    (m) => {
      const hasHours = m[3] !== undefined;
      const sec = hasHours
        ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3])
        : Number(m[1]) * 60 + Number(m[2]);
      return { label: m[0].slice(1, -1), sec };
    },
  );
  const uniqueTimestamps = timestamps.filter(
    (t, idx, arr) => arr.findIndex((x) => x.sec === t.sec) === idx,
  );

  function createFlashcardFromSelection() {
    if (!onCreateFlashcard) return;
    const el = notesRef.current;
    let selected = "";
    if (el && el.selectionEnd > el.selectionStart) {
      selected = notesText.slice(el.selectionStart, el.selectionEnd).trim();
    } else if (notesText.trim()) {
      const lines = notesText.split("\n").map((l) => l.trim()).filter(Boolean);
      selected = lines[lines.length - 1] ?? "";
    }
    if (!selected) {
      onToast?.("Select a line in your notes first to turn it into a flashcard.");
      return;
    }
    const colonIdx = selected.indexOf(":");
    const front =
      colonIdx > 3 && colonIdx < 60
        ? selected.slice(0, colonIdx).trim()
        : `Explain: ${selected.slice(0, 80)}${selected.length > 80 ? "…" : ""}`;
    onCreateFlashcard(activeSubjectLabel, front, selected, doc?.id);
  }

  const [chatInput, setChatInput] = useState("");
  const [sending, setSending] = useState(false);
  const [activeModelLabel, setActiveModelLabel] = useState<string>("Checking…");
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const [messages, setMessages] = useState<
    { id: string; role: "user" | "assistant"; text: string }[]
  >([
    {
      id: "ai-0",
      role: "assistant",
      text: "Ask a question about your study notes or active document. You can also ask me to add or edit your study notes directly!",
    },
  ]);

  useEffect(() => {
    let cancelled = false;
    const preferred = window.localStorage.getItem("ln:model")?.replace(/^"|"$/g, "") || undefined;
    detectActiveLocalProvider(preferred)
      .then((detected) => {
        if (!cancelled) setActiveModelLabel(detected ? detected.model : "Offline");
      })
      .catch(() => {
        if (!cancelled) setActiveModelLabel("Offline");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    if (!isDesktopRuntime()) return;
    let cancelled = false;
    backend
      .getSetting("study_notes")
      .then((raw) => {
        if (!cancelled && raw !== null) setNotesText(raw);
      })
      .catch(() => {
        /* keep local cache */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem("ln:study-notes", notesText);
    } catch {
      /* ignore */
    }
    if (!isDesktopRuntime()) return;
    const timer = window.setTimeout(() => {
      backend.setSetting("study_notes", notesText).catch(() => {
        /* ignore */
      });
    }, 500);
    return () => window.clearTimeout(timer);
  }, [notesText]);

  useEffect(() => {
    return () => {
      if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    };
  }, [pdfUrl]);

  async function handleFileSelected(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    const allowed = new Set(["pdf", "pptx", "docx", "xlsx", "xls", "csv", "txt", "md", "doc", "ppt"]);
    if (!allowed.has(ext)) {
      setPdfError(`Unsupported file ".${ext || "unknown"}". Choose .pdf, .pptx, .docx, .xlsx, .csv, .txt, or .md.`);
      return;
    }
    try {
      const buf = await file.arrayBuffer();
      if (pdfUrl) URL.revokeObjectURL(pdfUrl);
      setPdfUrl(null);
      setPdfError(null);
      setPdfName(file.name);
      setLoadedStudyDoc({ name: file.name, bytes: new Uint8Array(buf) });
    } catch (err) {
      setPdfError(`Could not read "${file.name}": ${formatError(err)}`);
    }
  }

  function handleLoadYouTube(e: FormEvent) {
    e.preventDefault();
    const embed = toYouTubeEmbed(ytInput);
    if (!embed) {
      setYtError("Enter a valid youtube.com or youtu.be video URL.");
      return;
    }
    setYtError(null);
    setYtEmbed(embed);
  }

  async function handleSendChat(e: FormEvent) {
    e.preventDefault();
    const text = chatInput.trim();
    if (!text || sending) return;
    const now = Date.now();
    const replyId = `a-${now}`;
    const preferred = window.localStorage.getItem("ln:model")?.replace(/^"|"$/g, "") || undefined;

    const historyTurns = messages
      .filter((m) => !m.text.startsWith("Thinking"))
      .slice(-8)
      .map((m) => ({ role: m.role, content: m.text.slice(0, 1200) }));

    setMessages((prev) => [
      ...prev,
      { id: `u-${now}`, role: "user", text },
      { id: replyId, role: "assistant", text: "Thinking…" },
    ]);
    setChatInput("");
    setSending(true);

    const docContext =
      doc && !doc.isPrivate
        ? `Active document ("${doc.title}"):\n${doc.content.slice(0, 2000)}`
        : "No active shared document (private notes are excluded).";
    const noteContext = notesText.trim()
      ? `\n\nStudy notes:\n${notesText.slice(0, 2000)}`
      : "";
    const viewerContext = studyDocContext
      ? `\n\nOpen study document (${studyDocContext.label}):\n${studyDocContext.text.slice(0, 2500)}`
      : "";

    try {
      const detected = await detectActiveLocalProvider(preferred);
      if (!detected) {
        setActiveModelLabel("Offline");
        throw new Error(
          "No local AI runtime detected. Start LM Studio (127.0.0.1:1234) or Ollama (127.0.0.1:11434).",
        );
      }
      setActiveModelLabel(detected.model);
      const reply = await detected.provider.chat({
        model: detected.model,
        messages: [
          {
            role: "system",
            content:
              `You are LocalNote's offline local study assistant. You can also directly edit the user's Study Notes when asked:\n` +
              `- To add text to Study Notes: <note_append>...</note_append>\n` +
              `- To rewrite/replace Study Notes: <note_replace>...</note_replace>\n` +
              `Use only this authorized context:\n\n${docContext}${viewerContext}${noteContext}`,
          },
          ...historyTurns,
          { role: "user", content: text },
        ],
      });

      let displayReply = reply || "(Empty response from model)";
      const replaceMatch = reply.match(/<note_replace>([\s\S]*?)<\/note_replace>/i);
      const appendMatch = reply.match(/<note_append>([\s\S]*?)<\/note_append>/i);
      if (replaceMatch) {
        updateNotesText(replaceMatch[1].replace(/^\n+|\n+$/g, ""));
        const cleaned = reply.replace(replaceMatch[0], "").trim();
        displayReply = `${cleaned ? `${cleaned}\n\n` : ""}✅ Updated your Study Notes.`;
      } else if (appendMatch) {
        const addition = appendMatch[1].replace(/^\n+|\n+$/g, "");
        updateNotesText(`${notesText}${notesText.trim() ? "\n\n" : ""}${addition}`);
        const cleaned = reply.replace(appendMatch[0], "").trim();
        displayReply = `${cleaned ? `${cleaned}\n\n` : ""}✅ Added to your Study Notes.`;
      }

      setMessages((prev) =>
        prev.map((m) => (m.id === replyId ? { ...m, text: displayReply } : m)),
      );
    } catch (err) {
      const msg = formatError(err);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === replyId ? { ...m, text: `Local AI error: ${msg}` } : m,
        ),
      );
    } finally {
      setSending(false);
    }
  }

  const vaultStudyDocs = docs.filter((d) => {
    const p = (d.contentPath ?? d.title).toLowerCase();
    return /\.(pdf|pptx|docx|xlsx|xls|csv|txt|md)$/.test(p);
  });

  async function handleSelectVaultDoc(docId: string) {
    if (!docId) return;
    const found = vaultStudyDocs.find((d) => d.id === docId);
    if (!found) return;
    if (!isDesktopRuntime()) {
      setPdfError("Reading vault files requires the desktop app.");
      return;
    }
    try {
      const [meta, bytes] = await backend.readVaultFileBytes(docId);
      if (pdfUrl) URL.revokeObjectURL(pdfUrl);
      setPdfUrl(null);
      setPdfError(null);
      const displayName = meta.content_path.split(/[/\\]/).pop() || found.title;
      setPdfName(displayName);
      setLoadedStudyDoc({ id: docId, name: displayName, bytes: new Uint8Array(bytes) });
    } catch (err) {
      setPdfError(`Could not open file: ${formatError(err)}`);
    }
  }

  // Auto-load binary/office vault files (.docx, .pdf, .pptx, .xlsx, .xls, .csv) clicked in Explorer.
  useEffect(() => {
    if (!doc || !isDesktopRuntime()) return;
    const ext = (doc.contentPath ?? doc.title).split(".").pop()?.toLowerCase() ?? "";
    if (!/^(pdf|pptx|docx|xlsx|xls|csv)$/.test(ext)) return;
    void handleSelectVaultDoc(doc.id);
    if (!columns.left.includes("pdf") && !columns.right.includes("pdf")) {
      setColumns((prev) => ({ ...prev, left: ["pdf", ...prev.left] }));
    }
  }, [doc?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const textbookPane = (
    <section
      className="ln-card"
      style={{ flex: 1, height: "100%", display: "flex", flexDirection: "column", minHeight: 0, overflow: "hidden", padding: 0 }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "5px 8px",
          borderBottom: "1px solid var(--ln-color-border-subtle)",
          background: "var(--ln-color-surface-sunken)",
          gap: 6,
        }}
      >
        {vaultStudyDocs.length > 0 ? (
          <select
            className="ln-select"
            aria-label="Choose document from vault"
            style={{ height: 24, fontSize: 11, flex: 1, minWidth: 0 }}
            defaultValue=""
            onChange={(e) => {
              void handleSelectVaultDoc(e.target.value);
              e.target.value = "";
            }}
          >
            <option value="">{pdfName ? pdfName : "Pick file from vault…"}</option>
            {vaultStudyDocs.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
        ) : (
          <span style={{ fontSize: 11, color: "var(--ln-color-text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1 }}>
            {pdfName ?? "No document loaded"}
          </span>
        )}
        <div style={{ display: "flex", alignItems: "center", gap: 4, flex: "none" }}>
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.pptx,.docx,.xlsx,.xls,.csv,.txt,.md,.doc,.ppt"
            style={{ display: "none" }}
            onChange={handleFileSelected}
          />
          <button
            type="button"
            className="ln-btn ln-btn--secondary ln-btn--sm"
            style={{ height: 24, fontSize: 11, padding: "0 8px" }}
            onClick={() => fileInputRef.current?.click()}
          >
            <FileUp size={11} /> Open file
          </button>
          {loadedStudyDoc || pdfUrl ? (
            <button
              type="button"
              className="ln-btn ln-btn--ghost ln-btn--sm"
              style={{ height: 24, padding: "0 6px" }}
              onClick={() => {
                if (pdfUrl) URL.revokeObjectURL(pdfUrl);
                setPdfUrl(null);
                setPdfName(null);
                setLoadedStudyDoc(null);
                setStudyDocContext(null);
              }}
            >
              <Trash2 size={11} />
            </button>
          ) : null}
        </div>
      </div>

      {pdfError ? (
        <div className="ln-notice" style={{ margin: 10 }}>
          {pdfError}
        </div>
      ) : null}

      {loadedStudyDoc ? (
        <Suspense fallback={<div className="ln-empty" style={{ margin: 16 }}>Loading viewer…</div>}>
          <DocumentViewer
            doc={loadedStudyDoc}
            onContextChange={(label, text) => setStudyDocContext({ label, text })}
            onCopyToNotes={(text) => {
              const next = notesText.trim() ? `${notesText}\n\n${text}` : text;
              updateNotesText(next);
              onToast?.("Copied to Study Notes.");
            }}
          />
        </Suspense>
      ) : (
        <div
          style={{
            padding: 20,
            overflowY: "auto",
            flex: 1,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            textAlign: "center",
            gap: 8,
            color: "var(--ln-color-text-secondary)",
          }}
        >
          <BookOpen size={22} style={{ color: "var(--ln-color-text-tertiary)" }} />
          <p style={{ margin: 0, fontSize: 12 }}>
            Click <strong>Open file</strong> to view a local PDF, PPTX, DOCX, XLSX, CSV, TXT, or MD file side by side with your notes and AI assistant.
          </p>
          {highlights.length > 0 ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 6 }}>
              <span className="ln-stat-label" style={{ textTransform: "uppercase", letterSpacing: "0.05em" }}>
                Highlights
              </span>
              {highlights.map((hl) => (
                <div
                  key={hl.id}
                  style={{
                    padding: "6px 10px",
                    borderLeft: "2px solid var(--ln-color-accent)",
                    background: "var(--ln-color-surface-sunken)",
                    fontSize: 12,
                    fontStyle: "italic",
                  }}
                >
                  “{hl.quote}”
                </div>
              ))}
            </div>
          ) : null}
        </div>
      )}
    </section>
  );

  const notesPane = (
    <section
      className="ln-card"
      style={{ flex: 1, height: "100%", display: "flex", flexDirection: "column", minHeight: 0, overflow: "hidden", padding: 0 }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "6px 10px",
          borderBottom: "1px solid var(--ln-color-border)",
          background: "var(--ln-color-surface-sunken)",
        }}
      >
        <div className="ln-tabs">
          <button
            type="button"
            className={`ln-tab${bottomLeftTab === "notes" ? " is-active" : ""}`}
            onClick={() => setBottomLeftTab("notes")}
          >
            <FileText size={12} style={{ display: "inline", marginRight: 4 }} />
            Notes
          </button>
          <button
            type="button"
            className={`ln-tab${bottomLeftTab === "whiteboard" ? " is-active" : ""}`}
            onClick={() => setBottomLeftTab("whiteboard")}
          >
            <PenTool size={12} style={{ display: "inline", marginRight: 4 }} />
            Scratchpad
          </button>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
          {bottomLeftTab === "notes" ? (
            <>
              <button
                type="button"
                className="ln-btn ln-btn--ghost ln-btn--sm"
                title="Insert YouTube timestamp into notes"
                onClick={insertTimestamp}
              >
                <Clock size={12} /> [{formatMmSs(ytElapsedSec)}]
              </button>
              {onCreateFlashcard ? (
                <button
                  type="button"
                  className="ln-btn ln-btn--ghost ln-btn--sm"
                  title="Turn selected text into an FSRS flashcard"
                  onClick={createFlashcardFromSelection}
                >
                  <Layers size={12} /> + Card
                </button>
              ) : null}
            </>
          ) : null}
          {doc ? (
            <button type="button" className="ln-btn ln-btn--ghost ln-btn--sm" onClick={() => onOpenDoc(doc.id)}>
              Full editor
            </button>
          ) : null}
        </div>
      </div>

      {bottomLeftTab === "notes" && uniqueTimestamps.length > 0 ? (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 4,
            flexWrap: "wrap",
            maxHeight: 64,
            overflowY: "auto",
            padding: "5px 10px",
            borderBottom: "1px solid var(--ln-color-border-subtle)",
            background: "var(--ln-color-surface-sunken)",
          }}
        >
          <span className="ln-stat-label" style={{ marginRight: 4 }}>Timestamps:</span>
          {uniqueTimestamps.map((ts) => (
            <button
              key={ts.sec}
              type="button"
              className="ln-chip"
              style={{ height: 20, fontSize: 11, padding: "0 6px" }}
              onClick={() => jumpToTimestamp(ts.sec)}
            >
              {ts.label}
            </button>
          ))}
        </div>
      ) : null}

      {bottomLeftTab === "notes" ? (
        <textarea
          ref={notesRef}
          className="ln-textarea"
          value={notesText}
          onChange={(e) => updateNotesText(e.target.value)}
          placeholder="Take study notes here (synced with active note, use [+ timestamp] for YouTube, or select text and click + Card)…"
          style={{
            flex: 1,
            border: 0,
            borderRadius: 0,
            resize: "none",
            padding: 12,
            fontSize: 13,
            lineHeight: 1.55,
            minHeight: 140,
          }}
        />
      ) : (
        <textarea
          className="ln-textarea"
          value={scratchText}
          onChange={(e) => setScratchText(e.target.value)}
          placeholder="Lightweight scratchpad for rough ideas, formulas, and outlines (saved per subject)…"
          style={{
            flex: 1,
            border: 0,
            borderRadius: 0,
            resize: "none",
            padding: 12,
            fontSize: 13,
            fontFamily: "var(--ln-font-mono)",
            lineHeight: 1.55,
            minHeight: 140,
            background: "var(--ln-color-surface-sunken)",
          }}
        />
      )}
    </section>
  );

  const youtubePane = (
    <section
      className="ln-card"
      style={{ flex: 1, height: "100%", display: "flex", flexDirection: "column", minHeight: 0, overflow: "hidden", padding: 0 }}
    >
      <form
        onSubmit={handleLoadYouTube}
        style={{ display: "flex", gap: 6, padding: "6px 8px", borderBottom: "1px solid var(--ln-color-border-subtle)", background: "var(--ln-color-surface-sunken)" }}
      >
        <input
          className="ln-input"
          style={{ height: 26, fontSize: 12 }}
          placeholder="Paste YouTube URL and press Enter…"
          value={ytInput}
          onChange={(e) => setYtInput(e.target.value)}
        />
        <button type="submit" className="ln-btn ln-btn--secondary ln-btn--sm" style={{ height: 26 }}>
          Load
        </button>
        {ytEmbed ? (
          <button
            type="button"
            className="ln-btn ln-btn--ghost ln-btn--icon ln-btn--sm"
            style={{ height: 26, width: 26 }}
            title="Clear video"
            onClick={() => setYtEmbed(null)}
          >
            <Trash2 size={12} />
          </button>
        ) : null}
      </form>

      {ytError ? (
        <div className="ln-notice" style={{ margin: 8 }}>
          {ytError}
        </div>
      ) : null}

      <div style={{ flex: 1, minHeight: 160, display: "flex", alignItems: "center", justifyContent: "center", background: "var(--ln-color-surface-sunken)" }}>
        {ytEmbed ? (
          <iframe
            title="YouTube lecture player"
            src={ytEmbed}
            style={{ width: "100%", height: "100%", border: 0, minHeight: 180 }}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        ) : (
          <div style={{ textAlign: "center", padding: 16, color: "var(--ln-color-text-secondary)", fontSize: 12 }}>
            <PlayCircle size={28} style={{ opacity: 0.45, marginBottom: 6 }} />
            <div>Paste any youtube.com or youtu.be URL above to watch side by side.</div>
          </div>
        )}
      </div>
    </section>
  );

  const aiAgentPane = (
    <section
      className="ln-card"
      style={{ flex: 1, height: "100%", display: "flex", flexDirection: "column", minHeight: 0, overflow: "hidden", padding: 0 }}
    >
      <div style={{ flex: 1, overflowY: "auto", padding: 12, display: "flex", flexDirection: "column", gap: 8 }}>
        {messages.map((m) => (
          <div
            key={m.id}
            style={{
              alignSelf: m.role === "user" ? "flex-end" : "flex-start",
              maxWidth: "88%",
              padding: "8px 10px",
              borderRadius: "var(--ln-radius-md)",
              fontSize: 12,
              lineHeight: 1.5,
              background: m.role === "user" ? "var(--ln-color-accent)" : "var(--ln-color-surface-sunken)",
              color: m.role === "user" ? "var(--ln-color-text-on-accent)" : "var(--ln-color-text)",
              border: m.role === "assistant" ? "1px solid var(--ln-color-border)" : "none",
              whiteSpace: "pre-wrap",
            }}
          >
            {m.text}
          </div>
        ))}
        <div ref={chatEndRef} />
      </div>

      <form
        onSubmit={handleSendChat}
        style={{ display: "flex", gap: 6, padding: "8px 10px", borderTop: "1px solid var(--ln-color-border)" }}
      >
        <input
          className="ln-input"
          style={{ height: 30, fontSize: 12 }}
          placeholder="Ask about the active document or study notes…"
          value={chatInput}
          onChange={(e) => setChatInput(e.target.value)}
          disabled={sending}
        />
        <button type="submit" className="ln-btn ln-btn--primary ln-btn--sm" aria-label="Send message" disabled={sending || !chatInput.trim()}>
          <Send size={13} />
        </button>
      </form>
    </section>
  );

  const paneElements: Record<StudyPaneId, ReactNode> = {
    pdf: textbookPane,
    video: youtubePane,
    notes: notesPane,
    ai: aiAgentPane,
  };

  const allActive = [...columns.left, ...columns.right];

  function togglePane(id: StudyPaneId) {
    setColumns((prev) => {
      const total = prev.left.length + prev.right.length;
      if (prev.left.includes(id) || prev.right.includes(id)) {
        if (total <= 1) return prev; // keep at least 1 pane open
        return {
          left: prev.left.filter((p) => p !== id),
          right: prev.right.filter((p) => p !== id),
        };
      }
      // Add to whichever column has fewer panes
      if (prev.left.length <= prev.right.length) {
        return { ...prev, left: [...prev.left, id] };
      }
      return { ...prev, right: [...prev.right, id] };
    });
  }

  function movePane(
    from: StudyPaneId,
    targetCol: ColumnKey,
    targetId?: StudyPaneId,
    pos: "above" | "below" = "below",
  ) {
    if (from === targetId) return;
    setColumns((prev) => {
      const next: StudyColumnsState = {
        left: prev.left.filter((p) => p !== from),
        right: prev.right.filter((p) => p !== from),
      };
      const dest = [...next[targetCol]];
      if (!targetId) {
        dest.push(from);
      } else {
        const idx = dest.indexOf(targetId);
        if (idx === -1) dest.push(from);
        else dest.splice(pos === "below" ? idx + 1 : idx, 0, from);
      }
      next[targetCol] = dest;
      return next;
    });
  }

  function shiftInColumn(id: StudyPaneId, col: ColumnKey, delta: -1 | 1) {
    setColumns((prev) => {
      const list = [...prev[col]];
      const idx = list.indexOf(id);
      const nextIdx = idx + delta;
      if (idx === -1 || nextIdx < 0 || nextIdx >= list.length) return prev;
      [list[idx], list[nextIdx]] = [list[nextIdx], list[idx]];
      return { ...prev, [col]: list };
    });
  }

  function moveToOtherColumn(id: StudyPaneId, fromCol: ColumnKey) {
    const toCol: ColumnKey = fromCol === "left" ? "right" : "left";
    movePane(id, toCol, undefined, "below");
  }

  function renderPaneSlot(id: StudyPaneId, col: ColumnKey) {
    const isDropHere = dropInfo?.col === col && dropInfo.targetId === id && dragPane !== id;
    const colList = columns[col];
    const idx = colList.indexOf(id);
    const canMoveUp = idx > 0;
    const canMoveDown = idx !== -1 && idx < colList.length - 1;

    return (
      <div
        key={id}
        ref={(el) => {
          paneRefs.current[id] = el;
        }}
        style={{
          flex: 1,
          minWidth: 0,
          minHeight: 0,
          height: "100%",
          display: "flex",
          flexDirection: "column",
          position: "relative",
          opacity: dragPane === id ? 0.5 : 1,
        }}
      >
        {isDropHere ? (
          <div
            style={{
              position: "absolute",
              inset: 0,
              borderRadius: "var(--ln-radius-lg)",
              border: "2px solid var(--ln-color-accent)",
              background: "color-mix(in srgb, var(--ln-color-accent) 12%, transparent)",
              zIndex: 12,
              pointerEvents: "none",
              display: "flex",
              alignItems: dropInfo.pos === "above" ? "flex-start" : "flex-end",
              justifyContent: "center",
              padding: 8,
            }}
          >
            <span
              className="ln-badge ln-badge--accent"
              style={{ fontWeight: 600, boxShadow: "var(--ln-shadow-sm)" }}
            >
              Drop {dropInfo.pos === "above" ? "above" : "below"} {PANE_META[id].label}
            </span>
          </div>
        ) : null}

        {/* Dedicated non-overlapping drag + quick-move bar */}
        <div
          onPointerDown={(e) => {
            if ((e.target as HTMLElement).closest("button")) return;
            e.preventDefault();
            setDragPane(id);
            setDragPos({ x: e.clientX, y: e.clientY });
            document.body.classList.add("is-resizing");
          }}
          title={`Drag ${PANE_META[id].label} anywhere, or use the arrow buttons`}
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            height: 32,
            padding: "0 8px",
            marginBottom: 4,
            borderRadius: "var(--ln-radius-sm)",
            background: "var(--ln-color-surface-sunken)",
            border: "1px solid var(--ln-color-border-subtle)",
            fontSize: 11,
            fontWeight: 600,
            letterSpacing: "0.03em",
            textTransform: "uppercase",
            color: "var(--ln-color-text-tertiary)",
            cursor: "grab",
            userSelect: "none",
            flex: "none",
          }}
        >
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <GripVertical size={11} />
            {PANE_META[id].label}
            {id === "ai" ? (
              <span
                className={`ln-badge${activeModelLabel !== "Offline" && activeModelLabel !== "Checking…" ? " ln-badge--accent" : ""}`}
                style={{ fontSize: 9, height: 16, padding: "0 5px", textTransform: "none", letterSpacing: 0 }}
              >
                {activeModelLabel}
              </span>
            ) : null}
          </span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 2 }}>
            {canMoveUp ? (
              <button
                type="button"
                className="ln-btn ln-btn--ghost ln-btn--icon ln-btn--sm"
                style={{ width: 18, height: 18 }}
                title="Move up"
                aria-label={`Move ${PANE_META[id].label} up`}
                onClick={() => shiftInColumn(id, col, -1)}
              >
                <ArrowUp size={11} />
              </button>
            ) : null}
            {canMoveDown ? (
              <button
                type="button"
                className="ln-btn ln-btn--ghost ln-btn--icon ln-btn--sm"
                style={{ width: 18, height: 18 }}
                title="Move down"
                aria-label={`Move ${PANE_META[id].label} down`}
                onClick={() => shiftInColumn(id, col, 1)}
              >
                <ArrowDown size={11} />
              </button>
            ) : null}
            <button
              type="button"
              className="ln-btn ln-btn--ghost ln-btn--icon ln-btn--sm"
              style={{ width: 18, height: 18 }}
              title={col === "left" ? "Move to right column" : "Move to left column"}
              aria-label={`Move ${PANE_META[id].label} to ${col === "left" ? "right" : "left"} column`}
              onClick={() => moveToOtherColumn(id, col)}
            >
              {col === "left" ? <ArrowRight size={11} /> : <ArrowLeft size={11} />}
            </button>
            {allActive.length > 1 ? (
              <button
                type="button"
                className="ln-btn ln-btn--ghost ln-btn--icon ln-btn--sm"
                style={{ width: 18, height: 18 }}
                title={`Hide ${PANE_META[id].label}`}
                aria-label={`Hide ${PANE_META[id].label}`}
                onClick={() => togglePane(id)}
              >
                <X size={11} />
              </button>
            ) : null}
          </span>
        </div>

        <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>
          {paneElements[id]}
        </div>
      </div>
    );
  }

  function renderColumn(panes: StudyPaneId[], col: ColumnKey, depth = 0): ReactNode {
    if (panes.length === 0) return null;
    if (panes.length === 1) return renderPaneSlot(panes[0], col);
    return (
      <ResizableSplit
        direction="vertical"
        storageKey={`ln:study-${col}-${depth}`}
        defaultRatio={panes.length === 2 ? 0.5 : 1 / panes.length}
        minRatio={0.2}
        maxRatio={0.8}
        fillHeight
        label={`Resize ${col} study panes`}
        first={renderPaneSlot(panes[0], col)}
        second={renderColumn(panes.slice(1), col, depth + 1)}
      />
    );
  }

  const leftActive = columns.left.filter((id): id is StudyPaneId => id in PANE_META);
  const rightActive = columns.right.filter((id): id is StudyPaneId => id in PANE_META);

  return (
    <div style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, minHeight: 0, padding: 14, gap: 10, background: "var(--ln-color-bg)" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "nowrap", overflowX: "auto", flex: "none" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flex: "none" }}>
          <h1 style={{ margin: 0, fontSize: 16, fontWeight: 600, whiteSpace: "nowrap" }}>Study Workspace</h1>
          <select
            className="ln-select"
            aria-label="Study subject"
            style={{ height: 32, fontSize: 12.5, paddingRight: 24, width: "auto", maxWidth: 280 }}
            value={subjectId}
            onChange={(e) => setSubjectId(e.target.value)}
          >
            <option value="general">General session</option>
            {(() => {
              const byId = new Map(folders.map((f) => [f.id, f]));
              const getPath = (id: string): string => {
                const parts: string[] = [];
                let cur = byId.get(id);
                const seen = new Set<string>();
                while (cur && !seen.has(cur.id)) {
                  seen.add(cur.id);
                  parts.unshift(cur.name);
                  cur = cur.parentId ? byId.get(cur.parentId) : undefined;
                }
                return parts.join(" / ");
              };
              return folders
                .map((f) => ({ id: f.id, label: getPath(f.id) }))
                .sort((a, b) => a.label.localeCompare(b.label))
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ));
            })()}
          </select>
          <span
            className="ln-badge"
            title="Focus minutes logged for this subject"
            style={{ display: "inline-flex", alignItems: "center", gap: 4, whiteSpace: "nowrap", flex: "none" }}
          >
            <Timer size={11} />
            {studyMinutesBySubject[subjectId] ?? 0}m logged
          </span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 6, flex: "none" }}>
          <div
            title="Pomodoro focus timer (also drives the [MM:SS] lecture timestamp counter while running)"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 4,
              padding: "2px 6px",
              borderRadius: "var(--ln-radius-md)",
              border: pomoRunning ? "1px solid var(--ln-color-accent)" : "1px solid var(--ln-color-border)",
              background: pomoRunning ? "var(--ln-color-accent-subtle, var(--ln-color-surface))" : "var(--ln-color-surface)",
            }}
          >
            <button
              type="button"
              className="ln-btn ln-btn--ghost ln-btn--sm"
              style={{ height: 22, padding: "0 5px", fontSize: 11 }}
              title="Switch Pomodoro duration (25/5 or 50/10)"
              onClick={() => {
                const next = pomoDurationMin === 25 ? 50 : 25;
                setPomoDurationMin(next);
                setPomoRunning(false);
                setPomoRemainingSec(next * 60);
              }}
            >
              {pomoDurationMin === 25 ? "25/5" : "50/10"}
            </button>
            <span style={{ fontSize: 12, fontWeight: 600, fontVariantNumeric: "tabular-nums", minWidth: 40, textAlign: "center" }}>
              {formatMmSs(pomoRemainingSec)}
            </span>
            <button
              type="button"
              className="ln-btn ln-btn--ghost ln-btn--icon ln-btn--sm"
              style={{ width: 22, height: 22 }}
              aria-label={pomoRunning ? "Pause focus timer" : "Start focus timer"}
              onClick={() => setPomoRunning((v) => !v)}
            >
              {pomoRunning ? <Pause size={11} /> : <Play size={11} />}
            </button>
            <button
              type="button"
              className="ln-btn ln-btn--ghost ln-btn--icon ln-btn--sm"
              style={{ width: 22, height: 22 }}
              aria-label="Reset focus timer"
              onClick={() => {
                setPomoRunning(false);
                setPomoRemainingSec(pomoDurationMin * 60);
              }}
            >
              <RotateCcw size={10} />
            </button>
          </div>

          {(["pdf", "video", "notes", "ai"] as StudyPaneId[]).map((id) => {
            const on = allActive.includes(id);
            return (
              <button
                key={id}
                type="button"
                aria-pressed={on}
                className={`ln-btn ln-btn--sm ${on ? "ln-btn--primary" : "ln-btn--secondary"}`}
                onClick={() => togglePane(id)}
              >
                {PANE_META[id].label}
              </button>
            );
          })}
          <button
            type="button"
            className="ln-btn ln-btn--ghost ln-btn--icon ln-btn--sm"
            title="Reset panes and layout"
            aria-label="Reset panes and layout"
            onClick={() => setColumns(DEFAULT_COLUMNS)}
          >
            <RotateCcw size={13} />
          </button>
        </div>
      </div>

      {leftActive.length > 0 && rightActive.length > 0 ? (
        <ResizableSplit
          direction="horizontal"
          storageKey="ln:study-col-split"
          defaultRatio={0.5}
          minRatio={0.22}
          maxRatio={0.78}
          fillHeight
          label="Resize study workspace columns"
          first={renderColumn(leftActive, "left")}
          second={renderColumn(rightActive, "right")}
        />
      ) : (
        <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>
          {leftActive.length > 0
            ? renderColumn(leftActive, "left")
            : renderColumn(rightActive, "right")}
        </div>
      )}

      {dragPane && dragPos ? (
        <div
          style={{
            position: "fixed",
            left: dragPos.x + 12,
            top: dragPos.y + 12,
            zIndex: 9999,
            pointerEvents: "none",
            padding: "4px 10px",
            borderRadius: "var(--ln-radius-md)",
            background: "var(--ln-color-accent)",
            color: "var(--ln-color-text-on-accent)",
            fontSize: 12,
            fontWeight: 600,
            boxShadow: "var(--ln-shadow-md)",
          }}
        >
          Moving {PANE_META[dragPane].label}
        </div>
      ) : null}
    </div>
  );
}
