import { lazy, Suspense, useEffect, useRef, useState } from "react";
import {
  Bold,
  Check,
  ChevronDown,
  Code,
  FilePlus,
  FileText,
  Folder as FolderIcon,
  Italic,
  Layers,
  Link2,
  List,
  ListOrdered,
  Loader2,
  Lock,
  Mic,
  Quote,
  Square,
  StickyNote,
  Table,
  Unlock,
  X,
} from "lucide-react";
import type { Doc, Folder } from "../types/models";
import { Tooltip } from "./Tooltip";
import { MarkdownPreview } from "./MarkdownPreview";
import type { LoadedStudyDoc } from "./DocumentViewer";

const DocumentViewer = lazy(() =>
  import("./DocumentViewer").then((m) => ({ default: m.DocumentViewer })),
);
import { backend, isDesktopRuntime } from "../lib/backend";
import { formatError } from "../lib/format";

interface EditorProps {
  docs: Doc[];
  folders: Folder[];
  activeDocId: string | null;
  activeDoc: Doc | undefined;
  openTabs: string[];
  saveState: "saved" | "saving";
  onOpenDoc: (id: string) => void;
  onCloseTab: (id: string) => void;
  onCreateDoc: () => void;
  onCreateDocWithTitle?: (title: string) => void;
  onChangeDoc: (id: string, patch: Partial<Doc>) => void;
  onTogglePrivacy?: (id: string) => void;
  onCreateFlashcard?: (deck: string, front: string, back: string, sourceDocId?: string) => void;
}

type ViewMode = "edit" | "preview";
type FormatAction =
  | "bold"
  | "italic"
  | "bullet"
  | "ordered"
  | "code"
  | "table"
  | "link"
  | "quote";

