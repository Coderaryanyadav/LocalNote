import { useEffect, useMemo, useState } from "react";
import { CheckSquare, FileText, Search, X } from "lucide-react";
import type { Doc } from "../../types/models";
import type { TaskItem } from "../../types/screens";
import { formatDocTitle } from "../../lib/format";

interface SemanticSearchModalProps {
  open: boolean;
  docs: Doc[];
  tasks: TaskItem[];
  onClose: () => void;
  onOpenDoc: (id: string) => void;
  onNavigate: (view: string) => void;
}

type SearchHit =
  | { key: string; kind: "note"; id: string; title: string; meta: string }
  | { key: string; kind: "task"; id: string; title: string; meta: string };

export function SemanticSearchModal({
  open,
  docs,
  tasks,
  onClose,
  onOpenDoc,
  onNavigate,
}: SemanticSearchModalProps) {
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<"all" | "notes" | "tasks">("all");
  const [activeIdx, setActiveIdx] = useState(0);

  useEffect(() => {
    if (!open) {
      setQuery("");
      setScope("all");
      setActiveIdx(0);
    }
  }, [open]);

  const hits = useMemo<SearchHit[]>(() => {
    const q = query.trim().toLowerCase();
    const list: SearchHit[] = [];

    if (scope === "all" || scope === "notes") {
      for (const d of docs) {
        const display = formatDocTitle(d.title);
        if (!q || display.toLowerCase().includes(q) || d.content.toLowerCase().includes(q)) {
          list.push({
            key: `n-${d.id}`,
            kind: "note",
            id: d.id,
            title: display,
            meta: d.updatedLabel || "Note",
          });
        }
      }
    }
    if (scope === "all" || scope === "tasks") {
      for (const t of tasks) {
        if (!q || t.title.toLowerCase().includes(q)) {
          list.push({
            key: `t-${t.id}`,
            kind: "task",
            id: t.id,
            title: t.title,
            meta: t.dueDate ?? "Task",
          });
        }
      }
    }
    return list;
  }, [query, scope, docs, tasks]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query, scope]);

  function openHit(hit: SearchHit) {
    if (hit.kind === "note") onOpenDoc(hit.id);
    else onNavigate("tasks");
    onClose();
  }

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIdx((i) => (hits.length === 0 ? 0 : (i + 1) % hits.length));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIdx((i) => (hits.length === 0 ? 0 : (i - 1 + hits.length) % hits.length));
      } else if (e.key === "Enter" && hits[activeIdx]) {
        e.preventDefault();
        openHit(hits[activeIdx]);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose, hits, activeIdx]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!open) return null;

  return (
    <div
      className="modal-scrim"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="search-modal" role="dialog" aria-modal="true" aria-label="Global semantic search">
        <div className="search-modal-input-row">
          <Search size={16} style={{ color: "var(--ln-color-text-tertiary)" }} />
          <input
            className="search-modal-input"
            autoFocus
            placeholder="Search notes and tasks…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button
            type="button"
            className="ln-btn ln-btn--ghost ln-btn--icon ln-btn--sm"
            aria-label="Close search"
            onClick={onClose}
          >
            <X size={15} />
          </button>
        </div>

        <div style={{ display: "flex", gap: 6, padding: "8px 14px", borderBottom: "1px solid var(--ln-color-border-subtle)" }}>
          {(["all", "notes", "tasks"] as const).map((key) => (
            <button
              key={key}
              type="button"
              className={`ln-btn ln-btn--sm ${scope === key ? "ln-btn--secondary" : "ln-btn--ghost"}`}
              onClick={() => setScope(key)}
            >
              {key[0].toUpperCase() + key.slice(1)}
            </button>
          ))}
        </div>

        <div style={{ overflowY: "auto", padding: 10, display: "flex", flexDirection: "column", gap: 4 }}>
          {hits.length === 0 ? (
            <div className="ln-empty" style={{ margin: 8 }}>No matches found for “{query}”.</div>
          ) : (
            hits.map((hit, idx) => (
              <button
                key={hit.key}
                type="button"
                className={`ln-list-row${idx === activeIdx ? " is-selected" : ""}`}
                onMouseEnter={() => setActiveIdx(idx)}
                onClick={() => openHit(hit)}
              >
                <span style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                  {hit.kind === "note" ? (
                    <FileText size={14} style={{ color: "var(--ln-color-text-tertiary)" }} />
                  ) : (
                    <CheckSquare size={14} style={{ color: "var(--ln-color-text-tertiary)" }} />
                  )}
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {hit.title}
                  </span>
                </span>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6, flex: "none" }}>
                  <span className="ln-stat-label">{hit.meta}</span>
                  <span className="ln-badge">
                    {hit.kind[0].toUpperCase() + hit.kind.slice(1)}
                  </span>
                </span>
              </button>
            ))
          )}
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "8px 14px",
            borderTop: "1px solid var(--ln-color-border-subtle)",
            background: "var(--ln-color-surface-sunken)",
            fontSize: 11,
            color: "var(--ln-color-text-tertiary)",
          }}
        >
          <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
            <span><kbd className="ln-kbd">↑↓</kbd> Navigate</span>
            <span><kbd className="ln-kbd">↵</kbd> Open</span>
          </span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <kbd className="ln-kbd">Esc</kbd> Close
          </span>
        </div>
      </div>
    </div>
  );
}
