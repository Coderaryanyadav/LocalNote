import { useEffect, useMemo, useState } from "react";
import { Check, Copy, ShieldCheck } from "lucide-react";
import type { ContextSourceItem } from "../../types/screens";
import { backend, isDesktopRuntime } from "../../lib/backend";
import { formatDocTitle } from "../../lib/format";
import { ResizableSplit } from "../ResizeHandle";

interface ContextInspectorScreenProps {
  workspaceId: string;
  initialSources: ContextSourceItem[];
  overrides?: Record<string, boolean>;
  onOpenDoc: (id: string) => void;
  onOverridesChange?: (overrides: Record<string, boolean>) => void;
}

function readConfiguredBudget(): number {
  try {
    const raw = window.localStorage.getItem("ln:ai-context-window");
    const parsed = raw ? Number(JSON.parse(raw)) : NaN;
    if (Number.isFinite(parsed) && parsed >= 512) return parsed;
  } catch {
    /* ignore */
  }
  return 8192;
}

function pluralTokens(n: number): string {
  return `${n} ${n === 1 ? "token" : "tokens"}`;
}

export function ContextInspectorScreen({
  workspaceId,
  initialSources,
  overrides: controlledOverrides,
  onOpenDoc,
  onOverridesChange,
}: ContextInspectorScreenProps) {
  const [localOverrides, setLocalOverrides] = useState<Record<string, boolean>>({});
  const overrides = controlledOverrides ?? localOverrides;
  const [copied, setCopied] = useState(false);
  const [tokenBudget, setTokenBudget] = useState<number>(() => readConfiguredBudget());

  useEffect(() => {
    if (!isDesktopRuntime()) return;
    let cancelled = false;
    Promise.all([
      backend.getSetting("ai_context_window").catch(() => null),
      backend.getSetting(`context_overrides:${workspaceId}`).catch(() => null),
    ]).then(([ctx, rawOverrides]) => {
      if (cancelled) return;
      if (ctx && Number.isFinite(Number(ctx)) && Number(ctx) >= 512) {
        setTokenBudget(Number(ctx));
      }
      if (!rawOverrides) {
        setLocalOverrides({});
        onOverridesChange?.({});
        return;
      }
      try {
        const parsed = JSON.parse(rawOverrides) as Record<string, boolean>;
        if (parsed && typeof parsed === "object") {
          setLocalOverrides(parsed);
          onOverridesChange?.(parsed);
        }
      } catch {
        /* ignore */
      }
    });
    return () => {
      cancelled = true;
    };
  }, [workspaceId]); // eslint-disable-line react-hooks/exhaustive-deps

  const sources = useMemo(
    () =>
      initialSources.map((s) => {
        const lockedPrivate = s.reason === "Private note";
        return {
          ...s,
          displayTitle: formatDocTitle(s.title),
          lockedPrivate,
          included: lockedPrivate
            ? false
            : overrides[s.id] !== undefined
              ? overrides[s.id]
              : s.included,
        };
      }),
    [initialSources, overrides],
  );

  const used = sources.filter((s) => s.included).reduce((sum, s) => sum + s.tokens, 0);
  const pct = Math.min(100, Math.round((used / tokenBudget) * 100));

  function toggle(id: string, current: boolean) {
    const target = initialSources.find((s) => s.id === id);
    if (target?.reason === "Private note") return;
    const next = { ...overrides, [id]: !current };
    setLocalOverrides(next);
    onOverridesChange?.(next);
    if (isDesktopRuntime()) {
      backend.setSetting(`context_overrides:${workspaceId}`, JSON.stringify(next)).catch(() => {
        /* ignore */
      });
    }
  }

  const payloadPreview = JSON.stringify(
    {
      budget: tokenBudget,
      usedTokens: used,
      sources: sources
        .filter((s) => s.included)
        .map((s) => ({ title: s.displayTitle, kind: s.kind, tokens: s.tokens })),
    },
    null,
    2,
  );

  function copyPayload() {
    navigator.clipboard
      ?.writeText(payloadPreview)
      .then(() => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1800);
      })
      .catch(() => {
        /* ignore clipboard errors */
      });
  }

  return (
    <div className="screen-scroll">
      <div className="screen-inner">
        <div className="screen-header">
          <div>
            <h1 className="screen-title">Context Inspector</h1>
            <p className="screen-subtitle">Transparent preview of what local sources enter the AI prompt.</p>
          </div>
          <span className="ln-badge ln-badge--accent">
            <ShieldCheck size={12} /> ~{used} / {tokenBudget} est. tokens
          </span>
        </div>

        <div className="ln-card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
            <strong>Estimated token budget utilization</strong>
            <span style={{ color: used > tokenBudget ? "var(--ln-color-danger-text)" : undefined }}>
              {pct}%{used > tokenBudget ? " — Over budget" : ""}
            </span>
          </div>
          <div className="ln-progress">
            <div
              className={`ln-progress-bar${used > tokenBudget ? " warning" : ""}`}
              style={{ width: `${pct}%` }}
            />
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
          <ResizableSplit
            storageKey="ln:split:context"
            defaultRatio={0.62}
            minRatio={0.32}
            maxRatio={0.82}
            label="Resize context sources and payload preview"
            first={
              <section className="ln-card" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <h2 className="ln-card-title">Sources ({sources.length})</h2>
                {sources.map((src) => {
                  const kindLabel =
                    src.kind === "note" ? "Note" : src.kind === "task" ? "Task" : "Project";
                  return (
                    <div key={src.id} className="ln-list-row">
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {src.displayTitle}
                        </div>
                        <div className="ln-stat-label">
                          {kindLabel} · {pluralTokens(src.tokens)}
                          {src.reason ? ` · ${src.reason}` : ""}
                        </div>
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: 6, flex: "none" }}>
                        {src.docId ? (
                          <button
                            type="button"
                            className="ln-badge"
                            style={{ cursor: "pointer" }}
                            onClick={() => onOpenDoc(src.docId!)}
                          >
                            Note
                          </button>
                        ) : (
                          <span className="ln-badge">{kindLabel}</span>
                        )}
                        <button
                          type="button"
                          role="switch"
                          aria-checked={src.included}
                          className={`ln-btn ln-btn--sm ${
                            src.reason === "Private note"
                              ? "ln-btn--ghost"
                              : src.included
                                ? "ln-btn--primary"
                                : "ln-btn--secondary"
                          }`}
                          disabled={src.reason === "Private note"}
                          title={
                            src.reason === "Private note"
                              ? "Private notes are locked and excluded from AI context"
                              : "Toggle inclusion in AI prompt"
                          }
                          onClick={() => {
                            if (src.reason !== "Private note") toggle(src.id, src.included);
                          }}
                        >
                          {src.reason === "Private note"
                            ? "Locked"
                            : src.included
                              ? "Included"
                              : "Excluded"}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </section>
            }
            second={
              <aside className="ln-card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                  <h2 className="ln-card-title">Payload preview</h2>
                  <button
                    type="button"
                    className="ln-btn ln-btn--secondary ln-btn--sm"
                    onClick={copyPayload}
                  >
                    {copied ? <Check size={12} /> : <Copy size={12} />}
                    <span>{copied ? "Copied" : "Copy"}</span>
                  </button>
                </div>
                <pre
                  style={{
                    margin: 0,
                    padding: 12,
                    borderRadius: "var(--ln-radius-md)",
                    background: "var(--ln-color-surface-sunken)",
                    border: "1px solid var(--ln-color-border)",
                    fontFamily: "var(--ln-font-mono)",
                    fontSize: 11,
                    lineHeight: 1.55,
                    overflowX: "auto",
                  }}
                >
                  {payloadPreview}
                </pre>
              </aside>
            }
          />
        )}
      </div>
    </div>
  );
}
