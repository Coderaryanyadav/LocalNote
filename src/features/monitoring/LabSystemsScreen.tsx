import { useEffect, useState, type FormEvent } from "react";
import { Check, Copy, Plus, Trash2 } from "lucide-react";
import { backend, isDesktopRuntime } from "../../lib/backend";

interface LabMachine {
  id: string;
  name: string;
  os: string;
  role: "attacker" | "target" | "vps" | "other";
  hostname: string;
  ipAddress: string;
  subnet: string;
}

interface ErrorLog {
  id: string;
  context: string;
  errorSummary: string;
  solution: string;
}

const LOCATIONS = ["NAS", "External HDD", "External SSD", "Google Drive", "iCloud"];
const CATEGORIES = ["Documents", "Notes/Tutorial", "Photos/Video", "VMware", "Software"];

interface LabSystemsScreenProps {
  workspaceId: string;
  onToast?: (msg: string) => void;
}

export function LabSystemsScreen({ workspaceId, onToast }: LabSystemsScreenProps) {
  const [tab, setTab] = useState<"vms" | "errors" | "backups">("vms");
  const [machines, setMachines] = useState<LabMachine[]>([]);
  const [errors, setErrors] = useState<ErrorLog[]>([]);
  const [backups, setBackups] = useState<Record<string, boolean>>({});
  const [search, setSearch] = useState("");

  const [mName, setMName] = useState("");
  const [mIp, setMIp] = useState("");
  const [mSubnet, setMSubnet] = useState("172.16.216.0/24");

  const [errCtx, setErrCtx] = useState("Kali");
  const [errSummary, setErrSummary] = useState("");
  const [errSol, setErrSol] = useState("");

  useEffect(() => {
    if (!isDesktopRuntime()) return;
    let cancelled = false;
    Promise.all([
      backend.getSetting(`lab_vms:${workspaceId}`).catch(() => null),
      backend.getSetting(`lab_errors:${workspaceId}`).catch(() => null),
      backend.getSetting(`lab_backups:${workspaceId}`).catch(() => null),
    ]).then(([rawVms, rawErrs, rawBkp]) => {
      if (cancelled) return;
      setMachines(rawVms ? (JSON.parse(rawVms) as LabMachine[]) : []);
      setErrors(rawErrs ? (JSON.parse(rawErrs) as ErrorLog[]) : []);
      setBackups(rawBkp ? (JSON.parse(rawBkp) as Record<string, boolean>) : {});
    });
    return () => {
      cancelled = true;
    };
  }, [workspaceId]);

  function saveVms(next: LabMachine[]) {
    setMachines(next);
    if (isDesktopRuntime()) {
      backend.setSetting(`lab_vms:${workspaceId}`, JSON.stringify(next)).catch(() => {});
    }
  }

  function saveErrors(next: ErrorLog[]) {
    setErrors(next);
    if (isDesktopRuntime()) {
      backend.setSetting(`lab_errors:${workspaceId}`, JSON.stringify(next)).catch(() => {});
    }
  }

  function toggleBackup(loc: string, cat: string) {
    const key = `${loc}::${cat}`;
    const next = { ...backups, [key]: !backups[key] };
    setBackups(next);
    if (isDesktopRuntime()) {
      backend.setSetting(`lab_backups:${workspaceId}`, JSON.stringify(next)).catch(() => {});
    }
  }

  function addMachine(e: FormEvent) {
    e.preventDefault();
    if (!mName.trim()) return;
    saveVms([
      ...machines,
      {
        id: `vm-${Date.now()}`,
        name: mName.trim(),
        os: "Linux",
        role: "target",
        hostname: mName.trim().toLowerCase().replace(/\s+/g, "-"),
        ipAddress: mIp.trim(),
        subnet: mSubnet.trim() || "LAN",
      },
    ]);
    setMName("");
    setMIp("");
  }

  function addError(e: FormEvent) {
    e.preventDefault();
    if (!errSummary.trim() || !errSol.trim()) return;
    saveErrors([
      { id: `err-${Date.now()}`, context: errCtx.trim() || "General", errorSummary: errSummary.trim(), solution: errSol.trim() },
      ...errors,
    ]);
    setErrSummary("");
    setErrSol("");
  }

  const filteredErrors = errors.filter((e) => {
    const q = search.trim().toLowerCase();
    return !q || e.context.toLowerCase().includes(q) || e.errorSummary.toLowerCase().includes(q) || e.solution.toLowerCase().includes(q);
  });

  return (
    <div className="screen-scroll">
      <div className="screen-inner" style={{ maxWidth: 1180, margin: "0 auto", gap: 18 }}>
        <div className="screen-header">
          <div>
            <h1 className="screen-title">Lab &amp; Systems</h1>
            <p className="screen-subtitle">
              VM inventory (passwords excluded), troubleshooting log, and 3-2-1 backup matrix.
            </p>
          </div>
          <div className="ln-tabs">
            <button type="button" className={`ln-tab${tab === "vms" ? " is-active" : ""}`} onClick={() => setTab("vms")}>
              VMs
            </button>
            <button type="button" className={`ln-tab${tab === "errors" ? " is-active" : ""}`} onClick={() => setTab("errors")}>
              Error Log
            </button>
            <button type="button" className={`ln-tab${tab === "backups" ? " is-active" : ""}`} onClick={() => setTab("backups")}>
              Backup Matrix
            </button>
          </div>
        </div>

        {tab === "vms" ? (
          <>
            <form onSubmit={addMachine} style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <input className="ln-input" placeholder="Machine name (e.g. Kali-Box)" value={mName} onChange={(e) => setMName(e.target.value)} style={{ maxWidth: 220 }} />
              <input className="ln-input" placeholder="IP address" value={mIp} onChange={(e) => setMIp(e.target.value)} style={{ maxWidth: 160 }} />
              <input className="ln-input" placeholder="Subnet" value={mSubnet} onChange={(e) => setMSubnet(e.target.value)} style={{ maxWidth: 160 }} />
              <button type="submit" className="ln-btn ln-btn--primary ln-btn--sm">
                <Plus size={14} /> Add VM
              </button>
            </form>
            {machines.length === 0 ? (
              <div className="ln-empty" style={{ padding: 28 }}>No lab machines added yet.</div>
            ) : (
              <div className="ln-card" style={{ padding: 0, overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                  <thead>
                    <tr style={{ background: "var(--ln-color-surface-sunken)", textAlign: "left" }}>
                      <th style={{ padding: "12px 16px" }}>Name</th>
                      <th style={{ padding: "12px 16px" }}>IP Address</th>
                      <th style={{ padding: "12px 16px" }}>Subnet</th>
                      <th style={{ padding: "12px 16px", textAlign: "right" }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {machines.map((m) => (
                      <tr key={m.id} style={{ borderTop: "1px solid var(--ln-color-border-subtle)" }}>
                        <td style={{ padding: "12px 16px", fontWeight: 600 }}>{m.name}</td>
                        <td style={{ padding: "12px 16px", fontFamily: "var(--ln-font-mono)" }}>
                          {m.ipAddress || "—"}{" "}
                          {m.ipAddress ? (
                            <button
                              type="button"
                              className="ln-btn ln-btn--ghost ln-btn--icon ln-btn--sm"
                              style={{ width: 20, height: 20 }}
                              onClick={() => {
                                void navigator.clipboard?.writeText(m.ipAddress);
                                onToast?.(`Copied ${m.ipAddress}`);
                              }}
                            >
                              <Copy size={11} />
                            </button>
                          ) : null}
                        </td>
                        <td style={{ padding: "8px 12px" }}>{m.subnet}</td>
                        <td style={{ padding: "8px 12px", textAlign: "right" }}>
                          <button type="button" className="ln-btn ln-btn--ghost ln-btn--icon ln-btn--sm" onClick={() => saveVms(machines.filter((x) => x.id !== m.id))}>
                            <Trash2 size={12} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        ) : null}

        {tab === "errors" ? (
          <>
            <form onSubmit={addError} style={{ display: "grid", gridTemplateColumns: "120px 1fr 1fr auto", gap: 8 }}>
              <input className="ln-input" placeholder="Context" value={errCtx} onChange={(e) => setErrCtx(e.target.value)} />
              <input className="ln-input" placeholder="Error summary" value={errSummary} onChange={(e) => setErrSummary(e.target.value)} />
              <input className="ln-input" placeholder="Solution" value={errSol} onChange={(e) => setErrSol(e.target.value)} />
              <button type="submit" className="ln-btn ln-btn--primary ln-btn--sm">
                <Plus size={14} /> Log
              </button>
            </form>
            <input className="ln-input" placeholder="Search troubleshooting logs…" value={search} onChange={(e) => setSearch(e.target.value)} />
            {filteredErrors.length === 0 ? (
              <div className="ln-empty" style={{ padding: 28 }}>No error logs yet.</div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {filteredErrors.map((e) => (
                  <div key={e.id} className="ln-card" style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span className="ln-badge">{e.context}</span>
                      <button type="button" className="ln-btn ln-btn--ghost ln-btn--icon ln-btn--sm" onClick={() => saveErrors(errors.filter((x) => x.id !== e.id))}>
                        <Trash2 size={12} />
                      </button>
                    </div>
                    <strong style={{ fontSize: 13 }}>{e.errorSummary}</strong>
                    <span style={{ fontSize: 12.5, color: "var(--ln-color-text-secondary)" }}>{e.solution}</span>
                  </div>
                ))}
              </div>
            )}
          </>
        ) : null}

        {tab === "backups" ? (
          <div className="ln-card" style={{ padding: 0, overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
              <thead>
                <tr style={{ background: "var(--ln-color-surface-sunken)" }}>
                  <th style={{ padding: "8px 12px", textAlign: "left" }}>Category</th>
                  {LOCATIONS.map((loc) => (
                    <th key={loc} style={{ padding: "8px 10px", textAlign: "center" }}>{loc}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {CATEGORIES.map((cat) => (
                  <tr key={cat} style={{ borderTop: "1px solid var(--ln-color-border-subtle)" }}>
                    <td style={{ padding: "8px 12px", fontWeight: 600 }}>{cat}</td>
                    {LOCATIONS.map((loc) => {
                      const on = Boolean(backups[`${loc}::${cat}`]);
                      return (
                        <td key={loc} style={{ padding: "6px 10px", textAlign: "center" }}>
                          <button
                            type="button"
                            className={`ln-btn ln-btn--sm ${on ? "ln-btn--primary" : "ln-btn--ghost"}`}
                            style={{ width: 28, height: 24, padding: 0 }}
                            onClick={() => toggleBackup(loc, cat)}
                            aria-label={`${cat} on ${loc}: ${on ? "Backed up" : "Not backed up"}`}
                          >
                            {on ? <Check size={12} /> : "—"}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </div>
    </div>
  );
}
