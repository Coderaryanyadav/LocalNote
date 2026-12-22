import { useMemo, useState } from "react";
import { ShieldCheck } from "lucide-react";
import type { ContextSourceItem } from "../../data/sampleScreens";

interface ContextInspectorScreenProps {
  initialSources: ContextSourceItem[];
  onOpenDoc: (id: string) => void;
}

const TOKEN_BUDGET = 2048;

export function ContextInspectorScreen({ initialSources, onOpenDoc }: ContextInspectorScreenProps) {
  const [overrides, setOverrides] = useState<Record<string, boolean>>({});

  const sources = useMemo(
    () =>
      initialSources.map((s) => ({
        ...s,
        included: overrides[s.id] !== undefined ? overrides[s.id] : s.included,
      })),
    [initialSources, overrides],
  );

  const used = sources.filter((s) => s.included).reduce((sum, s) => sum + s.tokens, 0);
  const pct = Math.min(100, Math.round((used / TOKEN_BUDGET) * 100));

  function toggle(id: string, current: boolean) {
    setOverrides((prev) => ({ ...prev, [id]: !current }));
  }

  const payloadPreview = JSON.stringify(
    {
      budget: TOKEN_BUDGET,
      usedTokens: used,
      sources: sources
        .filter((s) => s.included)
        .map((s) => ({ title: s.title, kind: s.kind, tokens: s.tokens })),
    },
    null,
    2,
  );

  return (
    <div className="screen-scroll">
      <div className="screen-inner">
        <div className="screen-header">
          <div>
            <h1 className="screen-title">Context Inspector</h1>
            <p className="screen-subtitle">Transparent preview of what local sources enter the AI prompt.</p>
          </div>
          <span className="ln-badge ln-badge--accent">
            <ShieldCheck size={12} /> ~{used} / {TOKEN_BUDGET} est. tokens
          </span>
        </div>

        <div className="ln-card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
            <strong>Estimated token budget utilization</strong>
            <span>{pct}%</span>
          </div>
          <div className="ln-progress">
            <div className="ln-progress-bar" style={{ width: `${pct}%` }} />
          </div>
        </div>

        {sources.length === 0 ? (
          <div className="ln-empty" style={{ minHeight: 220 }}>
            <ShieldCheck size={22} style={{ opacity: 0.5 }} />
            <div style={{ fontWeight: 600 }}>No context sources yet</div>
            <div className="ln-card-desc">
              Create documents or tasks in your workspace to inspect what enters your local AI prompt.
            </div>
          </div>
        ) : (
          <div className="ln-grid-main">
            <section className="ln-card" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <h2 className="ln-card-title">Sources ({sources.length})</h2>
              {sources.map((src) => (
                <div key={src.id} className="ln-list-row">
                  <div>
                    <div style={{ fontWeight: 500 }}>{src.title}</div>
                    <div className="ln-stat-label">
                      {src.kind} · {src.tokens} tokens{src.reason ? ` · ${src.reason}` : ""}
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 6 }}>
                    {src.docId ? (
                      <button type="button" className="ln-btn ln-btn--ghost ln-btn--sm" onClick={() => onOpenDoc(src.docId!)}>
                        Note
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className={`ln-btn ln-btn--sm ${src.included ? "ln-btn--secondary" : "ln-btn--ghost"}`}
                      onClick={() => toggle(src.id, src.included)}
                    >
                      {src.included ? "Included" : "Excluded"}
                    </button>
                  </div>
                </div>
              ))}
            </section>

            <aside className="ln-card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <h2 className="ln-card-title">Payload preview</h2>
              <pre
                style={{
                  margin: 0,
                  padding: 12,
                  borderRadius: "var(--ln-radius-md)",
                  background: "var(--ln-color-surface-sunken)",
                  border: "1px solid var(--ln-color-border)",
                  fontFamily: "var(--ln-font-mono)",
                  fontSize: 11,
                  overflowX: "auto",
                }}
              >
                {payloadPreview}
              </pre>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}
