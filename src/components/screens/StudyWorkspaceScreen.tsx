import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import {
  BookOpen,
  FileText,
  FileUp,
  PenTool,
  PlayCircle,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react";
import type { Doc } from "../../data/sample";
import type { StudyHighlight } from "../../data/sampleScreens";
import { detectActiveLocalProvider } from "../../lib/aiProvider";

interface StudyWorkspaceScreenProps {
  doc?: Doc;
  highlights: StudyHighlight[];
  onOpenFlashcards: () => void;
  onOpenDoc: (id: string) => void;
}

type DraftLayout = "draft3" | "draft1" | "draft2";

function toYouTubeEmbed(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    if (url.hostname.includes("youtu.be")) {
      const id = url.pathname.replace("/", "");
      return id ? `https://www.youtube.com/embed/${id}` : null;
    }
    if (url.hostname.includes("youtube.com")) {
      const id = url.searchParams.get("v");
      if (id) return `https://www.youtube.com/embed/${id}`;
      if (url.pathname.startsWith("/embed/")) return trimmed;
    }
  } catch {
    return null;
  }
  return null;
}

export function StudyWorkspaceScreen({
  doc,
  highlights,
  onOpenFlashcards,
  onOpenDoc,
}: StudyWorkspaceScreenProps) {
  const [layout, setLayout] = useState<DraftLayout>("draft3");
  const [bottomLeftTab, setBottomLeftTab] = useState<"notes" | "whiteboard">("notes");
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [pdfName, setPdfName] = useState<string | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);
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

  const [chatInput, setChatInput] = useState("");
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState<
    { id: string; role: "user" | "assistant"; text: string }[]
  >([
    {
      id: "ai-0",
      role: "assistant",
      text: "Ask a question about your active document or study notes. Requests go directly to local Ollama at http://127.0.0.1:11434.",
    },
  ]);

  useEffect(() => {
    try {
      window.localStorage.setItem("ln:study-notes", notesText);
    } catch {
      /* ignore */
    }
  }, [notesText]);

  useEffect(() => {
    return () => {
      if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    };
  }, [pdfUrl]);

  function handlePdfSelected(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      setPdfError("Only PDF files (.pdf) are supported in the textbook viewer.");
      return;
    }
    if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    setPdfError(null);
    setPdfName(file.name);
    setPdfUrl(URL.createObjectURL(file));
    e.target.value = "";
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
    const model = window.localStorage.getItem("ln:model")?.replace(/^"|"$/g, "") || "llama3.2:3b";

    setMessages((prev) => [
      ...prev,
      { id: `u-${now}`, role: "user", text },
      { id: replyId, role: "assistant", text: `Thinking with ${model}…` },
    ]);
    setChatInput("");
    setSending(true);

    const docContext =
      doc && !doc.isPrivate
        ? `Active document ("${doc.title}"):\n${doc.content.slice(0, 2000)}`
        : "No active shared document (private notes are excluded).";
    const noteContext = notesText.trim()
      ? `\n\nStudy notes:\n${notesText.slice(0, 1500)}`
      : "";

    try {
      const detected = await detectActiveLocalProvider(model);
      if (!detected) {
        throw new Error(
          "No local AI runtime detected. Start LM Studio (127.0.0.1:1234) or Ollama (127.0.0.1:11434).",
        );
      }
      const reply = await detected.provider.chat({
        model: detected.model,
        messages: [
          {
            role: "system",
            content: `You are LocalNote's offline local study assistant. Answer using only this authorized context:\n\n${docContext}${noteContext}`,
          },
          { role: "user", content: text },
        ],
      });
      setMessages((prev) =>
        prev.map((m) =>
          m.id === replyId ? { ...m, text: reply || "(Empty response from model)" } : m,
        ),
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === replyId
            ? {
                ...m,
                text: `Local AI error: ${msg}`,
              }
            : m,
        ),
      );
    } finally {
      setSending(false);
    }
  }

  const textbookPane = (
    <section
      className="ln-card"
      style={{ display: "flex", flexDirection: "column", minHeight: 0, overflow: "hidden", padding: 0 }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "8px 12px",
          borderBottom: "1px solid var(--ln-color-border)",
          background: "var(--ln-color-surface-sunken)",
          gap: 8,
        }}
      >
        <span style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 600, fontSize: 12, minWidth: 0 }}>
          <BookOpen size={14} style={{ color: "var(--ln-color-accent)" }} />
          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {pdfName ?? "Textbook / PDF"}
          </span>
        </span>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf"
            style={{ display: "none" }}
            onChange={handlePdfSelected}
          />
          <button
            type="button"
            className="ln-btn ln-btn--secondary ln-btn--sm"
            onClick={() => fileInputRef.current?.click()}
          >
            <FileUp size={12} /> Open PDF
          </button>
          {pdfUrl ? (
            <button
              type="button"
              className="ln-btn ln-btn--ghost ln-btn--sm"
              onClick={() => {
                URL.revokeObjectURL(pdfUrl);
                setPdfUrl(null);
                setPdfName(null);
              }}
            >
              <Trash2 size={12} />
            </button>
          ) : null}
        </div>
      </div>

      {pdfError ? (
        <div className="ln-notice" style={{ margin: 10 }}>
          {pdfError}
        </div>
      ) : null}

      {pdfUrl ? (
        <iframe
          title={pdfName ?? "Local PDF viewer"}
          src={pdfUrl}
          style={{ width: "100%", flex: 1, border: 0, minHeight: 220 }}
        />
      ) : (
        <div style={{ padding: 16, overflowY: "auto", flex: 1, display: "flex", flexDirection: "column", gap: 10 }}>
          {doc ? (
            <>
              <div className="ln-badge ln-badge--accent" style={{ alignSelf: "flex-start" }}>
                Active note: {doc.title}
              </div>
              <p style={{ margin: 0, fontSize: 13, lineHeight: 1.6, whiteSpace: "pre-wrap" }}>
                {doc.content.slice(0, 620) || "This note is currently empty."}
              </p>
            </>
          ) : (
            <div style={{ color: "var(--ln-color-text-secondary)", fontSize: 12 }}>
              Click <strong>Open PDF</strong> to read a local textbook file side by side with your notes and AI assistant.
            </div>
          )}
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
      style={{ display: "flex", flexDirection: "column", minHeight: 0, overflow: "hidden", padding: 0 }}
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
            Whiteboard
          </button>
        </div>
        {doc ? (
          <button type="button" className="ln-btn ln-btn--ghost ln-btn--sm" onClick={() => onOpenDoc(doc.id)}>
            Full editor
          </button>
        ) : null}
      </div>

      {bottomLeftTab === "notes" ? (
        <textarea
          className="ln-textarea"
          value={notesText}
          onChange={(e) => setNotesText(e.target.value)}
          placeholder="Take study notes here (saved locally in this session)…"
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
        <div
          className="canvas-shell"
          style={{
            border: 0,
            borderRadius: 0,
            minHeight: 140,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "var(--ln-color-text-secondary)",
            fontSize: 12,
            padding: 12,
            textAlign: "center",
          }}
        >
          Use the Whiteboard screen from the left rail for draggable cards, connectors, and JSON export.
        </div>
      )}
    </section>
  );

  const youtubePane = (
    <section
      className="ln-card"
      style={{ display: "flex", flexDirection: "column", minHeight: 0, overflow: "hidden", padding: 0 }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "8px 12px",
          borderBottom: "1px solid var(--ln-color-border)",
          background: "var(--ln-color-surface-sunken)",
        }}
      >
        <span style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 600, fontSize: 12 }}>
          <PlayCircle size={14} style={{ color: "var(--ln-color-secondary)" }} />
          YouTube Lecture
        </span>
        {ytEmbed ? (
          <button
            type="button"
            className="ln-btn ln-btn--ghost ln-btn--sm"
            onClick={() => setYtEmbed(null)}
          >
            <Trash2 size={12} /> Clear
          </button>
        ) : null}
      </div>

      <form
        onSubmit={handleLoadYouTube}
        style={{ display: "flex", gap: 6, padding: "8px 10px", borderBottom: "1px solid var(--ln-color-border-subtle)" }}
      >
        <input
          className="ln-input"
          style={{ height: 28, fontSize: 12 }}
          placeholder="Paste YouTube URL and press Enter…"
          value={ytInput}
          onChange={(e) => setYtInput(e.target.value)}
        />
        <button type="submit" className="ln-btn ln-btn--secondary ln-btn--sm">
          Load
        </button>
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
      style={{ display: "flex", flexDirection: "column", minHeight: 0, overflow: "hidden", padding: 0 }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "8px 12px",
          borderBottom: "1px solid var(--ln-color-border)",
          background: "var(--ln-color-surface-sunken)",
        }}
      >
        <span style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 600, fontSize: 12 }}>
          <Sparkles size={14} style={{ color: "var(--ln-color-accent)" }} />
          Local AI Agent
        </span>
        <span className="ln-badge">127.0.0.1</span>
      </div>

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
            }}
          >
            {m.text}
          </div>
        ))}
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

  return (
    <div style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, minHeight: 0, padding: 14, gap: 12, background: "var(--ln-color-bg)" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>Study Workspace</h1>
          <p style={{ margin: 0, fontSize: 12, color: "var(--ln-color-text-secondary)" }}>
            Read, watch, take notes, and query your local AI side by side.
          </p>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <div className="ln-tabs" role="tablist" aria-label="Study layout draft">
            <button type="button" className={`ln-tab${layout === "draft1" ? " is-active" : ""}`} onClick={() => setLayout("draft1")}>
              Draft 1
            </button>
            <button type="button" className={`ln-tab${layout === "draft2" ? " is-active" : ""}`} onClick={() => setLayout("draft2")}>
              Draft 2
            </button>
            <button type="button" className={`ln-tab${layout === "draft3" ? " is-active" : ""}`} onClick={() => setLayout("draft3")}>
              Draft 3 (4-Pane)
            </button>
          </div>
          <button type="button" className="ln-btn ln-btn--secondary ln-btn--sm" onClick={onOpenFlashcards}>
            Flashcards
          </button>
        </div>
      </div>

      {layout === "draft3" ? (
        <div style={{ flex: 1, minHeight: 0, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <div style={{ display: "grid", gridTemplateRows: "1.15fr 0.85fr", gap: 12, minHeight: 0 }}>
            {textbookPane}
            {notesPane}
          </div>
          <div style={{ display: "grid", gridTemplateRows: "1fr 1fr", gap: 12, minHeight: 0 }}>
            {youtubePane}
            {aiAgentPane}
          </div>
        </div>
      ) : null}

      {layout === "draft1" ? (
        <div style={{ flex: 1, minHeight: 0, display: "grid", gridTemplateColumns: "1.1fr 0.9fr", gap: 12 }}>
          {textbookPane}
          <div style={{ display: "grid", gridTemplateRows: "1fr 1fr", gap: 12, minHeight: 0 }}>
            {youtubePane}
            {aiAgentPane}
          </div>
        </div>
      ) : null}

      {layout === "draft2" ? (
        <div style={{ flex: 1, minHeight: 0, display: "grid", gridTemplateColumns: "1.1fr 0.9fr", gap: 12 }}>
          {textbookPane}
          <div style={{ display: "grid", gridTemplateRows: "1fr 1fr", gap: 12, minHeight: 0 }}>
            {notesPane}
            {aiAgentPane}
          </div>
        </div>
      ) : null}
    </div>
  );
}
