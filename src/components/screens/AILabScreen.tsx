import { useCallback, useEffect, useState } from "react";
import { AlertCircle, Check, Cpu, RefreshCw, Sparkles } from "lucide-react";
import type { ModelOption } from "../../data/sample";
import {
  createLMStudioProvider,
  createOllamaProvider,
  type LocalModel,
} from "../../lib/aiProvider";

interface AILabScreenProps {
  models: ModelOption[];
  selectedModelId: string;
  onSelectModel: (id: string) => void;
  onToast: (message: string) => void;
}

export function AILabScreen({ models, selectedModelId, onSelectModel, onToast }: AILabScreenProps) {
  const [temperature, setTemperature] = useState<number>(() => {
    const raw = window.localStorage.getItem("ln:ai-temp");
    return raw ? Number(raw) : 0.4;
  });
  const [contextWindow, setContextWindow] = useState<number>(() => {
    const raw = window.localStorage.getItem("ln:ai-ctx");
    return raw ? Number(raw) : 8192;
  });

  const [checking, setChecking] = useState(false);
  const [ollamaOnline, setOllamaOnline] = useState<boolean | null>(null);
  const [lmStudioOnline, setLmStudioOnline] = useState<boolean | null>(null);
  const [liveModels, setLiveModels] = useState<LocalModel[]>([]);

  const probeRuntimes = useCallback(async () => {
    setChecking(true);
    const ollama = createOllamaProvider();
    const lmstudio = createLMStudioProvider();
    const [oHealth, lHealth] = await Promise.all([
      ollama.checkHealth(2000),
      lmstudio.checkHealth(2000),
    ]);
    setOllamaOnline(oHealth.online);
    setLmStudioOnline(lHealth.online);

    const discovered: LocalModel[] = [];
    if (oHealth.online) {
      discovered.push(...(await ollama.listModels(3000).catch(() => [])));
    }
    if (lHealth.online) {
      discovered.push(...(await lmstudio.listModels(3000).catch(() => [])));
    }
    setLiveModels(discovered);
    setChecking(false);
  }, []);

  useEffect(() => {
    probeRuntimes();
  }, [probeRuntimes]);

  function savePreferences() {
    window.localStorage.setItem("ln:ai-temp", String(temperature));
    window.localStorage.setItem("ln:ai-ctx", String(contextWindow));
    onToast(`Saved local AI parameters (temp ${temperature.toFixed(1)}, ctx ${contextWindow}).`);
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
              Local-only runtimes (127.0.0.1) — Ollama &amp; LM Studio discovery.
            </p>
          </div>
          <button
            type="button"
            className="ln-btn ln-btn--secondary"
            disabled={checking}
            onClick={probeRuntimes}
          >
            {checking ? <RefreshCw size={14} className="spin" /> : <Cpu size={14} />}
            <span>{checking ? "Checking…" : "Refresh runtimes"}</span>
          </button>
        </div>

        <div className="ln-grid-2">
          <div className="ln-card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div>
              <div style={{ fontWeight: 600 }}>Ollama</div>
              <div className="ln-stat-label">http://127.0.0.1:11434</div>
            </div>
            <span className={`ln-badge${ollamaOnline ? " ln-badge--accent" : ""}`}>
              {ollamaOnline === null ? "Checking…" : ollamaOnline ? "Online" : "Offline"}
            </span>
          </div>
          <div className="ln-card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div>
              <div style={{ fontWeight: 600 }}>LM Studio</div>
              <div className="ln-stat-label">http://127.0.0.1:1234</div>
            </div>
            <span className={`ln-badge${lmStudioOnline ? " ln-badge--accent" : ""}`}>
              {lmStudioOnline === null ? "Checking…" : lmStudioOnline ? "Online" : "Offline"}
            </span>
          </div>
        </div>

        {ollamaOnline === false && lmStudioOnline === false ? (
          <div className="ln-notice">
            <AlertCircle size={15} />
            <span>
              No local runtime detected right now. Start Ollama or LM Studio on localhost and click{" "}
              <strong>Refresh runtimes</strong> to load real installed models.
            </span>
          </div>
        ) : null}

        <div className="ln-grid-main">
          <section className="ln-card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <h2 className="ln-card-title">
              {liveModels.length > 0 ? `Discovered models (${liveModels.length})` : "Configured model list"}
            </h2>
            {displayedModels.map((model) => {
              const active = model.id === selectedModelId;
              return (
                <button
                  key={model.id}
                  type="button"
                  className={`ln-list-row${active ? " is-selected" : ""}`}
                  onClick={() => onSelectModel(model.id)}
                >
                  <div>
                    <div style={{ fontWeight: 600 }}>{model.label}</div>
                    <div className="ln-stat-label">{model.meta}</div>
                  </div>
                  {active ? (
                    <span className="ln-badge ln-badge--accent">
                      <Check size={12} /> Active
                    </span>
                  ) : (
                    <span className="ln-stat-label">Select</span>
                  )}
                </button>
              );
            })}
          </section>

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
        </div>
      </div>
    </div>
  );
}
