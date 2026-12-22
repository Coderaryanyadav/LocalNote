import { useState } from "react";
import {
  Check,
  ChevronDown,
  Moon,
  PanelLeft,
  Sparkles,
  Sun,
} from "lucide-react";
import { Tooltip } from "./Tooltip";
import { useDismiss } from "../lib/hooks";

export interface LayoutPreset {
  id: string;
  label: string;
  detail: string;
  explorer: boolean;
  ai: boolean;
}

export const LAYOUT_PRESETS: LayoutPreset[] = [
  { id: "full", label: "Full workspace", detail: "Explorer, editor and AI panel", explorer: true, ai: true },
  { id: "writing", label: "Writing", detail: "Explorer and editor", explorer: true, ai: false },
  { id: "review", label: "Review", detail: "Editor and AI panel", explorer: false, ai: true },
  { id: "focus", label: "Focus", detail: "Editor only", explorer: false, ai: false },
];

interface TopBarProps {
  workspaceName: string;
  activeTitle: string;
  theme: "light" | "dark";
  explorerOpen: boolean;
  aiOpen: boolean;
  currentPreset: LayoutPreset | null;
  showWorkspaceControls?: boolean;
  onToggleExplorer: () => void;
  onToggleTheme: () => void;
  onToggleAi: () => void;
  onApplyPreset: (preset: LayoutPreset) => void;
}

export function TopBar({
  workspaceName,
  activeTitle,
  theme,
  explorerOpen,
  aiOpen,
  currentPreset,
  showWorkspaceControls = true,
  onToggleExplorer,
  onToggleTheme,
  onToggleAi,
  onApplyPreset,
}: TopBarProps) {
  const [layoutOpen, setLayoutOpen] = useState(false);
  const layoutRef = useDismiss(layoutOpen, () => setLayoutOpen(false));

  const layoutLabel = currentPreset ? currentPreset.label : "Custom layout";

  return (
    <header className="topbar">
      <div className="topbar-left">
        {showWorkspaceControls ? (
          <>
            <Tooltip label={explorerOpen ? "Collapse explorer" : "Open explorer"} shortcut="⌘\">
              <button
                type="button"
                className={`ln-btn ln-btn--ghost ln-btn--icon ln-btn--sm${explorerOpen ? " is-on" : ""}`}
                aria-label="Toggle explorer"
                aria-pressed={explorerOpen}
                data-testid="explorer-toggle"
                onClick={onToggleExplorer}
              >
                <PanelLeft size={16} />
              </button>
            </Tooltip>
            <span className="topbar-divider" />
          </>
        ) : null}
        <div className="breadcrumb" title={`${workspaceName} / ${activeTitle || "Workspace"}`}>
          <span className="crumb-root">{workspaceName}</span>
          <span className="crumb-sep">/</span>
          <span className="crumb-current">{activeTitle || "Workspace"}</span>
        </div>
      </div>

      <div className="topbar-right">
        {showWorkspaceControls ? (
          <div className="popover-wrap layout-wrap" ref={layoutRef}>
            <Tooltip label="Change workspace layout">
              <button
                type="button"
                className="ln-btn ln-btn--secondary ln-btn--sm layout-btn"
                aria-haspopup="menu"
                aria-expanded={layoutOpen}
                data-testid="layout-menu-button"
                onClick={() => setLayoutOpen((v) => !v)}
              >
                <span>{layoutLabel}</span>
                <ChevronDown size={13} />
              </button>
            </Tooltip>
            {layoutOpen ? (
              <div className="ln-menu popover popover-layout" role="menu" aria-label="Workspace layout">
                <div className="ln-menu-label">Workspace layout</div>
                {LAYOUT_PRESETS.map((preset) => {
                  const active = currentPreset?.id === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      role="menuitemradio"
                      aria-checked={active}
                      className="ln-menu-item menu-item-rich"
                      data-testid={`layout-${preset.id}`}
                      onClick={() => {
                        onApplyPreset(preset);
                        setLayoutOpen(false);
                      }}
                    >
                      <span className="menu-item-text">
                        <span className="menu-item-title">{preset.label}</span>
                        <span className="menu-item-desc">{preset.detail}</span>
                      </span>
                      {active ? <Check size={15} className="menu-check" /> : null}
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>
        ) : null}

        <Tooltip label={theme === "light" ? "Switch to dark mode" : "Switch to light mode"}>
          <button
            type="button"
            className="ln-btn ln-btn--ghost ln-btn--icon ln-btn--sm"
            aria-label="Toggle color theme"
            data-testid="theme-toggle"
            onClick={onToggleTheme}
          >
            {theme === "light" ? <Moon size={16} /> : <Sun size={16} />}
          </button>
        </Tooltip>

        {showWorkspaceControls ? (
          <Tooltip label={aiOpen ? "Collapse AI panel" : "Open AI panel"} shortcut="⌘J">
            <button
              type="button"
              className={`ln-btn ln-btn--ghost ln-btn--icon ln-btn--sm${aiOpen ? " is-on" : ""}`}
              aria-label="Toggle AI panel"
              aria-pressed={aiOpen}
              data-testid="ai-toggle"
              onClick={onToggleAi}
            >
              <Sparkles size={16} />
            </button>
          </Tooltip>
        ) : null}
      </div>
    </header>
  );
}
