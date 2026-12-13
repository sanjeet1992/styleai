import type { MetadataRoute } from "next";
import { db } from "@/server/session";
import { SITE } from "@/lib/site";
import { EDITS } from "@/lib/edits";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const database = db();
  const [products, brands] = await Promise.all([
    // Demo items are noindex, so they are left out of the sitemap.
    database.prepare("SELECT slug, updated_at FROM products WHERE is_active = 1 AND is_demo = 0 LIMIT 45000").all<{ slug: string; updated_at: string }>(),
    database.prepare("SELECT slug, updated_at FROM brands").all<{ slug: string; updated_at: string }>(),
  ]);
  const base = SITE.url.replace(/\/$/, "");
  const statics = ["", "/explore", "/men", "/women", "/unisex", "/brands", "/try-on", "/try-on/live", "/stylist", "/outfit-builder", "/size-guide", "/about", "/contact", "/privacy", "/terms", "/affiliate-disclosure"];
  return [
    ...statics.map((p) => ({ url: `${base}${p}`, changeFrequency: "weekly" as const, priority: p === "" ? 1 : 0.6 })),
    ...EDITS.map((e) => ({ url: `${base}/edits/${e.slug}`, changeFrequency: "daily" as const, priority: 0.8 })),
    ...brands.results.map((b) => ({ url: `${base}/brands/${b.slug}`, lastModified: b.updated_at, priority: 0.5 })),
    ...products.results.map((p) => ({ url: `${base}/products/${p.slug}`, lastModified: p.updated_at, priority: 0.7 })),
  ];
}
