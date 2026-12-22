import { useEffect, useState, type PointerEvent } from "react";
import { Download, Link2, Plus, RotateCcw, Save, Square, StickyNote, Trash2, Type } from "lucide-react";
import type { WhiteboardCard } from "../../data/sampleScreens";

interface WhiteboardEdge {
  id: string;
  from: string;
  to: string;
}

interface WhiteboardScreenProps {
  initialCards: WhiteboardCard[];
  onOpenDoc: (id: string) => void;
}

const STORAGE_KEY = "ln:whiteboard-scene";

export function WhiteboardScreen({ initialCards, onOpenDoc }: WhiteboardScreenProps) {
  const [cards, setCards] = useState<WhiteboardCard[]>(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as { cards?: WhiteboardCard[] };
        if (Array.isArray(parsed.cards) && parsed.cards.length > 0) return parsed.cards;
      }
    } catch {
      /* ignore corrupt storage */
    }
    return initialCards;
  });

  const [edges, setEdges] = useState<WhiteboardEdge[]>(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as { edges?: WhiteboardEdge[] };
        if (Array.isArray(parsed.edges)) return parsed.edges;
      }
    } catch {
      /* ignore */
    }
    return [{ id: "e-1", from: "wb-1", to: "wb-2" }];
  });

  const [drag, setDrag] = useState<{ id: string; ox: number; oy: number } | null>(null);
  const [connectFrom, setConnectFrom] = useState<string | null>(null);
  const [connectMode, setConnectMode] = useState(false);
  const [status, setStatus] = useState<string>("Local canvas ready");

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ cards, edges }));
    } catch {
      /* ignore quota errors */
    }
  }, [cards, edges]);

  function addItem(kind: "sticky" | "text" | "shape") {
    const id = `wb-${Date.now()}`;
    const tone: WhiteboardCard["tone"] =
      kind === "sticky" ? "warning" : kind === "shape" ? "accent" : "surface";
    const title = kind === "sticky" ? "Sticky note" : kind === "shape" ? "Concept box" : "Text block";
    setCards((prev) => [
      ...prev,
      {
        id,
        x: 60 + ((prev.length * 36) % 260),
        y: 60 + ((prev.length * 28) % 180),
        title,
        body: "Double-click text to edit.",
        tone,
      },
    ]);
    setStatus(`Added ${title.toLowerCase()}.`);
  }

  function removeCard(id: string) {
    setCards((prev) => prev.filter((c) => c.id !== id));
    setEdges((prev) => prev.filter((e) => e.from !== id && e.to !== id));
  }

  function handleCardClick(id: string) {
    if (!connectMode) return;
    if (!connectFrom) {
      setConnectFrom(id);
      setStatus("Select a target card to finish connector.");
    } else if (connectFrom !== id) {
      const exists = edges.some(
        (e) => (e.from === connectFrom && e.to === id) || (e.from === id && e.to === connectFrom),
      );
      if (!exists) {
        setEdges((prev) => [...prev, { id: `e-${Date.now()}`, from: connectFrom, to: id }]);
        setStatus("Connector added.");
      }
      setConnectFrom(null);
      setConnectMode(false);
    }
  }

  function saveNow() {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ cards, edges }));
    setStatus("Saved locally to browser storage.");
  }

  function exportJson() {
    const blob = new Blob([JSON.stringify({ cards, edges }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "localnote-whiteboard.json";
    a.click();
    URL.revokeObjectURL(url);
    setStatus("Exported localnote-whiteboard.json.");
  }

  function resetCanvas() {
    setCards(initialCards);
    setEdges([{ id: "e-1", from: "wb-1", to: "wb-2" }]);
    setConnectFrom(null);
    setConnectMode(false);
    setStatus("Canvas reset to default cards.");
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    if (!drag) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(8, e.clientX - rect.left - drag.ox);
    const y = Math.max(8, e.clientY - rect.top - drag.oy);
    setCards((prev) => prev.map((c) => (c.id === drag.id ? { ...c, x, y } : c)));
  }

  const cardMap = new Map(cards.map((c) => [c.id, c]));

  return (
    <div className="screen-scroll" style={{ display: "flex", flexDirection: "column" }}>
      <div className="screen-inner" style={{ flex: 1, width: "100%" }}>
        <div className="screen-header">
          <div>
            <h1 className="screen-title">Whiteboard</h1>
            <p className="screen-subtitle">{status}</p>
          </div>
          <div className="screen-actions">
            <button type="button" className="ln-btn ln-btn--secondary ln-btn--sm" onClick={() => addItem("sticky")}>
              <StickyNote size={14} /> Sticky
            </button>
            <button type="button" className="ln-btn ln-btn--secondary ln-btn--sm" onClick={() => addItem("shape")}>
              <Square size={14} /> Shape
            </button>
            <button type="button" className="ln-btn ln-btn--secondary ln-btn--sm" onClick={() => addItem("text")}>
              <Type size={14} /> Text
            </button>
            <button
              type="button"
              className={`ln-btn ln-btn--sm ${connectMode ? "ln-btn--primary" : "ln-btn--secondary"}`}
              onClick={() => {
                setConnectMode((v) => !v);
                setConnectFrom(null);
                setStatus(connectMode ? "Connector mode cancelled." : "Click two cards to connect them.");
              }}
            >
              <Link2 size={14} /> {connectMode ? "Connecting…" : "Connect"}
            </button>
            <button type="button" className="ln-btn ln-btn--secondary ln-btn--sm" onClick={saveNow}>
              <Save size={14} /> Save
            </button>
            <button type="button" className="ln-btn ln-btn--secondary ln-btn--sm" onClick={exportJson}>
              <Download size={14} /> Export
            </button>
            <button type="button" className="ln-btn ln-btn--ghost ln-btn--sm" onClick={resetCanvas}>
              <RotateCcw size={14} /> Reset
            </button>
          </div>
        </div>

        <div
          className="canvas-shell"
          onPointerMove={onPointerMove}
          onPointerUp={() => setDrag(null)}
          onPointerLeave={() => setDrag(null)}
        >
          <svg
            style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}
          >
            {edges.map((edge) => {
              const a = cardMap.get(edge.from);
              const b = cardMap.get(edge.to);
              if (!a || !b) return null;
              return (
                <line
                  key={edge.id}
                  x1={a.x + 110}
                  y1={a.y + 44}
                  x2={b.x + 110}
                  y2={b.y + 44}
                  stroke="var(--ln-color-accent)"
                  strokeWidth={2}
                  strokeDasharray="4 3"
                />
              );
            })}
          </svg>

          {cards.length === 0 ? (
            <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center" }}>
              <button type="button" className="ln-btn ln-btn--primary" onClick={() => addItem("sticky")}>
                <Plus size={14} /> Add first card
              </button>
            </div>
          ) : null}

          {cards.map((card) => {
            const isConnectStart = connectFrom === card.id;
            return (
              <div
                key={card.id}
                className={`wb-card tone-${card.tone}`}
                style={{
                  left: card.x,
                  top: card.y,
                  outline: isConnectStart ? "2px solid var(--ln-color-accent)" : undefined,
                }}
                onClick={() => handleCardClick(card.id)}
                onPointerDown={(e) => {
                  if (connectMode || (e.target as HTMLElement).tagName === "INPUT" || (e.target as HTMLElement).tagName === "TEXTAREA") return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  setDrag({ id: card.id, ox: e.clientX - rect.left, oy: e.clientY - rect.top });
                }}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                  <input
                    value={card.title}
                    onChange={(e) =>
                      setCards((prev) => prev.map((c) => (c.id === card.id ? { ...c, title: e.target.value } : c)))
                    }
                    style={{
                      border: 0,
                      background: "transparent",
                      fontWeight: 600,
                      fontSize: 13,
                      width: "100%",
                      outline: "none",
                    }}
                  />
                  <button
                    type="button"
                    className="ln-btn ln-btn--ghost ln-btn--icon ln-btn--sm"
                    style={{ width: 22, height: 22 }}
                    aria-label="Delete card"
                    onClick={(e) => {
                      e.stopPropagation();
                      removeCard(card.id);
                    }}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
                <textarea
                  value={card.body}
                  onChange={(e) =>
                    setCards((prev) => prev.map((c) => (c.id === card.id ? { ...c, body: e.target.value } : c)))
                  }
                  rows={2}
                  style={{
                    border: 0,
                    background: "transparent",
                    fontSize: 12,
                    color: "var(--ln-color-text-secondary)",
                    width: "100%",
                    marginTop: 4,
                    resize: "none",
                    outline: "none",
                  }}
                />
                {card.docId ? (
                  <button
                    type="button"
                    className="ln-btn ln-btn--ghost ln-btn--sm"
                    style={{ marginTop: 4, paddingLeft: 0 }}
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenDoc(card.docId!);
                    }}
                  >
                    Open linked note →
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
