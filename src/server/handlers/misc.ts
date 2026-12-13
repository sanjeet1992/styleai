import { ApiError, assertSameOrigin, json, parseBody } from "../http";
import { getUser } from "../auth";
import { rateLimit, verifyTurnstile } from "../guards";
import { isAllowedDestination, resolveAffiliateClick } from "../affiliate";
import { contactSchema, newsletterSchema } from "../validation";
import type { Handler } from "../route";

export const contact: Handler = async (req, ctx) => {
  assertSameOrigin(req, ctx.env.APP_URL);
  await rateLimit(req, ctx, "contact");
  const b = await parseBody(req, contactSchema);
  await verifyTurnstile(req, ctx, b.turnstileToken);
  await ctx.env.DB.prepare("INSERT INTO contact_messages (name, email, topic, message) VALUES (?, ?, ?, ?)").bind(b.name, b.email, b.topic, b.message).run();
  return json({ ok: true }, { status: 201 });
};

export const newsletter: Handler = async (req, ctx) => {
  assertSameOrigin(req, ctx.env.APP_URL);
  await rateLimit(req, ctx, "newsletter");
  const { email } = await parseBody(req, newsletterSchema);
  await ctx.env.DB.prepare(
    "INSERT INTO newsletter_subscribers (email) VALUES (?) ON CONFLICT(email) DO UPDATE SET status = 'subscribed'",
  )
    .bind(email)
    .run();
  return json({ ok: true }, { status: 201 });
};

/** GET /go/:linkId — logs the click then 302s to the retailer (allow-listed hosts only). */
export const go: Handler = async (req, ctx, params) => {
  const id = Number(params.linkId);
  if (!Number.isInteger(id) || id <= 0) throw new ApiError(404, "link_not_found", "This shopping link is unavailable.");
  const user = await getUser(req, ctx);
  const url = await resolveAffiliateClick(req, ctx, id, user?.id ?? null);
  return new Response(null, {
    status: 302,
    headers: { location: url, "cache-control": "no-store", "referrer-policy": "no-referrer-when-downgrade", "x-robots-tag": "noindex" },
  });
};

/** GET /media/:key* — catalogue images uploaded to the MEDIA bucket by admins. */
export const mediaRoute: Handler = async (_req, ctx, params) => {
  const raw = params.key as unknown as string | string[] | undefined; // catch-all → string[]
  const key = (Array.isArray(raw) ? raw.join("/") : (raw ?? "")).replace(/^\/+/, "");
  if (!key.startsWith("catalog/") || key.includes("..")) throw new ApiError(404, "not_found", "Not found.");
  const obj = await ctx.env.MEDIA?.get(key);
  if (!obj) throw new ApiError(404, "not_found", "Not found.");
  return new Response((obj.body ?? (await obj.arrayBuffer())) as BodyInit, {
    headers: { "content-type": obj.httpMetadata?.contentType ?? "application/octet-stream", "cache-control": "public, max-age=86400, immutable", "x-content-type-options": "nosniff" },
  });
};

let hostCache: { at: number; hosts: string } | null = null;
/**
 * GET /img?u=<https url> — shows feed-authorised product photos from allow-listed retailer image hosts.
 * Same-origin (CSP stays 'self'), cached at Cloudflare's edge for a day, never an open proxy.
 */
export const imageProxy: Handler = async (req, ctx) => {
  const raw = req.url.split("?u=")[1];
  const target = raw ? decodeURIComponent(raw) : "";
  if (!hostCache || Date.now() - hostCache.at > 300_000) {
    const rows = await ctx.env.DB.prepare("SELECT image_domains, allowed_domains FROM retailers WHERE is_active = 1").all<{ image_domains: string; allowed_domains: string }>();
    hostCache = { at: Date.now(), hosts: rows.results.map((r) => `${r.image_domains},${r.allowed_domains}`).join(",") };
  }
  if (!isAllowedDestination(target, hostCache.hosts)) throw new ApiError(404, "not_found", "Image not available.");
  const upstream = await fetch(target, { headers: { accept: "image/avif,image/webp,image/*" }, cf: { cacheTtl: 86_400, cacheEverything: true } } as RequestInit);
  const type = upstream.headers.get("content-type") ?? "";
  if (!upstream.ok || !type.startsWith("image/") || type.includes("svg") || Number(upstream.headers.get("content-length") ?? 0) > 8 * 1024 * 1024) {
    throw new ApiError(404, "not_found", "Image not available.");
  }
  return new Response(upstream.body, {
    headers: { "content-type": type, "cache-control": "public, max-age=86400, stale-while-revalidate=604800", "x-content-type-options": "nosniff" },
  });
};
