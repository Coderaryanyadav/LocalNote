import { Check, Database, Loader2, WifiOff } from "lucide-react";
import { Tooltip } from "./Tooltip";
import { isDesktopRuntime } from "../lib/backend";

interface StatusBarProps {
  modelId: string;
  saveState: "saved" | "saving";
  schemaVersion?: number;
  aiOnline?: boolean;
}

export function StatusBar({
  modelId,
  saveState,
  schemaVersion,
  aiOnline = false,
}: StatusBarProps) {
  const desktop = isDesktopRuntime();
  const dbLabel = desktop
    ? schemaVersion
      ? `Local SQLite · schema v${schemaVersion}`
      : "Local SQLite"
    : "Browser preview";

  return (
    <footer className="statusbar" aria-label="Workspace status">
      <div className="statusbar-group">
        <Tooltip
          label={
            aiOnline
              ? `Connected to local AI (${modelId})`
              : `No local AI runtime detected. Open Settings → AI Lab to verify.`
          }
          side="top"
        >
          <span className="status-item" data-testid="status-model">
            <span
              className="status-dot"
              style={!aiOnline ? { background: "var(--ln-color-text-tertiary)" } : undefined}
            />
            <span>{aiOnline ? `Local AI: ${modelId}` : "Local AI: offline"}</span>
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
          <span>{dbLabel}</span>
        </span>
      </div>
    </footer>
  );
}
