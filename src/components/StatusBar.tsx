import { Check, Database, Loader2, WifiOff } from "lucide-react";
import { Tooltip } from "./Tooltip";
import { isDesktopRuntime } from "../lib/backend";

interface StatusBarProps {
  modelId: string;
  saveState: "saved" | "saving";
}

export function StatusBar({ modelId, saveState }: StatusBarProps) {
  const desktop = isDesktopRuntime();

  return (
    <footer className="statusbar" aria-label="Workspace status">
      <div className="statusbar-group">
        <Tooltip label="Configured local model (check AI Lab for live runtime status)" side="top">
          <span className="status-item" data-testid="status-model">
            <span className="status-dot" />
            <span>Model: {modelId}</span>
          </span>
        </Tooltip>
        <Tooltip label="All notes stay on your device" side="top">
          <span className="status-item status-hide-sm" data-testid="status-offline">
            <WifiOff size={12} />
            <span>Local-first</span>
          </span>
        </Tooltip>
        <Tooltip label="Current document save status" side="top">
          <span className="status-item" data-testid="status-save">
            {saveState === "saving" ? (
              <Loader2 size={12} className="spin" />
            ) : (
              <Check size={12} />
            )}
            <span>{saveState === "saving" ? "Saving…" : "Saved"}</span>
          </span>
        </Tooltip>
      </div>
      <div className="statusbar-group statusbar-right">
        <span className="status-item status-hide-sm">
          <Database size={12} />
          <span>{desktop ? "Local SQLite · schema v3" : "Browser preview"}</span>
        </span>
      </div>
    </footer>
  );
}
