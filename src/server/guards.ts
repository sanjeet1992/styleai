import { ApiError, clientIp } from "./http";
import { hashIp } from "./crypto";
import type { AppContext } from "./types";

/** Uses the Workers Rate Limiting binding when configured; no-op otherwise (logged once). */
let warned = false;
export async function rateLimit(req: Request, ctx: AppContext, bucket: string): Promise<void> {
  const limiter = ctx.env.RATE_LIMITER;
  if (!limiter) {
    if (!warned && ctx.env.APP_ENV === "production") console.warn("[ratelimit] RATE_LIMITER binding missing");
    warned = true;
    return;
  }
  const key = `${bucket}:${await hashIp(clientIp(req), ctx.env.IP_HASH_SALT)}`;
  const { success } = await limiter.limit({ key });
  if (!success) throw new ApiError(429, "rate_limited", "Too many requests. Please wait a minute and try again.");
}

/**
 * Cloudflare Turnstile verification. Enforced only when TURNSTILE_SECRET_KEY is set,
 * so local development works without it. Production config check flags a missing key.
 */
export async function verifyTurnstile(
  req: Request,
  ctx: AppContext,
  token: string | undefined,
  fetcher: typeof fetch = fetch,
): Promise<void> {
  const secret = ctx.env.TURNSTILE_SECRET_KEY;
  if (!secret) return;
  if (!token) throw new ApiError(400, "turnstile_required", "Please complete the human verification.");
  const body = new FormData();
  body.set("secret", secret);
  body.set("response", token);
  body.set("remoteip", clientIp(req));
  const res = await fetcher("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body });
  const data = (await res.json()) as { success?: boolean };
  if (!data.success) throw new ApiError(400, "turnstile_failed", "Human verification failed. Please retry.");
}