export function Editor({
  docs,
  folders,
  activeDocId,
  activeDoc,
  openTabs,
  saveState,
  onOpenDoc,
  onCloseTab,
  onCreateDoc,
  onCreateDocWithTitle,
  onChangeDoc,
  onTogglePrivacy,
  onCreateFlashcard,
}: EditorProps) {
  const [viewMode, setViewMode] = useState<ViewMode>("edit");
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const pendingSelection = useRef<{ start: number; end: number } | null>(null);
  const [wikiSuggest, setWikiSuggest] = useState<{
    query: string;
    start: number;
    end: number;
  } | null>(null);

  // Inline voice recording & live transcription state
  const [isRecording, setIsRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const [liveTranscript, setLiveTranscript] = useState("");
  const [speechSupported, setSpeechSupported] = useState(true);
  const [voiceClip, setVoiceClip] = useState<{ url: string; duration: string; docId: string } | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recognitionRef = useRef<any>(null);
  const chunksRef = useRef<Blob[]>([]);
  const finalTranscriptRef = useRef("");
  const interimTranscriptRef = useRef("");
  const recTimerRef = useRef<number | null>(null);
  const recSecondsRef = useRef(0);
  const insertOnStopRef = useRef(true);
  const recDocIdRef = useRef<string | null>(null);

  function fmtDuration(sec: number) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, "0")}`;
  }

  function cleanupVoiceStreams() {
    if (recTimerRef.current !== null) {
      window.clearInterval(recTimerRef.current);
      recTimerRef.current = null;
    }
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    recognitionRef.current = null;
    mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    mediaStreamRef.current = null;
  }

  useEffect(() => {
    return () => {
      insertOnStopRef.current = false;
      cleanupVoiceStreams();
      if (voiceClip?.url) URL.revokeObjectURL(voiceClip.url);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function startVoiceNote() {
    if (!activeDoc || isRecording) return;
    setVoiceError(null);
    finalTranscriptRef.current = "";
    interimTranscriptRef.current = "";
    setLiveTranscript("");
    setRecSeconds(0);
    recSecondsRef.current = 0;
    insertOnStopRef.current = true;
    recDocIdRef.current = activeDoc.id;

    const SpeechRecognitionCtor =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    let startedSpeech = false;
    if (SpeechRecognitionCtor) {
      try {
        const rec = new SpeechRecognitionCtor();
        rec.continuous = true;
        rec.interimResults = true;
        rec.lang = navigator.language || "en-US";
        rec.onresult = (event: any) => {
          let finals = "";
          let interim = "";
          for (let i = 0; i < event.results.length; i++) {
            const res = event.results[i];
            if (res.isFinal) finals += res[0].transcript + " ";
            else interim += res[0].transcript;
          }
          finalTranscriptRef.current = finals.trim();
          interimTranscriptRef.current = interim.trim();
          setLiveTranscript(`${finals}${interim}`.trim());
        };
        rec.onerror = (ev: any) => {
          if (ev?.error === "not-allowed" || ev?.error === "service-not-allowed") {
            setSpeechSupported(false);
          }
        };
        rec.start();
        recognitionRef.current = rec;
        startedSpeech = true;
        setSpeechSupported(true);
      } catch {
        setSpeechSupported(false);
      }
    } else {
      setSpeechSupported(false);
    }

    const finishInsert = (audioBlob?: Blob) => {
      const shouldInsert = insertOnStopRef.current;
      const targetDocId = recDocIdRef.current;
      const dur = fmtDuration(recSecondsRef.current);
      const text = `${finalTranscriptRef.current} ${interimTranscriptRef.current}`.trim();

      if (shouldInsert && targetDocId) {
        if (audioBlob && audioBlob.size > 0) {
          const url = URL.createObjectURL(audioBlob);
          setVoiceClip((prev) => {
            if (prev?.url) URL.revokeObjectURL(prev.url);
            return { url, duration: dur, docId: targetDocId };
          });
        }
        if (text) {
          const stamp = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
          const block = `\n> **Voice note (${stamp} · ${dur})**\n> ${text}\n`;
          const el = textareaRef.current;
          const current = docs.find((d) => d.id === targetDocId)?.content ?? content;
          if (el && targetDocId === activeDoc?.id && viewMode === "edit") {
            const pos = el.selectionEnd ?? current.length;
            const next = current.slice(0, pos) + block + current.slice(pos);
            commit(next, { start: pos + block.length, end: pos + block.length });
          } else {
            onChangeDoc(targetDocId, { content: current + block });
          }
        } else if (!audioBlob || audioBlob.size === 0) {
          setVoiceError("No speech detected. Check your microphone permission and try again.");
        } else {
          setVoiceError(
            "Audio recorded, but live speech-to-text isn't available in this WebView. You can play it back below.",
          );
        }
      }
      setIsRecording(false);
      setLiveTranscript("");
    };

    if (navigator.mediaDevices?.getUserMedia) {
      navigator.mediaDevices
        .getUserMedia({ audio: true })
        .then((stream) => {
          mediaStreamRef.current = stream;
          chunksRef.current = [];
          let recorder: MediaRecorder;
          try {
            recorder = new MediaRecorder(stream);
          } catch {
            stream.getTracks().forEach((t) => t.stop());
            mediaStreamRef.current = null;
            if (!startedSpeech) {
              setVoiceError("Could not start audio recorder on this device.");
              return;
            }
            setIsRecording(true);
            recTimerRef.current = window.setInterval(() => {
              recSecondsRef.current += 1;
              setRecSeconds(recSecondsRef.current);
            }, 1000);
            return;
          }
          recorder.ondataavailable = (ev) => {
            if (ev.data.size > 0) chunksRef.current.push(ev.data);
          };
          recorder.onstop = () => {
            const mime = recorder.mimeType || "audio/webm";
            const blob = new Blob(chunksRef.current, { type: mime });
            cleanupVoiceStreams();
            finishInsert(blob);
          };
          mediaRecorderRef.current = recorder;
          recorder.start();
          setIsRecording(true);
          recTimerRef.current = window.setInterval(() => {
            recSecondsRef.current += 1;
            setRecSeconds(recSecondsRef.current);
          }, 1000);
        })
        .catch(() => {
          if (!startedSpeech) {
            setVoiceError("Microphone access denied. Allow microphone access to record voice notes.");
            return;
          }
          setIsRecording(true);
          recTimerRef.current = window.setInterval(() => {
            recSecondsRef.current += 1;
            setRecSeconds(recSecondsRef.current);
          }, 1000);
        });
    } else if (startedSpeech) {
      setIsRecording(true);
      recTimerRef.current = window.setInterval(() => {
        recSecondsRef.current += 1;
        setRecSeconds(recSecondsRef.current);
      }, 1000);
    } else {
      setVoiceError("Voice recording is not supported in this runtime.");
    }
  }

  function stopVoiceNote(insert: boolean) {
    insertOnStopRef.current = insert;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
      mediaRecorderRef.current = null;
      return;
    }
    const text = `${finalTranscriptRef.current} ${interimTranscriptRef.current}`.trim();
    const targetDocId = recDocIdRef.current;
    const dur = fmtDuration(recSecondsRef.current);
    cleanupVoiceStreams();
    if (insert && targetDocId && text) {
      const stamp = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      const block = `\n> **Voice note (${stamp} · ${dur})**\n> ${text}\n`;
      const current = docs.find((d) => d.id === targetDocId)?.content ?? content;
      onChangeDoc(targetDocId, { content: current + block });
    }
    setIsRecording(false);
    setLiveTranscript("");
  }

  const content = activeDoc?.content ?? "";
  const words = content.trim() === "" ? 0 : content.trim().split(/\s+/).length;
  const chars = content.length;

  const activeExt = (activeDoc?.contentPath ?? activeDoc?.title ?? "")
    .split(".")
    .pop()
    ?.toLowerCase() ?? "";
  const isImageDoc = /^(png|jpg|jpeg|webp|svg)$/.test(activeExt);
  const isOfficeDoc = /^(pdf|pptx|docx|xlsx|xls|csv)$/.test(activeExt) || isImageDoc;
  const [officeDoc, setOfficeDoc] = useState<LoadedStudyDoc | null>(null);
  const [officeError, setOfficeError] = useState<string | null>(null);

  useEffect(() => {
    if (!activeDoc || !isOfficeDoc) {
      setOfficeDoc(null);
      setOfficeError(null);
      return;
    }
    if (!isDesktopRuntime()) {
      setOfficeDoc(null);
      setOfficeError("Viewing office/PDF files from your vault requires the desktop app.");
      return;
    }
    let cancelled = false;
    setOfficeDoc(null);
    setOfficeError(null);
    backend
      .readVaultFileBytes(activeDoc.id)
      .then(([meta, bytes]) => {
        if (cancelled) return;
        const name = meta.content_path.split(/[/\\]/).pop() || activeDoc.title;
        setOfficeDoc({ id: activeDoc.id, name, bytes: new Uint8Array(bytes) });
      })
      .catch((err) => {
        if (!cancelled) setOfficeError(`Could not open file: ${formatError(err)}`);
      });
    return () => {
      cancelled = true;
    };
  }, [activeDoc?.id, isOfficeDoc]); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-grow the Markdown source area so the page scrolls, not the textarea.
  useEffect(() => {
    const el = textareaRef.current;
    if (!el || viewMode !== "edit") return;
    el.style.height = "auto";
    el.style.height = `${Math.max(el.scrollHeight, 360)}px`;
  }, [content, activeDoc?.id, viewMode]);

  // Restore the caret or selection after the value change renders.
  useEffect(() => {
    if (!pendingSelection.current || !textareaRef.current) return;
    const { start, end } = pendingSelection.current;
    pendingSelection.current = null;
    const el = textareaRef.current;
    el.focus();
    el.setSelectionRange(start, end);
  }, [content]);

  function commit(next: string, selection?: { start: number; end: number }) {
    if (!activeDoc) return;
    pendingSelection.current = selection ?? null;
    onChangeDoc(activeDoc.id, { content: next });
  }

  function applyHeading(level: 0 | 1 | 2 | 3) {
    const el = textareaRef.current;
    if (!el || !activeDoc) return;
    const value = content;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const lineStart = value.lastIndexOf("\n", start - 1) + 1;
    const after = end > start ? value.indexOf("\n", end - 1) : value.indexOf("\n", start);
    const lineEnd = after === -1 ? value.length : after;
    const lines = value.slice(lineStart, lineEnd).split("\n");
    const out = lines
      .map((line) => {
        const clean = line.replace(/^#{1,6}\s+/, "");
        return level === 0 ? clean : `${"#".repeat(level)} ${clean}`;
      })
      .join("\n");
    const next = value.slice(0, lineStart) + out + value.slice(lineEnd);
    const caret = Math.min(lineStart + out.length, next.length);
    commit(next, { start: caret, end: caret });
  }

  function applyFormat(action: FormatAction) {
    const el = textareaRef.current;
    if (!el || !activeDoc) return;
    const value = content;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = value.slice(start, end);

    const wrap = (prefix: string, suffix: string, placeholder: string) => {
      const text = selected || placeholder;
      const next = value.slice(0, start) + prefix + text + suffix + value.slice(end);
      const selStart = start + prefix.length;
      commit(next, { start: selStart, end: selStart + text.length });
    };

    const prefixLines = (makePrefix: (line: string, index: number) => string) => {
      const lineStart = start === 0 ? 0 : value.lastIndexOf("\n", start - 1) + 1;
      const after = end > start ? value.indexOf("\n", end - 1) : value.indexOf("\n", start);
      const lineEnd = after === -1 ? value.length : after;
      const lines = value.slice(lineStart, lineEnd).split("\n");
      const out = lines
        .map((line, index) => {
          const m = line.match(/^(\s*)(#{1,6}\s+|[-*]\s+|\d+\.\s+|>\s+)?(.*)$/);
          const indent = m?.[1] ?? "";
          const body = m?.[3] ?? line;
          return indent + makePrefix(body, index) + body;
        })
        .join("\n");
      const next = value.slice(0, lineStart) + out + value.slice(lineEnd);
      commit(next, { start: lineStart, end: lineStart + out.length });
    };

    switch (action) {
      case "bold":
        wrap("**", "**", "bold text");
        break;
      case "italic":
        wrap("*", "*", "italic text");
        break;
      case "bullet":
        prefixLines(() => "- ");
        break;
      case "ordered":
        prefixLines((_line, index) => `${index + 1}. `);
        break;
      case "quote":
        prefixLines(() => "> ");
        break;
      case "code": {
        const text = selected || "// code";
        const before = start > 0 && value[start - 1] !== "\n" ? "\n" : "";
        const after = end < value.length && value[end] !== "\n" ? "\n" : "";
        const inserted = `${before}\`\`\`\n${text}\n\`\`\`${after}`;
        const next = value.slice(0, start) + inserted + value.slice(end);
        const selStart = start + before.length + 4;
        commit(next, { start: selStart, end: selStart + text.length });
        break;
      }
      case "table": {
        const table = "\n| Column 1 | Column 2 |\n| --- | --- |\n| Value | Value |\n";
        const next = value.slice(0, start) + table + value.slice(end);
        const caret = start + table.length;
        commit(next, { start: caret, end: caret });
        break;
      }
      case "link":
        wrap("[", "](https://)", "link text");
        break;
    }
  }

  const folderName = activeDoc
    ? (folders.find((folder) => folder.id === activeDoc.folderId)?.name ?? "Workspace")
    : "Workspace";
  const openDocs = openTabs
    .map((id) => docs.find((doc) => doc.id === id))
    .filter((doc): doc is Doc => Boolean(doc));

  return (
    <main className="editor-area" aria-label="Document editor">
      <div className="doc-tabs" role="tablist" aria-label="Open documents">
        {openDocs.map((doc) => {
          const active = doc.id === activeDocId;
          return (
            <div
              key={doc.id}
              role="tab"
              aria-selected={active}
              tabIndex={0}
              className={`doc-tab${active ? " is-active" : ""}`}
              data-testid={`tab-${doc.id}`}
              onClick={() => onOpenDoc(doc.id)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onOpenDoc(doc.id);
                }
              }}
            >
              {doc.kind === "note" ? <StickyNote size={13} /> : <FileText size={13} />}
              <span className="tab-title">{doc.title}</span>
              {active && saveState === "saving" ? <span className="tab-dot" aria-hidden="true" /> : null}
              <button
                type="button"
                className="tab-close"
                aria-label={`Close ${doc.title}`}
                data-testid={`close-tab-${doc.id}`}
                onClick={(event) => {
                  event.stopPropagation();
                  onCloseTab(doc.id);
                }}
              >
                <X size={12} />
              </button>
            </div>
          );
        })}
        <Tooltip label="New document" side="bottom">
          <button
            type="button"
            className="tab-add"
            aria-label="New document"
            data-testid="tab-new-document"
            onClick={onCreateDoc}
          >
            <FilePlus size={14} />
          </button>
        </Tooltip>
      </div>

      {activeDoc && isOfficeDoc ? (
        <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>
          {officeError ? (
            <div className="ln-empty" style={{ margin: 24 }}>{officeError}</div>
          ) : officeDoc ? (
            <Suspense fallback={<div className="ln-empty" style={{ margin: 24 }}>Loading viewer…</div>}>
              <DocumentViewer doc={officeDoc} />
            </Suspense>
          ) : (
            <div className="ln-empty" style={{ margin: 24 }}>Loading {activeDoc.title}…</div>
          )}
        </div>
      ) : activeDoc ? (
        <>
          <div className="editor-toolbar" role="toolbar" aria-label="Formatting">
            <div className="ln-select-wrap toolbar-heading">
              <select
                className="ln-select"
                aria-label="Block type"
                data-testid="heading-select"
                defaultValue=""
                onChange={(event) => {
                  const value = event.currentTarget.value;
                  if (value === "") applyHeading(0);
                  else applyHeading(Number(value) as 1 | 2 | 3);
                  event.currentTarget.value = "";
                }}
              >
                <option value="">Paragraph</option>
                <option value="1">Heading 1</option>
                <option value="2">Heading 2</option>
                <option value="3">Heading 3</option>
              </select>
              <ChevronDown size={13} />
            </div>

            <span className="toolbar-divider" />

            <Tooltip label="Bold">
              <button
                type="button"
                className="ln-btn ln-btn--ghost ln-btn--icon ln-btn--sm"
                aria-label="Bold"
                data-testid="format-bold"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => applyFormat("bold")}
              >
                <Bold size={15} />
              </button>
            </Tooltip>
            <Tooltip label="Italic">
              <button
                type="button"
                className="ln-btn ln-btn--ghost ln-btn--icon ln-btn--sm"
                aria-label="Italic"
                data-testid="format-italic"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => applyFormat("italic")}
              >
                <Italic size={15} />
              </button>
            </Tooltip>

            <span className="toolbar-divider" />

            <Tooltip label="Bullet list">
              <button
                type="button"
                className="ln-btn ln-btn--ghost ln-btn--icon ln-btn--sm"
                aria-label="Bullet list"
                data-testid="format-bullet"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => applyFormat("bullet")}
              >
                <List size={15} />
              </button>
            </Tooltip>
            <Tooltip label="Numbered list">
              <button
                type="button"
                className="ln-btn ln-btn--ghost ln-btn--icon ln-btn--sm"
                aria-label="Numbered list"
                data-testid="format-ordered"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => applyFormat("ordered")}
              >
                <ListOrdered size={15} />
              </button>
            </Tooltip>

            <span className="toolbar-divider" />

            <Tooltip label="Code block">
              <button
                type="button"
                className="ln-btn ln-btn--ghost ln-btn--icon ln-btn--sm"
                aria-label="Code block"
                data-testid="format-code"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => applyFormat("code")}
              >
                <Code size={15} />
              </button>
            </Tooltip>
            <Tooltip label="Insert table">
              <button
                type="button"
                className="ln-btn ln-btn--ghost ln-btn--icon ln-btn--sm"
                aria-label="Insert table"
                data-testid="format-table"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => applyFormat("table")}
              >
                <Table size={15} />
              </button>
            </Tooltip>
            <Tooltip label="Link">
              <button
                type="button"
                className="ln-btn ln-btn--ghost ln-btn--icon ln-btn--sm"
                aria-label="Link"
                data-testid="format-link"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => applyFormat("link")}
              >
                <Link2 size={15} />
              </button>
            </Tooltip>
            <Tooltip label="Quote">
              <button
                type="button"
                className="ln-btn ln-btn--ghost ln-btn--icon ln-btn--sm"
                aria-label="Quote"
                data-testid="format-quote"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => applyFormat("quote")}
              >
                <Quote size={15} />
              </button>
            </Tooltip>

            <span className="toolbar-divider" />

            <Tooltip label={isRecording ? "Stop & insert voice note" : "Record & transcribe voice note"}>
              <button
                type="button"
                className={`ln-btn ln-btn--sm${isRecording ? " ln-btn--primary" : " ln-btn--ghost"}`}
                aria-label={isRecording ? "Stop and insert voice note" : "Record voice note"}
                data-testid="editor-voice-btn"
                style={isRecording ? { background: "#dc2626", borderColor: "#dc2626", color: "#fff", gap: 5 } : { gap: 5 }}
                onClick={() => (isRecording ? stopVoiceNote(true) : startVoiceNote())}
              >
                {isRecording ? <Square size={12} fill="currentColor" /> : <Mic size={14} />}
                <span>{isRecording ? fmtDuration(recSeconds) : "Voice"}</span>
              </button>
            </Tooltip>

            {onCreateFlashcard ? (
              <Tooltip label="Turn selected text into an FSRS flashcard">
                <button
                  type="button"
                  className="ln-btn ln-btn--ghost ln-btn--sm"
                  aria-label="Create flashcard from selection"
                  style={{ gap: 5 }}
                  onClick={() => {
                    const el = textareaRef.current;
                    let selected = "";
                    if (el && el.selectionEnd > el.selectionStart) {
                      selected = content.slice(el.selectionStart, el.selectionEnd).trim();
                    } else if (content.trim()) {
                      const lines = content.split("\n").map((l) => l.trim()).filter(Boolean);
                      selected = lines[lines.length - 1] ?? "";
                    }
                    if (!selected) return;
                    const colonIdx = selected.indexOf(":");
                    const front =
                      colonIdx > 3 && colonIdx < 60
                        ? selected.slice(0, colonIdx).trim()
                        : `Explain: ${selected.slice(0, 80)}${selected.length > 80 ? "…" : ""}`;
                    onCreateFlashcard(folderName, front, selected, activeDoc.id);
                  }}
                >
                  <Layers size={13} />
                  <span>+ Card</span>
                </button>
              </Tooltip>
            ) : null}

            <span className="toolbar-spacer" />

            <div className="ln-btn-group" role="group" aria-label="Editor view">
              <button
                type="button"
                className="ln-btn"
                aria-pressed={viewMode === "edit"}
                data-testid="view-edit"
                onClick={() => setViewMode("edit")}
              >
                Edit
              </button>
              <button
                type="button"
                className="ln-btn"
                aria-pressed={viewMode === "preview"}
                data-testid="view-preview"
                onClick={() => setViewMode("preview")}
              >
                Preview
              </button>
            </div>
          </div>

          {isRecording ? (
            <div
              role="status"
              aria-live="polite"
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: "8px 16px",
                background: "rgba(220, 38, 38, 0.08)",
                borderBottom: "1px solid rgba(220, 38, 38, 0.25)",
                fontSize: 12,
              }}
            >
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: "50%",
                  background: "#dc2626",
                  flex: "none",
                }}
              />
              <strong style={{ color: "#dc2626", flex: "none" }}>
                Recording · {fmtDuration(recSeconds)}
              </strong>
              <span
                style={{
                  flex: 1,
                  minWidth: 0,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                  color: "var(--ln-color-text-secondary)",
                }}
              >
                {liveTranscript ||
                  (speechSupported
                    ? "Listening… speak to transcribe directly into this note"
                    : "Recording audio clip (live transcription unavailable in this WebView)")}
              </span>
              <button
                type="button"
                className="ln-btn ln-btn--ghost ln-btn--sm"
                onClick={() => stopVoiceNote(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="ln-btn ln-btn--primary ln-btn--sm"
                onClick={() => stopVoiceNote(true)}
              >
                Stop &amp; insert
              </button>
            </div>
          ) : null}

          {!isRecording && (voiceError || (voiceClip && voiceClip.docId === activeDoc.id)) ? (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: "6px 16px",
                background: "var(--ln-color-surface-sunken)",
                borderBottom: "1px solid var(--ln-color-border-subtle)",
                fontSize: 12,
              }}
            >
              {voiceClip && voiceClip.docId === activeDoc.id ? (
                <>
                  <Mic size={13} style={{ color: "var(--ln-color-text-tertiary)", flex: "none" }} />
                  <span style={{ color: "var(--ln-color-text-secondary)", flex: "none" }}>
                    Voice clip ({voiceClip.duration})
                  </span>
                  <audio controls src={voiceClip.url} style={{ height: 28, flex: 1, minWidth: 160 }} />
                </>
              ) : null}
              {voiceError ? (
                <span style={{ color: "var(--ln-color-text-secondary)", flex: 1 }}>{voiceError}</span>
              ) : null}
              <button
                type="button"
                className="ln-btn ln-btn--ghost ln-btn--icon ln-btn--sm"
                aria-label="Dismiss voice bar"
                onClick={() => {
                  setVoiceError(null);
                  if (voiceClip?.url) URL.revokeObjectURL(voiceClip.url);
                  setVoiceClip(null);
                }}
              >
                <X size={13} />
              </button>
            </div>
          ) : null}

          <div className="editor-scroll">
            <div className="editor-page">
              <input
                className="editor-title"
                aria-label="Document title"
                data-testid="doc-title"
                value={activeDoc.title}
                onChange={(event) => onChangeDoc(activeDoc.id, { title: event.target.value })}
                placeholder="Untitled"
              />

              <div className="editor-meta">
                <span className="meta-path">
                  <FolderIcon size={12} />
                  {folderName}
                </span>
                <span>·</span>
                <span>{activeDoc.updatedLabel}</span>
                {activeDoc.kind === "note" ? <span className="ln-badge">Note</span> : null}
                {onTogglePrivacy ? (
                  <Tooltip
                    label={
                      activeDoc.isPrivate
                        ? "Private — excluded from AI. Click to allow AI context."
                        : "Shared with local AI. Click to mark Private."
                    }
                  >
                    <button
                      type="button"
                      className={`ln-badge${activeDoc.isPrivate ? " ln-badge--warning" : ""}`}
                      data-testid="editor-privacy-toggle"
                      style={{ cursor: "pointer", gap: 4, border: "1px solid var(--ln-color-border)" }}
                      onClick={() => onTogglePrivacy(activeDoc.id)}
                    >
                      {activeDoc.isPrivate ? <Lock size={10} /> : <Unlock size={10} />}
                      {activeDoc.isPrivate ? "Private" : "AI Shared"}
                    </button>
                  </Tooltip>
                ) : activeDoc.isPrivate ? (
                  <span className="ln-badge ln-badge--warning">
                    <Lock size={10} />
                    Private
                  </span>
                ) : null}
                <span
                  className={`editor-save${saveState === "saving" ? " is-saving" : ""}`}
                  data-testid="editor-save"
                >
                  {saveState === "saving" ? (
                    <>
                      <Loader2 size={12} className="spin" />
                      Saving…
                    </>
                  ) : (
                    <>
                      <Check size={12} />
                      Saved
                    </>
                  )}
                </span>
              </div>

              {viewMode === "edit" ? (
                <div style={{ position: "relative" }}>
                  <textarea
                    ref={textareaRef}
                    className="md-textarea"
                    aria-label="Markdown editor"
                    data-testid="markdown-editor"
                    spellCheck={false}
                    value={activeDoc.content}
                    placeholder="Start writing in Markdown… (use [[Note Title]] to link notes)"
                    onChange={(event) => {
                      const val = event.target.value;
                      const pos = event.target.selectionStart ?? val.length;
                      onChangeDoc(activeDoc.id, { content: val });
                      const before = val.slice(0, pos);
                      const m = /\[\[([^\]\n]*)$/.exec(before);
                      if (m) {
                        setWikiSuggest({
                          query: m[1],
                          start: pos - m[1].length,
                          end: pos,
                        });
                      } else {
                        setWikiSuggest(null);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Escape" && wikiSuggest) {
                        e.preventDefault();
                        setWikiSuggest(null);
                      }
                    }}
                  />
                  {wikiSuggest ? (() => {
                    const q = wikiSuggest.query.trim().toLowerCase();
                    const matches = docs
                      .filter(
                        (d) =>
                          d.id !== activeDoc.id &&
                          (!q || d.title.toLowerCase().includes(q)),
                      )
                      .slice(0, 6);
                    if (matches.length === 0 && !q) return null;
                    return (
                      <div
                        className="ln-menu"
                        role="listbox"
                        aria-label="Link to note"
                        style={{
                          position: "absolute",
                          top: 8,
                          right: 0,
                          width: 240,
                          zIndex: 30,
                          boxShadow: "var(--ln-shadow-md)",
                        }}
                      >
                        <div className="ln-menu-label">Link note ([[...]])</div>
                        {matches.map((target) => (
                          <button
                            key={target.id}
                            type="button"
                            className="ln-menu-item"
                            onMouseDown={(ev) => ev.preventDefault()}
                            onClick={() => {
                              const inserted = `${target.title}]]`;
                              const next =
                                activeDoc.content.slice(0, wikiSuggest.start) +
                                inserted +
                                activeDoc.content.slice(wikiSuggest.end);
                              const caret = wikiSuggest.start + inserted.length;
                              commit(next, { start: caret, end: caret });
                              setWikiSuggest(null);
                            }}
                          >
                            <FileText size={13} />
                            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                              {target.title}
                            </span>
                          </button>
                        ))}
                        {matches.length === 0 && onCreateDocWithTitle ? (
                          <button
                            type="button"
                            className="ln-menu-item"
                            onMouseDown={(ev) => ev.preventDefault()}
                            onClick={() => {
                              const title = wikiSuggest.query.trim();
                              const inserted = `${title}]]`;
                              const next =
                                activeDoc.content.slice(0, wikiSuggest.start) +
                                inserted +
                                activeDoc.content.slice(wikiSuggest.end);
                              const caret = wikiSuggest.start + inserted.length;
                              commit(next, { start: caret, end: caret });
                              setWikiSuggest(null);
                              onCreateDocWithTitle(title);
                            }}
                          >
                            <FilePlus size={13} />
                            <span>Create “{wikiSuggest.query.trim()}”</span>
                          </button>
                        ) : null}
                      </div>
                    );
                  })() : null}
                </div>
              ) : (
                <MarkdownPreview
                  content={activeDoc.content}
                  onOpenWikiLink={(target) => {
                    const q = target.trim().toLowerCase();
                    const found = docs.find(
                      (d) =>
                        d.id.toLowerCase() === q || d.title.trim().toLowerCase() === q,
                    );
                    if (found) onOpenDoc(found.id);
                    else if (target.trim() && onCreateDocWithTitle) onCreateDocWithTitle(target.trim());
                  }}
                />
              )}

              {/* Real Obsidian-style Backlinks section */}
              {(() => {
                const needleTitle = activeDoc.title.trim().toLowerCase();
                const needleId = activeDoc.id.toLowerCase();
                const backlinks = docs.filter((other) => {
                  if (other.id === activeDoc.id) return false;
                  const matches = other.content.match(/\[\[([^\]]+)\]\]/g) ?? [];
                  return matches.some((raw) => {
                    const target = raw.slice(2, -2).split("|")[0].trim().toLowerCase();
                    return (needleTitle && target === needleTitle) || target === needleId;
                  });
                });
                if (backlinks.length === 0) return null;
                return (
                  <section className="editor-backlinks" aria-label="Backlinks">
                    <div className="editor-backlinks-head">
                      <Link2 size={13} />
                      <span>Backlinks ({backlinks.length})</span>
                    </div>
                    <div className="editor-backlinks-list">
                      {backlinks.map((src) => {
                        const snippetLine =
                          src.content
                            .split("\n")
                            .find((line) => line.includes("[[")) ?? src.content.slice(0, 100);
                        return (
                          <button
                            key={src.id}
                            type="button"
                            className="editor-backlink-item"
                            onClick={() => onOpenDoc(src.id)}
                          >
                            <strong>{src.title}</strong>
                            <span className="ln-stat-label">{snippetLine.slice(0, 110)}</span>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                );
              })()}
            </div>
          </div>

          <div className="editor-foot">
            <span>Markdown · UTF-8</span>
            <span data-testid="word-count">
              {words} {words === 1 ? "word" : "words"} · {chars} {chars === 1 ? "character" : "characters"}
            </span>
          </div>
        </>
      ) : (
        <div className="editor-empty">
          <FileText size={22} />
          <h2>No document open</h2>
          <p>Pick a document from the explorer, or create a new one.</p>
          <button type="button" className="ln-btn ln-btn--primary ln-btn--sm" onClick={onCreateDoc}>
            <FilePlus size={14} />
            New document
          </button>
        </div>
      )}
    </main>
  );
}
