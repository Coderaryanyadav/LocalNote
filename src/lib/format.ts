/**
 * Formats document titles for display so auto-generated IDs like
 * "doc-1797934387326" appear as a clean human-friendly label.
 */
export function formatDocTitle(title: string): string {
  const trimmed = title.trim();
  if (!trimmed) return "Untitled note";
  if (/^doc-\d{8,}$/.test(trimmed)) return "Untitled note";
  return trimmed;
}

/**
 * Extracts a readable message from JS Errors, Tauri ErrorPayload objects
 * ({ code, message }), or plain strings so UI toasts never show "[object Object]".
 */
export function formatError(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === "string") return err;
  if (err && typeof err === "object") {
    const obj = err as { code?: unknown; message?: unknown };
    if (typeof obj.message === "string" && obj.message.trim()) {
      return typeof obj.code === "string" && obj.code.trim()
        ? `${obj.message} (${obj.code})`
        : obj.message;
    }
    try {
      return JSON.stringify(err);
    } catch {
      /* ignore */
    }
  }
  return String(err);
}
