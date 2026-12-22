// Local-only AI runtime abstraction (Phase 8).
// Restricts all network calls strictly to localhost / 127.0.0.1 endpoints.
// Inside Tauri desktop runtime, routes requests through the Rust loopback proxy
// (`local_ai_request`) so WKWebView CORS never blocks LM Studio or Ollama.
import { invoke } from "@tauri-apps/api/core";

export type ProviderKind = "ollama" | "lmstudio";

export interface LocalModel {
  id: string;
  provider: ProviderKind;
  name: string;
}

export interface ChatRequest {
  model: string;
  messages: { role: "system" | "user" | "assistant"; content: string }[];
  temperature?: number;
  signal?: AbortSignal;
}

export interface LocalAIProvider {
  kind: ProviderKind;
  baseUrl: string;
  checkHealth(timeoutMs?: number): Promise<{ online: boolean; error?: string }>;
  listModels(timeoutMs?: number): Promise<LocalModel[]>;
  chat(req: ChatRequest, timeoutMs?: number): Promise<string>;
}

const ALLOWED_HOSTS = new Set(["127.0.0.1", "localhost", "::1"]);

export function validateLocalEndpoint(rawUrl: string): string {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(`Invalid local endpoint URL: ${rawUrl}`);
  }
  if (!ALLOWED_HOSTS.has(parsed.hostname)) {
    throw new Error(
      `Security policy blocked non-local AI endpoint "${parsed.hostname}". Only localhost / 127.0.0.1 is allowed.`,
    );
  }
  return parsed.origin;
}

function isTauri(): boolean {
  return Boolean((window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__);
}

async function localJson<T>(
  method: "GET" | "POST",
  url: string,
  body?: unknown,
  timeoutMs = 30000,
): Promise<T> {
  if (isTauri()) {
    const raw = await invoke<string>("local_ai_request", {
      method,
      url,
      body: body !== undefined ? JSON.stringify(body) : null,
      timeoutSecs: Math.max(1, Math.ceil(timeoutMs / 1000)),
    });
    return JSON.parse(raw) as T;
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method,
      headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as T;
  } finally {
    window.clearTimeout(timer);
  }
}

export function createOllamaProvider(rawUrl = "http://127.0.0.1:11434"): LocalAIProvider {
  const baseUrl = validateLocalEndpoint(rawUrl);

  return {
    kind: "ollama",
    baseUrl,
    async checkHealth(timeoutMs = 2000) {
      try {
        await localJson("GET", `${baseUrl}/api/tags`, undefined, timeoutMs);
        return { online: true };
      } catch (err) {
        return { online: false, error: err instanceof Error ? err.message : "Ollama unreachable" };
      }
    },
    async listModels(timeoutMs = 3000) {
      const data = await localJson<{ models?: { name: string }[] }>(
        "GET",
        `${baseUrl}/api/tags`,
        undefined,
        timeoutMs,
      );
      return (data.models ?? []).map((m) => ({ id: m.name, provider: "ollama", name: m.name }));
    },
    async chat(req, timeoutMs = 60000) {
      const data = await localJson<{ message?: { content?: string } }>(
        "POST",
        `${baseUrl}/api/chat`,
        {
          model: req.model,
          messages: req.messages,
          stream: false,
          options: { temperature: req.temperature ?? 0.4 },
        },
        timeoutMs,
      );
      return data.message?.content ?? "";
    },
  };
}

export function createLMStudioProvider(rawUrl = "http://127.0.0.1:1234"): LocalAIProvider {
  const baseUrl = validateLocalEndpoint(rawUrl);

  return {
    kind: "lmstudio",
    baseUrl,
    async checkHealth(timeoutMs = 2000) {
      try {
        await localJson("GET", `${baseUrl}/v1/models`, undefined, timeoutMs);
        return { online: true };
      } catch (err) {
        return { online: false, error: err instanceof Error ? err.message : "LM Studio unreachable" };
      }
    },
    async listModels(timeoutMs = 3000) {
      const data = await localJson<{ data?: { id: string }[] }>(
        "GET",
        `${baseUrl}/v1/models`,
        undefined,
        timeoutMs,
      );
      return (data.data ?? []).map((m) => ({ id: m.id, provider: "lmstudio", name: m.id }));
    },
    async chat(req, timeoutMs = 60000) {
      const data = await localJson<{ choices?: { message?: { content?: string } }[] }>(
        "POST",
        `${baseUrl}/v1/chat/completions`,
        {
          model: req.model,
          messages: req.messages,
          temperature: req.temperature ?? 0.4,
          stream: false,
        },
        timeoutMs,
      );
      return data.choices?.[0]?.message?.content ?? "";
    },
  };
}

/**
 * Probes configured local runtimes (LM Studio, Ollama) and returns the first online
 * provider along with a usable chat model identifier. Never falls back to cloud endpoints.
 */
export async function detectActiveLocalProvider(preferredModel?: string): Promise<{
  provider: LocalAIProvider;
  model: string;
} | null> {
  const candidates = [createLMStudioProvider(), createOllamaProvider()];
  for (const provider of candidates) {
    const health = await provider.checkHealth(2000);
    if (!health.online) continue;
    const models = await provider.listModels(3000).catch(() => []);
    const chatModels = models.filter((m) => !m.id.toLowerCase().includes("embedding"));
    const pool = chatModels.length > 0 ? chatModels : models;
    const matched = preferredModel ? pool.find((m) => m.id === preferredModel) : undefined;
    const chosen = matched?.id ?? pool[0]?.id ?? preferredModel;
    if (chosen) {
      return { provider, model: chosen };
    }
  }
  return null;
}
