import { useState } from "react";
import { Lock, Moon, Shield, Sun } from "lucide-react";
import type { Doc } from "../../types/models";
import { backend, isDesktopRuntime } from "../../lib/backend";
import { formatError } from "../../lib/format";
import { ResizableSplit } from "../ResizeHandle";

interface SettingsScreenProps {
  workspaceId: string;
  theme: "light" | "dark";
  docs: Doc[];
  onToggleTheme: () => void;
  onTogglePrivacy: (docId: string) => void;
  onVaultOpened?: (workspaceId: string, name: string) => void;
  onToast: (message: string) => void;
}

export function SettingsScreen({
  workspaceId,
  theme,
  docs,
  onToggleTheme,
  onTogglePrivacy,
  onVaultOpened,
  onToast,
}: SettingsScreenProps) {
  const [section, setSection] = useState<"appearance" | "privacy" | "storage">("appearance");
  const [vaultName, setVaultName] = useState("");
  const [vaultPath, setVaultPath] = useState("");
  const [uiScale, setUiScale] = useState<string>(() => localStorage.getItem("ln:ui-scale") ?? "1");
  const [strictFolderAi, setStrictFolderAi] = useState<boolean>(
    () => localStorage.getItem("ln:ai-folder-only") !== "false",
  );

  function applyScale(val: string) {
    setUiScale(val);
    localStorage.setItem("ln:ui-scale", val);
    // Clear legacy CSS zoom (breaks 100vh/100vw viewport math in WKWebView).
    (document.documentElement.style as CSSStyleDeclaration & { zoom?: string }).zoom = "";
    const pct = val === "1.2" ? "112%" : val === "1.1" ? "106%" : "100%";
    document.documentElement.style.fontSize = pct;
    onToast(`Interface text size set to ${pct}.`);
  }

  return (
    <div className="screen-scroll">
      <div className="screen-inner">
        <div className="screen-header">
          <div>
            <h1 className="screen-title">Settings &amp; Privacy</h1>
            <p className="screen-subtitle">Appearance, local vault boundaries, and AI context exclusions.</p>
          </div>
        </div>

        <ResizableSplit
          storageKey="ln:split:settings"
          defaultRatio={0.64}
          minRatio={0.32}
          maxRatio={0.82}
          label="Resize settings and info panel"
          first={
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div className="ln-tabs" role="tablist">
              {(["appearance", "privacy", "storage"] as const).map((key) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={section === key}
                  className={`ln-tab${section === key ? " is-active" : ""}`}
                  onClick={() => setSection(key)}
                >
                  {key[0].toUpperCase() + key.slice(1)}
                </button>
              ))}
            </div>

            {section === "appearance" ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <section className="ln-card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div>
                    <h2 className="ln-card-title">Color theme</h2>
                    <p className="ln-card-desc">Current theme: {theme === "light" ? "Ink & Paper (Light)" : "Ink & Paper (Dark)"}</p>
                  </div>
                  <button type="button" className="ln-btn ln-btn--secondary" onClick={onToggleTheme}>
                    {theme === "light" ? <Moon size={14} /> : <Sun size={14} />}
                    <span>Switch to {theme === "light" ? "dark" : "light"}</span>
                  </button>
                </section>

                <section className="ln-card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                  <div>
                    <h2 className="ln-card-title">Interface scale</h2>
                    <p className="ln-card-desc">Make all text, buttons, and panels bigger across the whole app.</p>
                  </div>
                  <div style={{ display: "flex", gap: 6 }}>
                    {[
                      { label: "100%", value: "1" },
                      { label: "110%", value: "1.1" },
                      { label: "120%", value: "1.2" },
                    ].map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        className={`ln-btn ln-btn--sm ${uiScale === opt.value ? "ln-btn--primary" : "ln-btn--secondary"}`}
                        onClick={() => applyScale(opt.value)}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </section>

                <section className="ln-card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                  <div>
                    <h2 className="ln-card-title">AI folder isolation</h2>
                    <p className="ln-card-desc">Restrict AI answers strictly to notes inside the currently open folder.</p>
                  </div>
                  <button
                    type="button"
                    className={`ln-btn ln-btn--sm ${strictFolderAi ? "ln-btn--primary" : "ln-btn--secondary"}`}
                    onClick={() => {
                      const next = !strictFolderAi;
                      setStrictFolderAi(next);
                      localStorage.setItem("ln:ai-folder-only", String(next));
                      onToast(next ? "AI locked to active folder only." : "AI can search across vault.");
                    }}
                  >
                    {strictFolderAi ? "On (Recommended)" : "Off"}
                  </button>
                </section>

                <section className="ln-card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                  <div>
                    <h2 className="ln-card-title">Reset workspace layout</h2>
                    <p className="ln-card-desc">Clear saved split-pane widths and restore clean default proportions.</p>
                  </div>
                  <button
                    type="button"
                    className="ln-btn ln-btn--secondary ln-btn--sm"
                    onClick={() => {
                      Object.keys(localStorage)
                        .filter((k) => k.startsWith("ln:split:") || k.startsWith("ln:study:"))
                        .forEach((k) => localStorage.removeItem(k));
                      onToast("Layout preferences reset. Refresh or switch views to apply.");
                    }}
                  >
                    Reset layout
                  </button>
                </section>
              </div>
            ) : null}

            {section === "privacy" ? (
              <section className="ln-card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <h2 className="ln-card-title" style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <Shield size={15} /> Private notes (excluded from AI context)
                </h2>
                {docs.length === 0 ? (
                  <div className="ln-stat-label">No documents yet. Private notes created later will be managed here.</div>
                ) : (
                  docs.map((doc) => (
                  <div key={doc.id} className="ln-list-row">
                    <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <Lock size={13} style={{ color: doc.isPrivate ? "var(--ln-color-warning)" : "var(--ln-color-text-tertiary)" }} />
                      <span>{doc.title}</span>
                    </span>
                    <button
                      type="button"
                      className={`ln-btn ln-btn--sm ${doc.isPrivate ? "ln-btn--secondary" : "ln-btn--ghost"}`}
                      onClick={() => onTogglePrivacy(doc.id)}
                    >
                      {doc.isPrivate ? "Private" : "Shared"}
                    </button>
                  </div>
                  ))
                )}
              </section>
            ) : null}

            {section === "storage" ? (
              <section className="ln-card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <h2 className="ln-card-title">Local vault &amp; backup</h2>
                <p className="ln-card-desc">
                  Database: <code>~/Library/Application Support/app.localnote.desktop/localnote.sqlite</code>
                </p>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="ln-btn ln-btn--secondary"
                    onClick={() => {
                      if (!isDesktopRuntime()) {
                        onToast("Run inside the desktop app to create a live SQLite backup.");
                        return;
                      }
                      const ts = new Date().toISOString().replace(/[:.]/g, "-");
                      const dest = `/tmp/localnote-backup-${ts}.sqlite`;
                      backend
                        .backupDatabase(dest)
                        .then(() => onToast(`SQLite backup saved to ${dest}`))
                        .catch((err) =>
                          onToast(`Backup failed: ${err instanceof Error ? err.message : String(err)}`),
                        );
                    }}
                  >
                    Create SQLite backup
                  </button>
                  <button
                    type="button"
                    className="ln-btn ln-btn--primary"
                    onClick={() => {
                      if (!isDesktopRuntime()) {
                        onToast("Run inside the desktop app to rebuild the vault index.");
                        return;
                      }
                      backend
                        .rebuildVaultIndex(workspaceId)
                        .then((r) =>
                          onToast(
                            `Vault index rebuilt: ${r.docs_indexed} notes, ${r.folders_indexed} folders.`,
                          ),
                        )
                        .catch((err) =>
                          onToast(`Rebuild failed: ${formatError(err)}`),
                        );
                    }}
                  >
                    Rebuild vault index
                  </button>
                </div>

                <div style={{ borderTop: "1px solid var(--ln-color-border-subtle)", paddingTop: 12, marginTop: 4, display: "flex", flexDirection: "column", gap: 8 }}>
                  <h3 className="ln-card-title" style={{ fontSize: 13 }}>Open or add local Obsidian-style vault</h3>
                  <input
                    className="ln-input"
                    placeholder="Vault name (e.g. My Vault)"
                    value={vaultName}
                    onChange={(e) => setVaultName(e.target.value)}
                  />
                  <div style={{ display: "flex", gap: 8 }}>
                    <input
                      className="ln-input"
                      placeholder="Absolute folder path (e.g. /Users/you/Documents/MyVault)"
                      value={vaultPath}
                      onChange={(e) => setVaultPath(e.target.value)}
                    />
                    <button
                      type="button"
                      className="ln-btn ln-btn--secondary"
                      onClick={() => {
                        if (!isDesktopRuntime()) {
                          onToast("Run inside the desktop app to open the native folder picker.");
                          return;
                        }
                        backend
                          .pickFolder()
                          .then((selected) => {
                            if (!selected) return;
                            setVaultPath(selected);
                            if (!vaultName.trim()) {
                              const base = selected.split(/[/\\]/).filter(Boolean).pop() ?? "My Vault";
                              setVaultName(base);
                            }
                          })
                          .catch((err) =>
                            onToast(
                              `Folder picker failed: ${formatError(err)}`,
                            ),
                          );
                      }}
                    >
                      Browse…
                    </button>
                  </div>
                  <div>
                    <button
                      type="button"
                      className="ln-btn ln-btn--secondary"
                      disabled={!vaultName.trim() || !vaultPath.trim()}
                      onClick={() => {
                        if (!isDesktopRuntime()) {
                          onToast("Run inside the desktop app to open a local vault folder.");
                          return;
                        }
                        backend
                          .openVaultFolder(vaultPath.trim(), vaultName.trim())
                          .then(([ws, report]) => {
                            setVaultName("");
                            setVaultPath("");
                            onVaultOpened?.(ws.id, ws.name);
                            onToast(
                              `Opened vault “${ws.name}” (${report.docs_indexed} notes, ${report.folders_indexed} folders).`,
                            );
                          })
                          .catch((err) =>
                            onToast(
                              `Open vault failed: ${formatError(err)}`,
                            ),
                          );
                      }}
                    >
                      Open vault folder
                    </button>
                  </div>
                </div>
              </section>
            ) : null}
          </div>
          }
          second={
            <aside className="ln-card">
            <h2 className="ln-card-title">Local-first guarantee</h2>
            <p className="ln-card-desc" style={{ marginTop: 6 }}>
              Documents, tasks, projects, and calendar widget layouts are stored locally in SQLite and Markdown files on your device. Notes marked private are locked out of the AI Context Inspector.
            </p>
          </aside>
          }
        />
      </div>
    </div>
  );
}
