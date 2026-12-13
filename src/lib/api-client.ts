export interface ApiResult<T> {
  ok: boolean;
  status: number;
  data?: T;
  error?: { code: string; message: string; fields?: Record<string, string> };
}

/** Browser-side fetch wrapper that always resolves (never throws) with a typed result. */
export async function api<T = unknown>(path: string, init: { method?: string; body?: unknown; form?: FormData } = {}): Promise<ApiResult<T>> {
  try {
    const res = await fetch(path, {
      method: init.method ?? (init.body || init.form ? "POST" : "GET"),
      headers: init.form ? undefined : init.body !== undefined ? { "content-type": "application/json" } : undefined,
      body: init.form ?? (init.body !== undefined ? JSON.stringify(init.body) : undefined),
      credentials: "same-origin",
    });
    const json = (await res.json().catch(() => ({}))) as { error?: { code: string; message: string; details?: { fields?: Record<string, string> } } } & T;
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        error: { code: json.error?.code ?? "error", message: json.error?.message ?? `Request failed (${res.status}).`, fields: json.error?.details?.fields },
      };
    }
    return { ok: true, status: res.status, data: json as T };
  } catch {
    return { ok: false, status: 0, error: { code: "network", message: "You appear to be offline. Check your connection and try again." } };
  }
}
