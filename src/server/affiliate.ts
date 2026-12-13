import { ApiError, clientIp } from "./http";
import { hashIp } from "./crypto";
import type { AppContext } from "./types";

/** Only redirect to hosts explicitly allowed for that retailer — prevents open redirects. */
export function isAllowedDestination(url: string, allowedDomains: string): boolean {
  let host: string;
  try {
    const u = new URL(url);
    if (u.protocol !== "https:") return false;
    host = u.hostname.toLowerCase();
  } catch {
    return false;
  }
  return allowedDomains
    .split(",")
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean)
    .some((d) => host === d || host.endsWith(`.${d}`));
}

export async function resolveAffiliateClick(req: Request, ctx: AppContext, linkId: number, userId: string | null): Promise<string> {
  const link = await ctx.env.DB.prepare(
    `SELECT l.id, l.url, l.product_id, l.retailer_id, r.allowed_domains
       FROM affiliate_links l JOIN retailers r ON r.id = l.retailer_id
       JOIN products p ON p.id = l.product_id
      WHERE l.id = ? AND l.is_active = 1 AND r.is_active = 1 AND p.is_active = 1`,
  )
    .bind(linkId)
    .first<{ id: number; url: string; product_id: number; retailer_id: number; allowed_domains: string }>();
  if (!link) throw new ApiError(404, "link_not_found", "This shopping link is unavailable.");
  if (!isAllowedDestination(link.url, link.allowed_domains)) {
    throw new ApiError(409, "link_blocked", "This shopping link failed a safety check and has been blocked.");
  }
  const ua = req.headers.get("user-agent")?.slice(0, 200) ?? null;
  const ref = req.headers.get("referer")?.slice(0, 300) ?? null;
  const ipHash = await hashIp(clientIp(req), ctx.env.IP_HASH_SALT);
  const write = ctx.env.DB.prepare(
    "INSERT INTO affiliate_clicks (affiliate_link_id, product_id, retailer_id, user_id, ip_hash, user_agent, referrer) VALUES (?, ?, ?, ?, ?, ?, ?)",
  )
    .bind(link.id, link.product_id, link.retailer_id, userId, ipHash, ua, ref)
    .run()
    .then(() => ctx.env.DB.prepare("UPDATE products SET popularity = popularity + 1 WHERE id = ?").bind(link.product_id).run());
  if (ctx.waitUntil) ctx.waitUntil(write);
  else await write;
  return link.url;
}

export async function affiliateReport(ctx: AppContext, days = 30) {
  const since = new Date(ctx.now().getTime() - days * 86_400_000).toISOString();
  const [byRetailer, byProduct, byDay] = await Promise.all([
    ctx.env.DB.prepare(
      `SELECT r.name AS retailer, COUNT(*) AS clicks FROM affiliate_clicks c JOIN retailers r ON r.id = c.retailer_id
        WHERE c.created_at >= ? GROUP BY r.id ORDER BY clicks DESC`,
    )
      .bind(since)
      .all<{ retailer: string; clicks: number }>(),
    ctx.env.DB.prepare(
      `SELECT p.name AS product, b.name AS brand, COUNT(*) AS clicks FROM affiliate_clicks c
         JOIN products p ON p.id = c.product_id JOIN brands b ON b.id = p.brand_id
        WHERE c.created_at >= ? GROUP BY p.id ORDER BY clicks DESC LIMIT 10`,
    )
      .bind(since)
      .all<{ product: string; brand: string; clicks: number }>(),
    ctx.env.DB.prepare(`SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS clicks FROM affiliate_clicks WHERE created_at >= ? GROUP BY day ORDER BY day`)
      .bind(since)
      .all<{ day: string; clicks: number }>(),
  ]);
  return { since, byRetailer: byRetailer.results, byProduct: byProduct.results, byDay: byDay.results };
}
