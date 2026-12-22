import { useEffect, useRef, useState } from "react";
import {
  Bold,
  Check,
  ChevronDown,
  Code,
  FilePlus,
  FileText,
  Folder as FolderIcon,
  Italic,
  Link2,
  List,
  ListOrdered,
  Loader2,
  Lock,
  Quote,
  StickyNote,
  Table,
  X,
} from "lucide-react";
import type { Doc, Folder } from "../data/sample";
import { Tooltip } from "./Tooltip";
import { MarkdownPreview } from "./MarkdownPreview";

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
  onChangeDoc: (id: string, patch: Partial<Doc>) => void;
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
  onChangeDoc,
}: EditorProps) {
  const [viewMode, setViewMode] = useState<ViewMode>("edit");
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const pendingSelection = useRef<{ start: number; end: number } | null>(null);

  const content = activeDoc?.content ?? "";
  const words = content.trim() === "" ? 0 : content.trim().split(/\s+/).length;
  const chars = content.length;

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
      const lineStart = value.lastIndexOf("\n", start - 1) + 1;
      const after = end > start ? value.indexOf("\n", end - 1) : value.indexOf("\n", start);
      const lineEnd = after === -1 ? value.length : after;
      const lines = value.slice(lineStart, lineEnd).split("\n");
      const out = lines
        .map((line, index) => {
          const clean = line.replace(/^(\s*)(#{1,6}\s+|[-*]\s+|\d+\.\s+|>\s+)/, "$1");
          return makePrefix(clean, index) + clean;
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

      {activeDoc ? (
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
                {activeDoc.isPrivate ? (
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
                <textarea
                  ref={textareaRef}
                  className="md-textarea"
                  aria-label="Markdown editor"
                  data-testid="markdown-editor"
                  spellCheck={false}
                  value={activeDoc.content}
                  placeholder="Start writing in Markdown…"
                  onChange={(event) => onChangeDoc(activeDoc.id, { content: event.target.value })}
                />
              ) : (
                <MarkdownPreview content={activeDoc.content} />
              )}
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
