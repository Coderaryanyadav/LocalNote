import { useState } from "react";
import { Lock, Moon, Shield, Sun } from "lucide-react";
import type { Doc } from "../../data/sample";

interface SettingsScreenProps {
  theme: "light" | "dark";
  docs: Doc[];
  onToggleTheme: () => void;
  onTogglePrivacy: (docId: string) => void;
  onToast: (message: string) => void;
}

export function SettingsScreen({
  theme,
  docs,
  onToggleTheme,
  onTogglePrivacy,
  onToast,
}: SettingsScreenProps) {
  const [section, setSection] = useState<"appearance" | "privacy" | "storage">("appearance");

  return (
    <div className="screen-scroll">
      <div className="screen-inner">
        <div className="screen-header">
          <div>
            <h1 className="screen-title">Settings &amp; Privacy</h1>
            <p className="screen-subtitle">Appearance, local vault boundaries, and AI context exclusions.</p>
          </div>
        </div>

        <div className="ln-grid-main">
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div className="ln-tabs" role="tablist">
              {(["appearance", "privacy", "storage"] as const).map((key) => (
                <button
                  key={key}
                  type="button"
                  className={`ln-tab${section === key ? " is-active" : ""}`}
                  onClick={() => setSection(key)}
                >
                  {key[0].toUpperCase() + key.slice(1)}
                </button>
              ))}
            </div>

            {section === "appearance" ? (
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
            ) : null}

            {section === "privacy" ? (
              <section className="ln-card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <h2 className="ln-card-title" style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <Shield size={15} /> Private notes (excluded from AI context)
                </h2>
                {docs.map((doc) => (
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
                ))}
              </section>
            ) : null}

            {section === "storage" ? (
              <section className="ln-card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <h2 className="ln-card-title">Local vault &amp; backup</h2>
                <p className="ln-card-desc">Default path (planned): <code>~/Documents/LocalNote</code></p>
                <div>
                  <button
                    type="button"
                    className="ln-btn ln-btn--secondary"
                    onClick={() => onToast("Vault backup export will be wired in the backend phase.")}
                  >
                    Export snapshot (preview)
                  </button>
                </div>
              </section>
            ) : null}
          </div>

          <aside className="ln-card">
            <h2 className="ln-card-title">Local-first guarantee</h2>
            <p className="ln-card-desc" style={{ marginTop: 6 }}>
              Theme and layout preferences persist in browser storage only. Notes marked private are excluded from the Context Inspector.
            </p>
          </aside>
        </div>
      </div>
    </div>
  );
}
