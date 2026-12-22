import { useCallback, useEffect, useState } from "react";
import { AlertCircle, Check, Cpu, RefreshCw, Sparkles } from "lucide-react";
import type { ModelOption } from "../../types/models";
import {
  createLMStudioProvider,
  createOllamaProvider,
  type LocalModel,
} from "../../lib/aiProvider";
import { backend, isDesktopRuntime, type HardwareInfo } from "../../lib/backend";
import { formatError } from "../../lib/format";
import { ResizableSplit } from "../ResizeHandle";

interface AILabScreenProps {
  models: ModelOption[];
  selectedModelId: string;
  onSelectModel: (id: string) => void;
  onToast: (message: string) => void;
}

interface ProbeState {
  status: "checking" | "verified" | "online-no-reply" | "offline";
  detail: string;
}

export function AILabScreen({ models, selectedModelId, onSelectModel, onToast }: AILabScreenProps) {
  const [temperature, setTemperature] = useState<number>(() => {
    const raw = window.localStorage.getItem("ln:ai-temp");
    return raw ? Number(raw) : 0.4;
  });
  const [contextWindow, setContextWindow] = useState<number>(() => {
    const raw = window.localStorage.getItem("ln:ai-context-window") ?? window.localStorage.getItem("ln:ai-ctx");
    return raw ? Number(raw) : 8192;
  });

  useEffect(() => {
    if (!isDesktopRuntime()) return;
    let cancelled = false;
    Promise.all([
      backend.getSetting("ai_temp").catch(() => null),
      backend.getSetting("ai_context_window").catch(() => null),
      backend.getHardwareInfo().catch(() => null),
    ]).then(([temp, ctx, hw]) => {
      if (cancelled) return;
      if (temp && Number.isFinite(Number(temp))) setTemperature(Number(temp));
      if (ctx && Number.isFinite(Number(ctx))) setContextWindow(Number(ctx));
      if (hw) setHardware(hw);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const [checking, setChecking] = useState(false);
  const [startingLm, setStartingLm] = useState(false);
  const [hardware, setHardware] = useState<HardwareInfo | null>(null);
  const [ollamaProbe, setOllamaProbe] = useState<ProbeState>({ status: "checking", detail: "Checking…" });
  const [lmStudioProbe, setLmStudioProbe] = useState<ProbeState>({ status: "checking", detail: "Checking…" });
  const [liveModels, setLiveModels] = useState<LocalModel[]>([]);

  const verifyProvider = useCallback(
    async (
      provider: ReturnType<typeof createOllamaProvider>,
      setProbe: (p: ProbeState) => void,
    ): Promise<LocalModel[]> => {
      const health = await provider.checkHealth(2000);
      if (!health.online) {
        setProbe({ status: "offline", detail: "Offline" });
        return [];
      }
      const discovered = await provider.listModels(3000).catch(() => []);
      const chatModels = discovered.filter((m) => !m.id.toLowerCase().includes("embedding"));
      const testModel = chatModels[0]?.id ?? discovered[0]?.id;
      if (!testModel) {
        setProbe({ status: "online-no-reply", detail: "Online (no models)" });
        return discovered;
      }
      setProbe({ status: "checking", detail: `Testing ${testModel}…` });
      const t0 = performance.now();
      try {
        const reply = await provider.chat(
          {
            model: testModel,
            messages: [{ role: "user", content: "Reply with OK only." }],
            temperature: 0,
          },
          15000,
        );
        const ms = Math.round(performance.now() - t0);
        if (reply.trim().length > 0) {
          setProbe({ status: "verified", detail: `Verified · ${ms}ms` });
        } else {
          setProbe({ status: "online-no-reply", detail: "Empty response" });
        }
      } catch (err) {
        setProbe({
          status: "online-no-reply",
          detail: err instanceof Error ? `Error: ${err.message}` : "Test prompt failed",
        });
      }
      return discovered;
    },
    [],
  );

  const probeRuntimes = useCallback(async () => {
    setChecking(true);
    setOllamaProbe({ status: "checking", detail: "Checking…" });
    setLmStudioProbe({ status: "checking", detail: "Checking…" });
    const [oModels, lModels] = await Promise.all([
      verifyProvider(createOllamaProvider(), setOllamaProbe),
      verifyProvider(createLMStudioProvider(), setLmStudioProbe),
    ]);
    setLiveModels([...lModels, ...oModels]);
    setChecking(false);
  }, [verifyProvider]);

  useEffect(() => {
    probeRuntimes();
  }, [probeRuntimes]);

  function savePreferences() {
    window.localStorage.setItem("ln:ai-temp", String(temperature));
    window.localStorage.setItem("ln:ai-ctx", String(contextWindow));
    window.localStorage.setItem("ln:ai-context-window", String(contextWindow));
    if (isDesktopRuntime()) {
      Promise.all([
        backend.setSetting("ai_temp", String(temperature)),
        backend.setSetting("ai_context_window", String(contextWindow)),
      ])
        .then(() =>
          onToast(
            `Saved AI settings to SQLite (temp ${temperature.toFixed(1)}, ctx ${contextWindow}).`,
          ),
        )
        .catch((err) =>
          onToast(`Failed to save AI settings: ${err instanceof Error ? err.message : String(err)}`),
        );
    } else {
      onToast(`Saved local AI parameters (temp ${temperature.toFixed(1)}, ctx ${contextWindow}).`);
    }
  }

  const displayedModels: ModelOption[] =
    liveModels.length > 0
      ? liveModels.map((m) => ({
          id: m.id,
          label: m.name,
          meta: `${m.provider === "ollama" ? "Ollama" : "LM Studio"} · Live local model`,
        }))
      : models;

  return (
    <div className="screen-scroll">
      <div className="screen-inner">
        <div className="screen-header">
          <div>
            <h1 className="screen-title">AI Lab &amp; Model Manager</h1>
            <p className="screen-subtitle">
              Local-only runtimes (127.0.0.1) — sends a live test prompt to verify responses.
            </p>
          </div>
          <button
            type="button"
            className="ln-btn ln-btn--secondary"
            disabled={checking}
            onClick={probeRuntimes}
          >
            {checking ? <RefreshCw size={14} className="spin" /> : <Cpu size={14} />}
            <span>{checking ? "Verifying…" : "Refresh & verify"}</span>
          </button>
        </div>

        <div className="ln-grid-2">
          <div className="ln-card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
            <div>
              <div style={{ fontWeight: 600 }}>Ollama</div>
              <div className="ln-stat-label">http://127.0.0.1:11434</div>
            </div>
            <span className={`ln-badge${ollamaProbe.status === "verified" ? " ln-badge--accent" : ollamaProbe.status === "online-no-reply" ? " ln-badge--warning" : ""}`}>
              {ollamaProbe.detail}
            </span>
          </div>
          <div className="ln-card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
            <div>
              <div style={{ fontWeight: 600 }}>LM Studio</div>
              <div className="ln-stat-label">http://127.0.0.1:1234</div>
            </div>
            <span className={`ln-badge${lmStudioProbe.status === "verified" ? " ln-badge--accent" : lmStudioProbe.status === "online-no-reply" ? " ln-badge--warning" : ""}`}>
              {lmStudioProbe.detail}
            </span>
          </div>
        </div>

        {hardware ? (
          <div className="ln-card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <strong>Your Machine: {hardware.ram_gb} GB RAM · {hardware.cpu_cores} cores ({hardware.arch})</strong>
                <span className="ln-badge ln-badge--accent">
                  {hardware.tier === "low"
                    ? "Low-end tier"
                    : hardware.tier === "mid"
                      ? "Mid-range tier"
                      : "High-end tier"}
                </span>
              </div>
              <div className="ln-stat-label">
                Recommended models: {hardware.recommended_models.join(", ")} · Recommended context: {hardware.recommended_context.toLocaleString()} tokens
              </div>
            </div>
            <button
              type="button"
              className="ln-btn ln-btn--secondary ln-btn--sm"
              onClick={() => {
                setContextWindow(hardware.recommended_context);
                onToast(`Set context window to ${hardware.recommended_context.toLocaleString()} tokens (click Save preferences).`);
              }}
            >
              Use recommended ({hardware.recommended_context.toLocaleString()})
            </button>
          </div>
        ) : null}

        {ollamaProbe.status === "offline" && lmStudioProbe.status === "offline" ? (
          <div className="ln-notice" style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
              <AlertCircle size={15} />
              <span>
                No local runtime detected. Start LM Studio or Ollama and click <strong>Refresh &amp; verify</strong>.
              </span>
            </span>
            {isDesktopRuntime() ? (
              <button
                type="button"
                className="ln-btn ln-btn--primary ln-btn--sm"
                disabled={startingLm}
                onClick={() => {
                  setStartingLm(true);
                  backend
                    .startLmStudioServer()
                    .then((msg) => {
                      onToast(msg);
                      window.setTimeout(() => void probeRuntimes(), 1500);
                    })
                    .catch((err) => onToast(`Could not start LM Studio: ${formatError(err)}`))
                    .finally(() => setStartingLm(false));
                }}
              >
                {startingLm ? "Starting…" : "Start LM Studio"}
              </button>
            ) : null}
          </div>
        ) : null}

        <ResizableSplit
          storageKey="ln:split:ai-lab"
          defaultRatio={0.64}
          minRatio={0.32}
          maxRatio={0.82}
          label="Resize models list and generation settings"
          first={
            <section className="ln-card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <h2 className="ln-card-title">
              {liveModels.length > 0 ? `Discovered models (${liveModels.length})` : "No models detected"}
            </h2>
            {displayedModels.length === 0 ? (
              <div className="ln-empty" style={{ padding: 20 }}>
                Start LM Studio or Ollama to load your local models.
              </div>
            ) : null}
            {displayedModels.map((model) => {
              const active = model.id === selectedModelId;
              const isEmbedding = model.id.toLowerCase().includes("embedding");
              return (
                <button
                  key={model.id}
                  type="button"
                  disabled={isEmbedding}
                  className={`ln-list-row${active ? " is-selected" : ""}`}
                  style={isEmbedding ? { opacity: 0.65, cursor: "not-allowed" } : undefined}
                  onClick={() => {
                    if (!isEmbedding) onSelectModel(model.id);
                  }}
                >
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                      <span style={{ fontWeight: 600 }}>{model.label}</span>
                      <span className={`ln-badge${isEmbedding ? "" : " ln-badge--accent"}`}>
                        {isEmbedding ? "Embeddings" : "Chat"}
                      </span>
                    </div>
                    <div className="ln-stat-label">{model.meta}</div>
                  </div>
                  {active ? (
                    <span className="ln-badge ln-badge--accent">
                      <Check size={12} /> Active
                    </span>
                  ) : (
                    <span className="ln-stat-label">{isEmbedding ? "Index only" : "Select"}</span>
                  )}
                </button>
              );
            })}
          </section>
          }
          second={
            <aside className="ln-card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <h2 className="ln-card-title" style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <Sparkles size={14} /> Generation settings
            </h2>
            <label className="ln-field">
              <span className="ln-label">Temperature: {temperature.toFixed(1)}</span>
              <input
                type="range"
                min={0}
                max={1.2}
                step={0.1}
                value={temperature}
                onChange={(e) => setTemperature(Number(e.target.value))}
              />
            </label>
            <label className="ln-field">
              <span className="ln-label">Context window (tokens)</span>
              <select
                className="ln-select"
                value={contextWindow}
                onChange={(e) => setContextWindow(Number(e.target.value))}
              >
                <option value={4096}>4,096 tokens</option>
                <option value={8192}>8,192 tokens</option>
                <option value={16384}>16,384 tokens</option>
              </select>
            </label>
            <button type="button" className="ln-btn ln-btn--primary" onClick={savePreferences}>
              Save preferences
            </button>
          </aside>
          }
        />
      </div>
    </div>
  );
}
