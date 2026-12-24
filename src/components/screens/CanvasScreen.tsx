import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Maximize2, Minus, MousePointer2, Plus, Trash2 } from "lucide-react";

type CardColor = "default" | "accent" | "slate" | "ochre" | "terracotta";

interface CanvasCard {
  id: string;
  x: number;
  y: number;
  title: string;
  body: string;
  color: CardColor;
  isGroup?: boolean;
}

interface CanvasEdge {
  id: string;
  from: string;
  to: string;
  label?: string;
}

interface CanvasState {
  cards: CanvasCard[];
  edges: CanvasEdge[];
  zoom: number;
}

const ACCENT_MAP: Record<CardColor, string> = {
  default: "var(--ln-color-border-strong)",
  accent: "var(--ln-color-accent)",
  slate: "var(--ln-color-text-tertiary)",
  ochre: "var(--ln-color-warning-text)",
  terracotta: "var(--ln-color-danger-text)",
};

const DEFAULT_STATE: CanvasState = {
  cards: [
    {
      id: "c-welcome",
      x: 140,
      y: 120,
      title: "Concept Card",
      body: "Drag cards anywhere on the dot-grid canvas. Double-click a title to rename it.",
      color: "accent",
    },
  ],
  edges: [],
  zoom: 1,
};

interface CanvasScreenProps {
  workspaceId: string;
}

