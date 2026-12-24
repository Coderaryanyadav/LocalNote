import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Card } from "@openuidev/react-ui";
import {
  Check,
  ChevronDown,
  Copy,
  Cpu,
  FileText,
  History,
  ListChecks,
  PanelRight,
  Pencil,
  Plus,
  Send,
  Sparkles,
  Square,
  Trash2,
} from "lucide-react";
import { MarkdownPreview } from "./MarkdownPreview";

/** Ensures inline headings/lists emitted by small local models render as clean blocks. */
function normalizeAiMarkdown(raw: string): string {
  return raw
    .replace(/\s+(#{1,4}\s+)/g, "\n\n$1")
    .replace(/\s+\*\s+\*\*/g, "\n- **")
    .replace(/\s+(\d+\.\s+\*\*)/g, "\n$1")
    .trim();
}
import type {
  Conversation,
  ModelOption,
  SourceRef,
  SuggestedAction,
} from "../types/models";

const QUICK_PROMPTS: SuggestedAction[] = [
  {
    id: "summarize",
    label: "Summarize this note",
    prompt: "Summarize the active note and list its key points.",
  },
  {
    id: "due-today",
    label: "Tasks due today",
    prompt: "Which tasks are due today or overdue?",
  },
  {
    id: "related",
    label: "Find related notes",
    prompt: "Find notes that relate to the active document.",
  },
];
import { Tooltip } from "./Tooltip";
import { useDismiss } from "../lib/hooks";

interface AiPanelProps {
  width: number;
  models: ModelOption[];
  selectedModelId: string;
  onSelectModel: (id: string) => void;
  conversations: Conversation[];
  activeConversationId: string;
  onSelectConversation: (id: string) => void;
  onNewConversation: () => void;
  onRenameConversation?: (id: string, title: string) => void;
  onDeleteConversation?: (id: string) => void;
  onSendMessage: (text: string) => void;
  activeDocTitle: string;
  aiOnline?: boolean;
  aiLoading?: boolean;
  aiGenerating?: boolean;
  onStopGeneration?: () => void;
  onUndoAiEdit?: (docId: string, previousContent: string, messageId: string) => void;
  onStartLmStudio?: () => void;
  onOpenDoc: (id: string) => void;
  onInsertIntoNote?: (content: string) => void;
  onClose: () => void;
  onToast: (message: string) => void;
}

function SourceChip({
  source,
  onOpenDoc,
  onToast,
}: {
  source: SourceRef;
  onOpenDoc: (id: string) => void;
  onToast: (message: string) => void;
}) {
  const label = source.docId ? `Open source: ${source.title}` : `Task source: ${source.title}`;
  return (
    <Tooltip label={label} side="top">
      <button
        type="button"
        className="ln-chip ai-source-chip"
        data-testid={`source-chip-${source.id}`}
        onClick={() => {
          if (source.docId) {
            onOpenDoc(source.docId);
            onToast(`Opened source: ${source.title}`);
          } else {
            onToast(`Task source: ${source.title}`);
          }
        }}
      >
        {source.kind === "note" ? <FileText size={12} /> : <ListChecks size={12} />}
        <span>{source.title}</span>
      </button>
    </Tooltip>
  );
}

export function AiPanel({
  width,
  models,
  selectedModelId,
  onSelectModel,
  conversations,
  activeConversationId,
  onSelectConversation,
  onNewConversation,
  onRenameConversation,
  onDeleteConversation,
  onSendMessage,
  activeDocTitle,
  aiOnline = false,
  aiLoading = false,
  aiGenerating = false,
  onStopGeneration,
  onUndoAiEdit,
  onStartLmStudio,
  onOpenDoc,
  onInsertIntoNote,
  onClose,
  onToast,
}: AiPanelProps) {
  const [input, setInput] = useState("");
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [historyMenuOpen, setHistoryMenuOpen] = useState(false);
  const [editingChatId, setEditingChatId] = useState<string | null>(null);
  const [editingChatTitle, setEditingChatTitle] = useState("");
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const messagesRef = useRef<HTMLDivElement>(null);

  const modelRef = useDismiss(modelMenuOpen, () => setModelMenuOpen(false));
  const historyRef = useDismiss(historyMenuOpen, () => setHistoryMenuOpen(false));

  const model =
    models.find((m) => m.id === selectedModelId) ??
    models[0] ?? {
      id: "",
      label: "No local model",
      meta: "Offline",
    };
  const conversation =
    conversations.find((c) => c.id === activeConversationId) ?? conversations[0];

  const lastMsgContent =
    conversation?.messages[conversation.messages.length - 1]?.content ?? "";

  useEffect(() => {
    const el = messagesRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [conversation?.id, conversation?.messages.length, lastMsgContent]);

  function send() {
    if (aiGenerating) return;
    const text = input.trim();
    if (!text) return;
    onSendMessage(text);
    setInput("");
  }

  function handleComposerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      if (!aiGenerating) send();
    }
  }

  function applySuggestion(prompt: string) {
    setInput(prompt);
    inputRef.current?.focus();
  }

  return (
    <aside className="ai-panel" aria-label="AI assistant preview" style={{ width }}>
      <header className="ai-header" style={{ gap: 8 }}>
        <span className="ai-header-title">
          <Sparkles size={15} />
          AI Assistant
        </span>
        <span
          className="status-dot"
          style={{
            background: aiLoading
              ? "var(--ln-color-warning-text)"
              : aiOnline
                ? "var(--ln-color-success-text)"
                : "var(--ln-color-text-tertiary)",
          }}
        />
        {!aiOnline && onStartLmStudio ? (
          <button
            type="button"
            className="ln-btn ln-btn--secondary ln-btn--sm"
            disabled={aiLoading}
            style={{ height: 22, fontSize: 10.5, padding: "0 8px" }}
            onClick={onStartLmStudio}
          >
            {aiLoading ? "Loading…" : "Load"}
          </button>
        ) : (
          <span style={{ fontSize: 11, color: aiOnline ? "var(--ln-color-success-text)" : "var(--ln-color-text-tertiary)", fontWeight: 500 }}>
            {aiLoading ? "Loading…" : aiOnline ? "Ready" : "Offline"}
          </span>
        )}
        <span className="spacer" />
        <Tooltip label="Collapse AI panel" shortcut="⌘J">
          <button
            type="button"
            className="ln-btn ln-btn--ghost ln-btn--icon ln-btn--sm"
            aria-label="Collapse AI panel"
            data-testid="ai-close"
            onClick={onClose}
          >
            <PanelRight size={16} />
          </button>
        </Tooltip>
      </header>

      <div className="ai-selectors" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr) auto", gap: 6, alignItems: "center", padding: "8px 10px" }}>
        <div className="popover-wrap" style={{ minWidth: 0 }} ref={modelRef}>
          <button
            type="button"
            className="ai-select-btn"
            style={{ width: "100%" }}
            aria-haspopup="menu"
            aria-expanded={modelMenuOpen}
            aria-label={`Model: ${model.label}`}
            data-testid="model-selector"
            onClick={() => setModelMenuOpen((v) => !v)}
          >
            <Cpu size={13} />
            <span className="ai-select-label">{model.label}</span>
            <ChevronDown size={12} />
          </button>
          {modelMenuOpen ? (
            <div className="ln-menu popover popover-left popover-wide" role="menu" aria-label="Models">
              <div className="ln-menu-label">Local models</div>
              {models.length === 0 ? (
                <div className="ln-stat-label" style={{ padding: "8px 10px" }}>
                  No local runtime connected. Start Ollama or LM Studio and check AI Lab.
                </div>
              ) : (
                models.map((option) => {
                  const active = option.id === model.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      role="menuitemradio"
                      aria-checked={active}
                      className="ln-menu-item"
                      data-testid={`model-${option.id}`}
                      onClick={() => {
                        onSelectModel(option.id);
                        setModelMenuOpen(false);
                      }}
                    >
                      <Cpu size={15} />
                      <span className="menu-item-text">
                        <span className="menu-item-title">{option.label}</span>
                        <span className="menu-item-desc">{option.meta}</span>
                      </span>
                      {active ? <Check size={15} className="menu-check" /> : null}
                    </button>
                  );
                })
              )}
            </div>
          ) : null}
        </div>

        <div className="popover-wrap" style={{ minWidth: 0 }} ref={historyRef}>
          <button
            type="button"
            className="ai-select-btn"
            style={{ width: "100%" }}
            aria-haspopup="menu"
            aria-expanded={historyMenuOpen}
            aria-label={`Conversation history: ${conversation?.title ?? "No conversation"}`}
            data-testid="conversation-selector"
            onClick={() => setHistoryMenuOpen((v) => !v)}
          >
            <History size={13} />
            <span className="ai-select-label">{conversation?.title ?? "No chat"}</span>
            <ChevronDown size={12} />
          </button>
          {historyMenuOpen ? (
            <div
              className="ln-menu popover popover-left popover-wide"
              role="menu"
              aria-label="Conversation history"
            >
              <div className="ln-menu-label">Conversation history</div>
              {conversations.map((item) => {
                const active = item.id === conversation?.id;
                const isEditing = editingChatId === item.id;
                return (
                  <div
                    key={item.id}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 4,
                      padding: "2px 4px",
                      borderRadius: "var(--ln-radius-sm)",
                      background: active ? "var(--ln-color-surface-sunken)" : "transparent",
                    }}
                  >
                    {isEditing ? (
                      <form
                        style={{ display: "flex", alignItems: "center", gap: 4, flex: 1, padding: "2px 4px" }}
                        onSubmit={(e) => {
                          e.preventDefault();
                          const next = editingChatTitle.trim();
                          if (next && onRenameConversation) onRenameConversation(item.id, next);
                          setEditingChatId(null);
                        }}
                      >
                        <input
                          className="ln-input"
                          style={{ height: 26, fontSize: 12, flex: 1, minWidth: 0 }}
                          value={editingChatTitle}
                          onChange={(e) => setEditingChatTitle(e.target.value)}
                          autoFocus
                          onKeyDown={(e) => {
                            if (e.key === "Escape") setEditingChatId(null);
                          }}
                        />
                        <button type="submit" className="ln-btn ln-btn--primary ln-btn--icon ln-btn--sm" style={{ width: 24, height: 24 }} aria-label="Save title">
                          <Check size={12} />
                        </button>
                      </form>
                    ) : (
                      <>
                        <button
                          type="button"
                          role="menuitemradio"
                          aria-checked={active}
                          className="ln-menu-item"
                          style={{ flex: 1, minWidth: 0, background: "transparent" }}
                          data-testid={`conversation-${item.id}`}
                          onClick={() => {
                            onSelectConversation(item.id);
                            setHistoryMenuOpen(false);
                          }}
                        >
                          <History size={14} />
                          <span className="menu-item-text">
                            <span className="menu-item-title">{item.title}</span>
                            <span className="menu-item-desc">{item.updatedLabel}</span>
                          </span>
                          {active ? <Check size={14} className="menu-check" /> : null}
                        </button>
                        {onRenameConversation ? (
                          <button
                            type="button"
                            className="ln-btn ln-btn--ghost ln-btn--icon ln-btn--sm"
                            style={{ width: 24, height: 24, flex: "none" }}
                            title="Rename chat"
                            aria-label="Rename chat"
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingChatId(item.id);
                              setEditingChatTitle(item.title);
                            }}
                          >
                            <Pencil size={12} />
                          </button>
                        ) : null}
                        {onDeleteConversation && conversations.length > 1 ? (
                          <button
                            type="button"
                            className="ln-btn ln-btn--ghost ln-btn--icon ln-btn--sm"
                            style={{ width: 24, height: 24, flex: "none", color: "var(--ln-color-text-tertiary)" }}
                            title="Delete chat"
                            aria-label="Delete chat"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteConversation(item.id);
                            }}
                          >
                            <Trash2 size={12} />
                          </button>
                        ) : null}
                      </>
                    )}
                  </div>
                );
              })}
              <div className="ln-menu-sep" />
              <button
                type="button"
                className="ln-menu-item"
                data-testid="new-conversation-menu"
                onClick={() => {
                  onNewConversation();
                  setHistoryMenuOpen(false);
                }}
              >
                <Plus size={15} />
                New conversation
              </button>
            </div>
          ) : null}
        </div>

        <Tooltip label="New conversation">
          <button
            type="button"
            className="ln-btn ln-btn--ghost ln-btn--icon ln-btn--sm"
            style={{ width: 28, height: 28 }}
            aria-label="New conversation"
            data-testid="new-conversation"
            onClick={onNewConversation}
          >
            <Plus size={15} />
          </button>
        </Tooltip>
      </div>

      <div className="ai-messages" ref={messagesRef} aria-label="Conversation messages">
        {conversation?.messages.map((message) =>
          message.role === "user" ? (
            <div key={message.id} className="ai-msg-user">
              {message.content}
            </div>
          ) : (
            <div key={message.id} className="ai-msg-assistant">
              <div className="ai-msg-head">
                <Sparkles size={12} />
                <span>{aiOnline ? "Local Assistant" : "Assistant"}</span>
                {message.isPreview ? <span className="ln-badge">Sample</span> : null}
              </div>
              <Card className="ai-msg-text" style={{ padding: 12, fontSize: 13, lineHeight: 1.6, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
                <MarkdownPreview content={normalizeAiMarkdown(message.content)} />
              </Card>
              <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 4 }}>
                <button
                  type="button"
                  className="ln-btn ln-btn--ghost ln-btn--sm"
                  style={{ height: 22, fontSize: 11, padding: "0 6px" }}
                  onClick={() => {
                    void navigator.clipboard?.writeText(message.content);
                    onToast?.("Copied response to clipboard.");
                  }}
                >
                  <Copy size={11} /> Copy
                </button>
                {onInsertIntoNote && activeDocTitle ? (
                  <button
                    type="button"
                    className="ln-btn ln-btn--ghost ln-btn--sm"
                    style={{ height: 22, fontSize: 11, padding: "0 6px" }}
                    onClick={() => onInsertIntoNote(message.content)}
                  >
                    <Plus size={11} /> Insert into note
                  </button>
                ) : null}
              </div>
              {message.undoEdit && onUndoAiEdit ? (
                <div style={{ marginTop: 6 }}>
                  <button
                    type="button"
                    className="ln-btn ln-btn--secondary ln-btn--sm"
                    style={{ height: 24, fontSize: 11 }}
                    onClick={() =>
                      onUndoAiEdit(
                        message.undoEdit!.docId,
                        message.undoEdit!.previousContent,
                        message.id,
                      )
                    }
                  >
                    Undo AI edit to “{message.undoEdit.docTitle}”
                  </button>
                </div>
              ) : null}
              {message.sources && message.sources.length > 0 ? (
                <div className="ai-sources">
                  <span className="ai-sources-label">Sources</span>
                  <div className="ai-source-list">
                    {message.sources.map((source) => (
                      <SourceChip
                        key={source.id}
                        source={source}
                        onOpenDoc={onOpenDoc}
                        onToast={onToast}
                      />
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          ),
        )}
      </div>

      <div className="ai-suggestions">
        <div
          data-testid="context-status"
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            fontSize: 11.5,
            color: "var(--ln-color-text-tertiary)",
            marginBottom: 6,
          }}
        >
          <FileText size={12} style={{ flex: "none" }} />
          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            Context: {activeDocTitle || "No active note"}
          </span>
        </div>
        <div className="ai-suggest-label">Suggested actions</div>
        <div className="ai-suggest-list">
          {QUICK_PROMPTS.map((action) => (
            <button
              key={action.id}
              type="button"
              className="ln-chip"
              data-testid={`suggestion-${action.id}`}
              onClick={() => applySuggestion(action.prompt)}
            >
              {action.label}
            </button>
          ))}
        </div>
      </div>

      <div className="ai-composer">
        <textarea
          ref={inputRef}
          className="ai-input"
          rows={2}
          placeholder="Ask about the active note…"
          aria-label="Message the AI assistant preview"
          data-testid="ai-input"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={handleComposerKeyDown}
        />
        <div className="ai-composer-foot">
          <span className="ai-composer-hint">
            {aiGenerating ? "Streaming locally…" : "Local AI · Enter to send"}
          </span>
          {aiGenerating && onStopGeneration ? (
            <Tooltip label="Stop generating" side="top">
              <button
                type="button"
                className="ln-btn ln-btn--secondary ln-btn--sm"
                aria-label="Stop generating"
                style={{ gap: 4, height: 26, color: "var(--ln-color-danger-text)", borderColor: "var(--ln-color-danger-border, rgba(220, 38, 38, 0.4))" }}
                onClick={onStopGeneration}
              >
                <Square size={11} fill="currentColor" />
                Stop
              </button>
            </Tooltip>
          ) : (
            <Tooltip label="Send message" side="top">
              <button
                type="button"
                className="ln-btn ln-btn--primary ln-btn--icon ln-btn--sm"
                aria-label="Send message"
                data-testid="ai-send"
                disabled={input.trim() === ""}
                onClick={send}
              >
                <Send size={14} />
              </button>
            </Tooltip>
          )}
        </div>
      </div>
    </aside>
  );
}
