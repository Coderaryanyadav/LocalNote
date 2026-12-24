import { useState, type FormEvent } from "react";
import { FolderOpen, FolderPlus, Layers, Trash2, X } from "lucide-react";

interface VaultOption {
  id: string;
  name: string;
  detail: string;
}

interface VaultLauncherProps {
  vaults: VaultOption[];
  canClose?: boolean;
  onSelectVault: (id: string) => void;
  onOpenFolderVault: () => void;
  onCreateNewVault: (name: string) => Promise<void>;
  onRemoveVault: (id: string) => void;
  onClose?: () => void;
}

export function VaultLauncher({
  vaults,
  canClose = false,
  onSelectVault,
  onOpenFolderVault,
  onCreateNewVault,
  onRemoveVault,
  onClose,
}: VaultLauncherProps) {
  const [creating, setCreating] = useState(false);
  const [vaultName, setVaultName] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    const trimmed = vaultName.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    try {
      await onCreateNewVault(trimmed);
      setVaultName("");
      setCreating(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === "Escape" && canClose && onClose) onClose();
      }}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 300,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "var(--ln-color-bg)",
        padding: 24,
      }}
    >
      <div
        className="ln-card"
        style={{
          width: "100%",
          maxWidth: 560,
          padding: 28,
          display: "flex",
          flexDirection: "column",
          gap: 20,
          boxShadow: "var(--ln-shadow-md)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div
              style={{
                width: 34,
                height: 34,
                borderRadius: 8,
                background: "var(--ln-color-accent)",
                color: "var(--ln-color-text-on-accent)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Layers size={18} />
            </div>
            <div>
              <h1 style={{ margin: 0, fontSize: 18, fontWeight: 650 }}>LocalNote Vaults</h1>
              <p style={{ margin: 0, fontSize: 12, color: "var(--ln-color-text-secondary)" }}>
                Open any local folder of Markdown files, or create a new vault on your computer.
              </p>
            </div>
          </div>
          {canClose && onClose ? (
            <button
              type="button"
              className="ln-btn ln-btn--ghost ln-btn--icon ln-btn--sm"
              aria-label="Close vault launcher"
              onClick={onClose}
            >
              <X size={16} />
            </button>
          ) : null}
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <button
            type="button"
            className="ln-btn ln-btn--primary"
            style={{ height: 42, justifyContent: "center", gap: 8 }}
            onClick={onOpenFolderVault}
          >
            <FolderOpen size={15} />
            <span>Open folder as vault</span>
          </button>
          <button
            type="button"
            className="ln-btn ln-btn--secondary"
            style={{ height: 42, justifyContent: "center", gap: 8 }}
            onClick={() => setCreating((v) => !v)}
          >
            <FolderPlus size={15} />
            <span>Create new vault</span>
          </button>
        </div>

        {creating ? (
          <form
            onSubmit={handleCreate}
            style={{
              display: "flex",
              gap: 8,
              padding: 12,
              borderRadius: "var(--ln-radius-md)",
              background: "var(--ln-color-surface-sunken)",
              border: "1px solid var(--ln-color-border-subtle)",
            }}
          >
            <input
              className="ln-input"
              autoFocus
              placeholder="Vault name (e.g. Semester 4 Notes)"
              value={vaultName}
              onChange={(e) => setVaultName(e.target.value)}
            />
            <button
              type="submit"
              className="ln-btn ln-btn--primary ln-btn--sm"
              disabled={!vaultName.trim() || busy}
            >
              {busy ? "Creating…" : "Pick location"}
            </button>
          </form>
        ) : null}

        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <span
            className="ln-stat-label"
            style={{ textTransform: "uppercase", letterSpacing: "0.05em" }}
          >
            Recent vaults ({vaults.length})
          </span>
          {vaults.length === 0 ? (
            <div className="ln-empty" style={{ padding: 18 }}>
              No vaults yet. Click <strong>Open folder as vault</strong> or <strong>Create new vault</strong> to get started.
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 4, maxHeight: 240, overflowY: "auto" }}>
              {vaults.map((v) => (
                <div
                  key={v.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    padding: "8px 10px",
                    borderRadius: "var(--ln-radius-md)",
                    border: "1px solid var(--ln-color-border-subtle)",
                    background: "var(--ln-color-surface)",
                  }}
                >
                  <button
                    type="button"
                    style={{
                      flex: 1,
                      minWidth: 0,
                      textAlign: "left",
                      background: "transparent",
                      border: 0,
                      padding: 0,
                      cursor: "pointer",
                      color: "inherit",
                    }}
                    onClick={() => onSelectVault(v.id)}
                  >
                    <div style={{ fontSize: 13, fontWeight: 600 }}>{v.name}</div>
                    <div
                      className="ln-stat-label"
                      style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                    >
                      {v.detail}
                    </div>
                  </button>
                  <button
                    type="button"
                    className="ln-btn ln-btn--ghost ln-btn--icon ln-btn--sm"
                    title="Remove from list (does not delete files)"
                    aria-label={`Remove ${v.name} from list`}
                    onClick={() => onRemoveVault(v.id)}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
