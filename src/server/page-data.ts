import { appContext } from "./runtime";
import { getTryOnProvider } from "./ai/tryon-provider";
import type { Db } from "./types";

/** Lightweight product list for pickers (try-on, outfit builder, stylist image lookups). */
export async function pickerProducts(database: Db, opts: { limit?: number; tryOnOnly?: boolean; arOnly?: boolean } = {}) {
  const rows = await database
    .prepare(
      `SELECT p.id, p.slug, p.name, p.gender, p.price_paise, b.name AS brand_name, c.slot, c.slug AS category_slug, p.ar_overlay_src,
              (SELECT src FROM product_images i WHERE i.product_id = p.id ORDER BY sort_order LIMIT 1) AS image_src
         FROM products p JOIN brands b ON b.id = p.brand_id JOIN categories c ON c.id = p.category_id
        WHERE p.is_active = 1 ${opts.tryOnOnly ? "AND c.slot IN ('top','bottom','onepiece','outerwear')" : ""} ${opts.arOnly ? "AND p.ar_overlay_src IS NOT NULL" : ""}
        ORDER BY p.popularity DESC LIMIT ?`,
    )
    .bind(opts.limit ?? 200)
    .all<{ id: number; slug: string; name: string; gender: string; price_paise: number | null; brand_name: string; slot: string; category_slug: string; ar_overlay_src: string | null; image_src: string | null }>();
  return rows.results;
}

export function providerStatus() {
  const env = appContext().env;
  let isDemo = true;
  try {
    isDemo = getTryOnProvider(env).isDemo;
  } catch {
    isDemo = true;
  }
  return { isDemo, retentionHours: Number(env.PHOTO_RETENTION_HOURS ?? 24), turnstileSiteKey: env.TURNSTILE_SITE_KEY || undefined };
}
