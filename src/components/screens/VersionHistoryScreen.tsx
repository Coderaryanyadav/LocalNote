import { useState } from "react";
import { History, RotateCcw } from "lucide-react";
import type { VersionSnapshot } from "../../data/sampleScreens";

interface VersionHistoryScreenProps {
  docTitle: string;
  versions: VersionSnapshot[];
  onRestore: (content: string, version: string) => void;
}

export function VersionHistoryScreen({ docTitle, versions, onRestore }: VersionHistoryScreenProps) {
  const [selectedId, setSelectedId] = useState(versions[0]?.id ?? "");

  if (versions.length === 0) {
    return (
      <div className="screen-scroll">
        <div className="screen-inner">
          <div className="screen-header">
            <div>
              <h1 className="screen-title">Version History &amp; Diff</h1>
              <p className="screen-subtitle">{docTitle} · Local snapshots</p>
            </div>
          </div>
          <div className="ln-empty" style={{ minHeight: 260 }}>
            <History size={22} style={{ opacity: 0.5 }} />
            <div style={{ fontWeight: 600 }}>No snapshots yet</div>
            <div className="ln-card-desc">
              Save changes to a document in the Workspace Editor to record local version snapshots here.
            </div>
          </div>
        </div>
      </div>
    );
  }

  const selected = versions.find((v) => v.id === selectedId) ?? versions[0];
  const prev = versions[Math.min(versions.indexOf(selected) + 1, versions.length - 1)];

  const oldLines = new Set((prev?.content ?? "").split("\n"));
  const newLines = (selected?.content ?? "").split("\n");

  return (
    <div className="screen-scroll">
      <div className="screen-inner">
        <div className="screen-header">
          <div>
            <h1 className="screen-title">Version History &amp; Diff</h1>
            <p className="screen-subtitle">{docTitle} · Local snapshots</p>
          </div>
          {selected ? (
            <button
              type="button"
              className="ln-btn ln-btn--primary"
              onClick={() => onRestore(selected.content, selected.version)}
            >
              <RotateCcw size={14} />
              <span>Restore {selected.version}</span>
            </button>
          ) : null}
        </div>

        <div className="ln-grid-main">
          <section className="ln-card" style={{ padding: 0, overflow: "hidden" }}>
            <div style={{ padding: "10px 14px", borderBottom: "1px solid var(--ln-color-border)", fontWeight: 600, fontSize: 12 }}>
              Comparing {prev?.version ?? "base"} → {selected?.version}
            </div>
            <div style={{ padding: "8px 0" }}>
              {newLines.map((line, i) => {
                const isAdded = prev && selected?.id !== prev.id && !oldLines.has(line) && line.trim() !== "";
                return (
                  <div key={i} className={`diff-line${isAdded ? " diff-add" : ""}`}>
                    {isAdded ? "+ " : "  "}
                    {line || " "}
                  </div>
                );
              })}
            </div>
          </section>

          <aside className="ln-card" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <h2 className="ln-card-title" style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <History size={14} /> Snapshots
            </h2>
            {versions.map((v) => (
              <button
                key={v.id}
                type="button"
                className={`ln-list-row${v.id === selected?.id ? " is-selected" : ""}`}
                style={{ flexDirection: "column", alignItems: "flex-start", gap: 2 }}
                onClick={() => setSelectedId(v.id)}
              >
                <div style={{ display: "flex", justifyContent: "space-between", width: "100%" }}>
                  <strong>{v.version} — {v.label}</strong>
                  <span className="ln-stat-label">+{v.added} / -{v.removed}</span>
                </div>
                <span className="ln-stat-label">{v.timestamp}</span>
              </button>
            ))}
          </aside>
        </div>
      </div>
    </div>
  );
}
