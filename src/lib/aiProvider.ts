// Local-only AI runtime abstraction (Phase 8).
// Restricts all network calls strictly to localhost / 127.0.0.1 endpoints.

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

function withTimeout(signal: AbortSignal | undefined, timeoutMs: number) {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  const onAbort = () => controller.abort();
  signal?.addEventListener("abort", onAbort, { once: true });
  return {
    signal: controller.signal,
    cleanup: () => {
      window.clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
    },
  };
}

export function createOllamaProvider(rawUrl = "http://127.0.0.1:11434"): LocalAIProvider {
  const baseUrl = validateLocalEndpoint(rawUrl);

  return {
    kind: "ollama",
    baseUrl,
    async checkHealth(timeoutMs = 2000) {
      const t = withTimeout(undefined, timeoutMs);
      try {
        const res = await fetch(`${baseUrl}/api/tags`, { signal: t.signal });
        return res.ok
          ? { online: true }
          : { online: false, error: `Ollama returned HTTP ${res.status}` };
      } catch (err) {
        return { online: false, error: err instanceof Error ? err.message : "Ollama unreachable" };
      } finally {
        t.cleanup();
      }
    },
    async listModels(timeoutMs = 3000) {
      const t = withTimeout(undefined, timeoutMs);
      try {
        const res = await fetch(`${baseUrl}/api/tags`, { signal: t.signal });
        if (!res.ok) throw new Error(`Ollama returned HTTP ${res.status}`);
        const data = (await res.json()) as { models?: { name: string }[] };
        return (data.models ?? []).map((m) => ({ id: m.name, provider: "ollama", name: m.name }));
      } finally {
        t.cleanup();
      }
    },
    async chat(req, timeoutMs = 60000) {
      const t = withTimeout(req.signal, timeoutMs);
      try {
        const res = await fetch(`${baseUrl}/api/chat`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: t.signal,
          body: JSON.stringify({
            model: req.model,
            messages: req.messages,
            stream: false,
            options: { temperature: req.temperature ?? 0.4 },
          }),
        });
        if (!res.ok) throw new Error(`Ollama chat failed (HTTP ${res.status})`);
        const data = (await res.json()) as { message?: { content?: string } };
        return data.message?.content ?? "";
      } finally {
        t.cleanup();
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
      const t = withTimeout(undefined, timeoutMs);
      try {
        const res = await fetch(`${baseUrl}/v1/models`, { signal: t.signal });
        return res.ok
          ? { online: true }
          : { online: false, error: `LM Studio returned HTTP ${res.status}` };
      } catch (err) {
        return { online: false, error: err instanceof Error ? err.message : "LM Studio unreachable" };
      } finally {
        t.cleanup();
      }
    },
    async listModels(timeoutMs = 3000) {
      const t = withTimeout(undefined, timeoutMs);
      try {
        const res = await fetch(`${baseUrl}/v1/models`, { signal: t.signal });
        if (!res.ok) throw new Error(`LM Studio returned HTTP ${res.status}`);
        const data = (await res.json()) as { data?: { id: string }[] };
        return (data.data ?? []).map((m) => ({ id: m.id, provider: "lmstudio", name: m.id }));
      } finally {
        t.cleanup();
      }
    },
    async chat(req, timeoutMs = 60000) {
      const t = withTimeout(req.signal, timeoutMs);
      try {
        const res = await fetch(`${baseUrl}/v1/chat/completions`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: t.signal,
          body: JSON.stringify({
            model: req.model,
            messages: req.messages,
            temperature: req.temperature ?? 0.4,
            stream: false,
          }),
        });
        if (!res.ok) throw new Error(`LM Studio chat failed (HTTP ${res.status})`);
        const data = (await res.json()) as {
          choices?: { message?: { content?: string } }[];
        };
        return data.choices?.[0]?.message?.content ?? "";
      } finally {
        t.cleanup();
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
  for (const provider of candidates) {
    const health = await provider.checkHealth(1500);
    if (!health.online) continue;
    const models = await provider.listModels(2500).catch(() => []);
    const chatModels = models.filter((m) => !m.id.toLowerCase().includes("embedding"));
    const pool = chatModels.length > 0 ? chatModels : models;
    const matched = preferredModel
      ? pool.find((m) => m.id === preferredModel)
      : undefined;
    const chosen = matched?.id ?? pool[0]?.id ?? preferredModel;
    if (chosen) {
      return { provider, model: chosen };
    }
  }
  return null;
}
