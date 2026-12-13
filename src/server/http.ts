import type { ZodType, ZodTypeDef } from "zod";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
  }
}

const baseHeaders: Record<string, string> = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
};

export function json(data: unknown, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers);
  for (const [k, v] of Object.entries(baseHeaders)) if (!headers.has(k)) headers.set(k, v);
  return new Response(JSON.stringify(data), { ...init, headers });
}

export function errorResponse(err: unknown): Response {
  if (err instanceof ApiError) {
    return json({ error: { code: err.code, message: err.message, details: err.details } }, { status: err.status });
  }
  // Never leak internals to clients.
  console.error("[unhandled]", err);
  return json({ error: { code: "internal_error", message: "Something went wrong. Please try again." } }, { status: 500 });
}

export async function parseBody<T>(req: Request, schema: ZodType<T, ZodTypeDef, unknown>): Promise<T> {
  const type = req.headers.get("content-type") ?? "";
  let raw: unknown;
  try {
    if (type.includes("application/json")) {
      const text = await req.text();
      if (text.length > 100_000) throw new ApiError(413, "payload_too_large", "Request body too large.");
      raw = text ? JSON.parse(text) : {};
    } else if (type.includes("form")) {
      raw = Object.fromEntries((await req.formData()).entries());
    } else {
      throw new ApiError(415, "unsupported_media_type", "Use application/json.");
    }
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError(400, "invalid_json", "Request body is not valid JSON.");
  }
  return validate(raw, schema);
}

export function validate<T>(raw: unknown, schema: ZodType<T, ZodTypeDef, unknown>): T {
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues) fields[issue.path.join(".") || "_"] = issue.message;
    throw new ApiError(422, "validation_failed", "Please check the highlighted fields.", { fields });
  }
  return parsed.data;
}

/** CSRF defence for cookie-authenticated mutations: require same-origin Origin/Referer. */
export function assertSameOrigin(req: Request, appUrl?: string): void {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return;
  const origin = req.headers.get("origin") ?? refererOrigin(req.headers.get("referer"));
  const self = new URL(req.url).origin;
  const allowed = new Set([self]);
  if (appUrl) {
    try {
      allowed.add(new URL(appUrl).origin);
    } catch {
      /* ignore malformed APP_URL */
    }
  }
  if (!origin || !allowed.has(origin)) {
    throw new ApiError(403, "bad_origin", "Cross-site request blocked.");
  }
}

function refererOrigin(ref: string | null): string | null {
  if (!ref) return null;
  try {
    return new URL(ref).origin;
  } catch {
    return null;
  }
}

export function clientIp(req: Request): string {
  return req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "0.0.0.0";
}
