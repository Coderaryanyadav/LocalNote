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
  streamChat(
    req: ChatRequest,
    onToken: (partial: string) => void,
    timeoutMs?: number,
  ): Promise<string>;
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
    try {
      return JSON.parse(raw) as T;
    } catch {
      throw new Error(`Invalid JSON response from local AI server: ${raw.slice(0, 200)}`);
    }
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
    async streamChat(req, onToken, timeoutMs = 60000) {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), timeoutMs);
      const onExternalAbort = () => controller.abort();
      req.signal?.addEventListener("abort", onExternalAbort);
      try {
        const res = await fetch(`${baseUrl}/api/chat`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model: req.model,
            messages: req.messages,
            stream: true,
            options: { temperature: req.temperature ?? 0.4 },
          }),
          signal: controller.signal,
        });
        if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let full = "";
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";
          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed) continue;
            try {
              const json = JSON.parse(trimmed) as { message?: { content?: string } };
              const chunk = json.message?.content ?? "";
              if (chunk) {
                full += chunk;
                onToken(full);
              }
            } catch {
              /* ignore partial line */
            }
          }
        }
        return full;
      } catch (err) {
        if (req.signal?.aborted) throw err;
        // Fallback through Rust loopback proxy when CORS blocks direct streaming fetch.
        const full = await this.chat(req, timeoutMs);
        onToken(full);
        return full;
      } finally {
        window.clearTimeout(timer);
        req.signal?.removeEventListener("abort", onExternalAbort);
      }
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
    async streamChat(req, onToken, timeoutMs = 60000) {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), timeoutMs);
      const onExternalAbort = () => controller.abort();
      req.signal?.addEventListener("abort", onExternalAbort);
      try {
        const res = await fetch(`${baseUrl}/v1/chat/completions`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model: req.model,
            messages: req.messages,
            temperature: req.temperature ?? 0.4,
            stream: true,
          }),
          signal: controller.signal,
        });
        if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let full = "";
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";
          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith("data:")) continue;
            const payload = trimmed.slice(5).trim();
            if (payload === "[DONE]") continue;
            try {
              const json = JSON.parse(payload) as {
                choices?: { delta?: { content?: string } }[];
              };
              const chunk = json.choices?.[0]?.delta?.content ?? "";
              if (chunk) {
                full += chunk;
                onToken(full);
              }
            } catch {
              /* ignore partial chunk */
            }
          }
        }
        return full;
      } catch (err) {
        if (req.signal?.aborted) throw err;
        // Fallback through Rust loopback proxy when CORS blocks direct streaming fetch.
        const full = await this.chat(req, timeoutMs);
        onToken(full);
        return full;
      } finally {
        window.clearTimeout(timer);
        req.signal?.removeEventListener("abort", onExternalAbort);
      }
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
  const probed = await Promise.all(
    candidates.map(async (provider) => {
      const health = await provider.checkHealth(2000);
      if (!health.online) return null;
      const models = await provider.listModels(3000).catch(() => []);
      const chatModels = models.filter((m) => !m.id.toLowerCase().includes("embedding"));
      const pool = chatModels.length > 0 ? chatModels : models;
      return { provider, pool };
    }),
  );
  const online = probed.filter((entry): entry is NonNullable<typeof entry> => entry !== null);
  // First pass: exact match for user's selected model across ALL online providers
  if (preferredModel) {
    for (const entry of online) {
      if (entry.pool.some((m) => m.id === preferredModel)) {
        return { provider: entry.provider, model: preferredModel };
      }
    }
  }
  // Fallback: first available chat model from the first online provider
  const first = online[0];
  if (!first) return null;
  const chosen = first.pool[0]?.id ?? preferredModel;
  return chosen ? { provider: first.provider, model: chosen } : null;
}

export async function diagnoseLocalAI(): Promise<
  | { status: "ready"; provider: ProviderKind; models: LocalModel[] }
  | { status: "no_model"; provider: ProviderKind }
  | { status: "offline" }
> {
  const candidates = [createLMStudioProvider(), createOllamaProvider()];
  for (const provider of candidates) {
    const health = await provider.checkHealth(1800);
    if (!health.online) continue;
    const models = await provider.listModels(2500).catch(() => []);
    const chatModels = models.filter((m) => !m.id.toLowerCase().includes("embedding"));
    if (chatModels.length > 0) {
      return { status: "ready", provider: provider.kind, models: chatModels };
    }
    return { status: "no_model", provider: provider.kind };
  }
  return { status: "offline" };
}
