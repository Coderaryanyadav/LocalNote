import { useState } from "react";
import { Share2 } from "lucide-react";
import type { Doc } from "../../data/sample";

interface KnowledgeGraphScreenProps {
  docs: Doc[];
  onOpenDoc: (id: string) => void;
}

const NODE_POS = [
  { id: "ch3", x: 340, y: 180 },
  { id: "data-plan", x: 180, y: 120 },
  { id: "lit-notes", x: 500, y: 120 },
  { id: "reading-list", x: 480, y: 270 },
  { id: "quick-capture", x: 190, y: 280 },
  { id: "sitemap", x: 640, y: 200 },
  { id: "daily-22", x: 340, y: 340 },
];

const EDGES: [string, string][] = [
  ["ch3", "data-plan"],
  ["ch3", "lit-notes"],
  ["ch3", "reading-list"],
  ["ch3", "daily-22"],
  ["data-plan", "quick-capture"],
  ["lit-notes", "reading-list"],
  ["daily-22", "quick-capture"],
];

export function KnowledgeGraphScreen({ docs, onOpenDoc }: KnowledgeGraphScreenProps) {
  const [selectedId, setSelectedId] = useState<string>(docs[0]?.id ?? "");

  if (docs.length === 0) {
    return (
      <div className="screen-scroll">
        <div className="screen-inner">
          <div className="screen-header">
            <div>
              <h1 className="screen-title">Knowledge Graph</h1>
              <p className="screen-subtitle">Explore backlinks and clusters across your local vault.</p>
            </div>
          </div>
          <div className="ln-empty" style={{ minHeight: 320 }}>
            <Share2 size={24} style={{ opacity: 0.5 }} />
            <div style={{ fontWeight: 600 }}>No documents yet</div>
            <div className="ln-card-desc">
              Create notes and link them with <code>[[Wiki links]]</code> to see your graph grow here.
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Place known nodes at preset positions and arrange any real user docs cleanly in a circle.
  const presetMap = new Map(NODE_POS.map((n) => [n.id, n]));
  const positioned = docs.map((doc, idx) => {
    const preset = presetMap.get(doc.id);
    if (preset) return { id: doc.id, x: preset.x, y: preset.y, doc };
    const angle = (idx / Math.max(docs.length, 1)) * Math.PI * 2;
    return {
      id: doc.id,
      x: 390 + Math.cos(angle) * 190,
      y: 210 + Math.sin(angle) * 125,
      doc,
    };
  });
  const posMap = new Map(positioned.map((n) => [n.id, n]));
  const visibleEdges = EDGES.filter(([a, b]) => posMap.has(a) && posMap.has(b));

  const selectedDoc = docs.find((d) => d.id === selectedId) ?? docs[0];

  return (
    <div className="screen-scroll">
      <div className="screen-inner">
        <div className="screen-header">
          <div>
            <h1 className="screen-title">Knowledge Graph</h1>
            <p className="screen-subtitle">Explore backlinks and clusters across your local vault.</p>
          </div>
          {selectedDoc ? (
            <button type="button" className="ln-btn ln-btn--primary" onClick={() => onOpenDoc(selectedDoc.id)}>
              Open “{selectedDoc.title}”
            </button>
          ) : null}
        </div>

        <div className="ln-grid-main">
          <div className="ln-card" style={{ padding: 0, overflow: "hidden" }}>
            <svg viewBox="0 0 780 420" style={{ width: "100%", height: "auto", display: "block", background: "var(--ln-color-surface-sunken)" }}>
              {visibleEdges.map(([a, b]) => {
                const pa = posMap.get(a)!;
                const pb = posMap.get(b)!;
                const active = a === selectedDoc?.id || b === selectedDoc?.id;
                return (
                  <line
                    key={`${a}-${b}`}
                    x1={pa.x}
                    y1={pa.y}
                    x2={pb.x}
                    y2={pb.y}
                    stroke={active ? "var(--ln-color-accent)" : "var(--ln-color-border-strong)"}
                    strokeWidth={active ? 2.2 : 1.2}
                    strokeOpacity={active ? 1 : 0.7}
                  />
                );
              })}
              {positioned.map(({ id, x, y, doc }) => {
                const isSelected = id === selectedDoc?.id;
                return (
                  <g key={id} style={{ cursor: "pointer" }} onClick={() => setSelectedId(id)}>
                    <circle
                      cx={x}
                      cy={y}
                      r={isSelected ? 18 : 13}
                      fill={isSelected ? "var(--ln-color-accent)" : "var(--ln-color-surface)"}
                      stroke={isSelected ? "var(--ln-color-accent-hover)" : "var(--ln-color-border-strong)"}
                      strokeWidth={2}
                    />
                    <text
                      x={x}
                      y={y + 30}
                      textAnchor="middle"
                      fontSize="11"
                      fill="var(--ln-color-text)"
                      fontWeight={isSelected ? 600 : 400}
                    >
                      {doc.title}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <aside className="ln-card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <h2 className="ln-card-title">{selectedDoc?.title ?? "Select a node"}</h2>
            {selectedDoc ? (
              <>
                <div className="ln-stat-label">
                  {selectedDoc.kind} · Updated {selectedDoc.updatedLabel}
                  {selectedDoc.isPrivate ? " · Private" : ""}
                </div>
                <p className="ln-card-desc">
                  Connected notes:{" "}
                  {visibleEdges.filter(([a, b]) => a === selectedDoc.id || b === selectedDoc.id).length}
                </p>
                <button type="button" className="ln-btn ln-btn--secondary" onClick={() => onOpenDoc(selectedDoc.id)}>
                  Open in Workspace Editor
                </button>
              </>
            ) : null}
          </aside>
        </div>
      </div>
    </div>
  );
}