export function CanvasScreen({ workspaceId }: CanvasScreenProps) {
  const storageKey = `ln:canvas:${workspaceId || "default"}`;
  const [state, setState] = useState<CanvasState>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) return JSON.parse(raw) as CanvasState;
    } catch {
      // ignore
    }
    return DEFAULT_STATE;
  });
  const [connectFrom, setConnectFrom] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const dragRef = useRef<{ id: string; startX: number; startY: number; origX: number; origY: number } | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(state));
    } catch {
      // ignore
    }
  }, [storageKey, state]);

  const cardMap = useMemo(() => new Map(state.cards.map((c) => [c.id, c])), [state.cards]);

  function addCard(isGroup = false) {
    const offset = state.cards.length * 28;
    const card: CanvasCard = {
      id: `c-${Date.now()}`,
      x: 160 + (offset % 260),
      y: 120 + (offset % 180),
      title: isGroup ? "Section Group" : "New Concept",
      body: isGroup ? "" : "Write notes here…",
      color: isGroup ? "slate" : "default",
      isGroup,
    };
    setState((s) => ({ ...s, cards: [...s.cards, card] }));
    setSelectedId(card.id);
  }

  function deleteCard(id: string) {
    setState((s) => ({
      ...s,
      cards: s.cards.filter((c) => c.id !== id),
      edges: s.edges.filter((e) => e.from !== id && e.to !== id),
    }));
    if (selectedId === id) setSelectedId(null);
    if (connectFrom === id) setConnectFrom(null);
  }

  function handlePointerMove(e: React.PointerEvent) {
    const d = dragRef.current;
    if (!d) return;
    const dx = (e.clientX - d.startX) / state.zoom;
    const dy = (e.clientY - d.startY) / state.zoom;
    setState((s) => ({
      ...s,
      cards: s.cards.map((c) =>
        c.id === d.id ? { ...c, x: Math.round((d.origX + dx) / 10) * 10, y: Math.round((d.origY + dy) / 10) * 10 } : c,
      ),
    }));
  }

  return (
    <div
      style={{
        position: "relative",
        flex: 1,
        minWidth: 0,
        minHeight: 0,
        overflow: "hidden",
        backgroundColor: "var(--ln-color-bg)",
        backgroundImage: "radial-gradient(var(--ln-color-border-strong) 1px, transparent 1px)",
        backgroundSize: `${20 * state.zoom}px ${20 * state.zoom}px`,
      }}
      onPointerMove={handlePointerMove}
      onPointerUp={() => {
        dragRef.current = null;
      }}
      onClick={() => setSelectedId(null)}
    >
      {/* Top-left board pill */}
      <div
        style={{
          position: "absolute",
          top: 14,
          left: 14,
          zIndex: 10,
          display: "flex",
          alignItems: "center",
          gap: 8,
          padding: "6px 12px",
          borderRadius: "var(--ln-radius-md)",
          background: "var(--ln-color-surface)",
          border: "1px solid var(--ln-color-border)",
          fontSize: 12.5,
          fontWeight: 600,
        }}
      >
        <span>Knowledge Canvas</span>
        <span className="ln-stat-label" style={{ fontWeight: 400 }}>
          {state.cards.length} cards
        </span>
      </div>

      {/* Zoomed canvas layer */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          transform: `scale(${state.zoom})`,
          transformOrigin: "0 0",
        }}
      >
        <svg style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}>
          {state.edges.map((edge) => {
            const from = cardMap.get(edge.from);
            const to = cardMap.get(edge.to);
            if (!from || !to) return null;
            const x1 = from.x + 120;
            const y1 = from.y + 52;
            const x2 = to.x + 120;
            const y2 = to.y + 52;
            const mx = (x1 + x2) / 2;
            return (
              <path
                key={edge.id}
                d={`M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`}
                fill="none"
                stroke="var(--ln-color-accent)"
                strokeWidth={2}
                opacity={0.75}
              />
            );
          })}
        </svg>

        {state.cards.map((card) => {
          const isSelected = selectedId === card.id;
          return (
            <div
              key={card.id}
              onClick={(e) => {
                e.stopPropagation();
                if (connectFrom && connectFrom !== card.id) {
                  setState((s) => ({
                    ...s,
                    edges: [...s.edges, { id: `e-${Date.now()}`, from: connectFrom, to: card.id }],
                  }));
                  setConnectFrom(null);
                  return;
                }
                setSelectedId(card.id);
              }}
              onPointerDown={(e) => {
                if ((e.target as HTMLElement).tagName === "TEXTAREA" || (e.target as HTMLElement).tagName === "INPUT") return;
                dragRef.current = { id: card.id, startX: e.clientX, startY: e.clientY, origX: card.x, origY: card.y };
              }}
              style={{
                position: "absolute",
                left: card.x,
                top: card.y,
                width: card.isGroup ? 340 : 240,
                minHeight: card.isGroup ? 200 : 104,
                padding: 12,
                borderRadius: "var(--ln-radius-lg)",
                background: card.isGroup ? "var(--ln-color-surface-sunken)" : "var(--ln-color-surface)",
                border: isSelected ? "1.5px solid var(--ln-color-accent)" : "1px solid var(--ln-color-border)",
                borderTop: `3px solid ${ACCENT_MAP[card.color]}`,
                cursor: "grab",
                display: "flex",
                flexDirection: "column",
                gap: 6,
                zIndex: card.isGroup ? 1 : 2,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                <input
                  value={card.title}
                  onChange={(e) =>
                    setState((s) => ({
                      ...s,
                      cards: s.cards.map((c) => (c.id === card.id ? { ...c, title: e.target.value } : c)),
                    }))
                  }
                  style={{
                    flex: 1,
                    minWidth: 0,
                    border: 0,
                    background: "transparent",
                    fontSize: 13,
                    fontWeight: 600,
                    color: "var(--ln-color-text)",
                    outline: "none",
                  }}
                />
                {isSelected ? (
                  <button
                    type="button"
                    className="ln-btn ln-btn--ghost ln-btn--icon ln-btn--sm"
                    style={{ width: 22, height: 22 }}
                    aria-label="Delete card"
                    onClick={() => deleteCard(card.id)}
                  >
                    <Trash2 size={12} />
                  </button>
                ) : null}
              </div>
              {!card.isGroup ? (
                <textarea
                  value={card.body}
                  onChange={(e) =>
                    setState((s) => ({
                      ...s,
                      cards: s.cards.map((c) => (c.id === card.id ? { ...c, body: e.target.value } : c)),
                    }))
                  }
                  rows={3}
                  style={{
                    border: 0,
                    background: "transparent",
                    resize: "none",
                    fontSize: 12.5,
                    lineHeight: 1.5,
                    color: "var(--ln-color-text-secondary)",
                    outline: "none",
                  }}
                />
              ) : null}
            </div>
          );
        })}
      </div>

      {/* Miro-style floating bottom dock */}
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          position: "absolute",
          bottom: 18,
          left: "50%",
          transform: "translateX(-50%)",
          zIndex: 10,
          display: "flex",
          alignItems: "center",
          gap: 4,
          height: 44,
          padding: "0 8px",
          borderRadius: 12,
          background: "var(--ln-color-surface)",
          border: "1px solid var(--ln-color-border)",
        }}
      >
        <button
          type="button"
          className="ln-btn ln-btn--ghost ln-btn--sm"
          style={{ height: 32, fontSize: 12 }}
          onClick={() => setConnectFrom(null)}
        >
          <MousePointer2 size={14} /> Select
        </button>
        <button
          type="button"
          className="ln-btn ln-btn--secondary ln-btn--sm"
          style={{ height: 32, fontSize: 12 }}
          onClick={() => addCard(false)}
        >
          <Plus size={14} /> Card
        </button>
        <button
          type="button"
          className="ln-btn ln-btn--ghost ln-btn--sm"
          style={{ height: 32, fontSize: 12 }}
          onClick={() => addCard(true)}
        >
          <Maximize2 size={14} /> Section
        </button>
        <button
          type="button"
          className={`ln-btn ln-btn--sm ${connectFrom ? "ln-btn--primary" : "ln-btn--ghost"}`}
          style={{ height: 32, fontSize: 12 }}
          disabled={!selectedId && !connectFrom}
          onClick={() => setConnectFrom((prev) => (prev ? null : selectedId))}
        >
          <ArrowRight size={14} /> {connectFrom ? "Click target…" : "Connect"}
        </button>
      </div>

      {/* Bottom-right zoom indicator */}
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          position: "absolute",
          bottom: 18,
          right: 18,
          zIndex: 10,
          display: "flex",
          alignItems: "center",
          gap: 4,
          padding: "4px 8px",
          borderRadius: "var(--ln-radius-md)",
          background: "var(--ln-color-surface)",
          border: "1px solid var(--ln-color-border)",
          fontFamily: "var(--ln-font-mono)",
          fontSize: 11.5,
        }}
      >
        <button
          type="button"
          className="ln-btn ln-btn--ghost ln-btn--icon ln-btn--sm"
          style={{ width: 22, height: 22 }}
          onClick={() => setState((s) => ({ ...s, zoom: Math.max(0.5, Number((s.zoom - 0.1).toFixed(1))) }))}
        >
          <Minus size={12} />
        </button>
        <span>{Math.round(state.zoom * 100)}%</span>
        <button
          type="button"
          className="ln-btn ln-btn--ghost ln-btn--icon ln-btn--sm"
          style={{ width: 22, height: 22 }}
          onClick={() => setState((s) => ({ ...s, zoom: Math.min(2, Number((s.zoom + 0.1).toFixed(1))) }))}
        >
          <Plus size={12} />
        </button>
      </div>
    </div>
  );
}
