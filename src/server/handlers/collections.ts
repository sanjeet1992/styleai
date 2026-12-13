import { ApiError, assertSameOrigin, json, parseBody } from "../http";
import { requireUser } from "../auth";
import { wishlistSchema, outfitSchema } from "../validation";
import type { AppContext } from "../types";
import type { ProductCard } from "../catalog";
import type { Handler } from "../route";

async function wishlistId(ctx: AppContext, userId: string): Promise<number> {
  const row = await ctx.env.DB.prepare("SELECT id FROM wishlists WHERE user_id = ? ORDER BY id LIMIT 1").bind(userId).first<{ id: number }>();
  if (row) return row.id;
  const res = await ctx.env.DB.prepare("INSERT INTO wishlists (user_id) VALUES (?)").bind(userId).run();
  return Number(res.meta.last_row_id);
}

export async function wishlistProducts(ctx: AppContext, userId: string): Promise<ProductCard[]> {
  const rows = await ctx.env.DB.prepare(
    `SELECT p.id, p.slug, p.name, p.gender, p.price_paise, p.original_price_paise, p.availability, p.is_demo, p.style_tags, p.occasion_tags, p.updated_at,
            b.name AS brand_name, b.slug AS brand_slug, c.name AS category_name, c.slug AS category_slug, c.slot,
            (SELECT src FROM product_images i WHERE i.product_id = p.id ORDER BY sort_order LIMIT 1) AS image_src,
            (SELECT alt FROM product_images i WHERE i.product_id = p.id ORDER BY sort_order LIMIT 1) AS image_alt,
            NULL AS colors
       FROM wishlist_items wi JOIN wishlists w ON w.id = wi.wishlist_id
       JOIN products p ON p.id = wi.product_id JOIN brands b ON b.id = p.brand_id JOIN categories c ON c.id = p.category_id
      WHERE w.user_id = ? ORDER BY wi.created_at DESC`,
  )
    .bind(userId)
    .all<ProductCard>();
  return rows.results;
}

export const getWishlist: Handler = async (req, ctx) => {
  const user = await requireUser(req, ctx);
  return json({ items: await wishlistProducts(ctx, user.id) });
};

export const addWishlist: Handler = async (req, ctx) => {
  assertSameOrigin(req, ctx.env.APP_URL);
  const user = await requireUser(req, ctx);
  const { productId } = await parseBody(req, wishlistSchema);
  const exists = await ctx.env.DB.prepare("SELECT 1 FROM products WHERE id = ? AND is_active = 1").bind(productId).first();
  if (!exists) throw new ApiError(404, "product_not_found", "Product not found.");
  await ctx.env.DB.prepare("INSERT OR IGNORE INTO wishlist_items (wishlist_id, product_id) VALUES (?, ?)").bind(await wishlistId(ctx, user.id), productId).run();
  return json({ ok: true, saved: true }, { status: 201 });
};

export const removeWishlist: Handler = async (req, ctx, params) => {
  assertSameOrigin(req, ctx.env.APP_URL);
  const user = await requireUser(req, ctx);
  await ctx.env.DB.prepare(
    "DELETE FROM wishlist_items WHERE product_id = ? AND wishlist_id IN (SELECT id FROM wishlists WHERE user_id = ?)",
  )
    .bind(Number(params.productId), user.id)
    .run();
  return json({ ok: true, saved: false });
};

export async function userOutfits(ctx: AppContext, userId: string) {
  const rows = await ctx.env.DB.prepare(
    `SELECT o.id, o.name, o.occasion, o.source, o.created_at, oi.slot, p.id AS product_id, p.name AS product_name, p.slug AS product_slug, p.price_paise,
            (SELECT src FROM product_images i WHERE i.product_id = p.id ORDER BY sort_order LIMIT 1) AS image_src
       FROM outfits o JOIN outfit_items oi ON oi.outfit_id = o.id JOIN products p ON p.id = oi.product_id
      WHERE o.user_id = ? ORDER BY o.created_at DESC, oi.id`,
  )
    .bind(userId)
    .all<{ id: number; name: string; occasion: string | null; source: string; created_at: string; slot: string; product_id: number; product_name: string; product_slug: string; price_paise: number | null; image_src: string | null }>();
  const map = new Map<number, { id: number; name: string; occasion: string | null; source: string; created_at: string; items: { slot: string; productId: number; name: string; slug: string; price_paise: number | null; image_src: string | null }[] }>();
  for (const r of rows.results) {
    const o = map.get(r.id) ?? { id: r.id, name: r.name, occasion: r.occasion, source: r.source, created_at: r.created_at, items: [] };
    o.items.push({ slot: r.slot, productId: r.product_id, name: r.product_name, slug: r.product_slug, price_paise: r.price_paise, image_src: r.image_src });
    map.set(r.id, o);
  }
  return [...map.values()];
}

export const listOutfits: Handler = async (req, ctx) => {
  const user = await requireUser(req, ctx);
  return json({ outfits: await userOutfits(ctx, user.id) });
};

export const createOutfit: Handler = async (req, ctx) => {
  assertSameOrigin(req, ctx.env.APP_URL);
  const user = await requireUser(req, ctx);
  const body = await parseBody(req, outfitSchema);
  const ids = body.items.map((i) => i.productId);
  const found = await ctx.env.DB.prepare(`SELECT COUNT(*) AS n FROM products WHERE is_active = 1 AND id IN (${ids.map(() => "?").join(",")})`)
    .bind(...ids)
    .first<{ n: number }>();
  if ((found?.n ?? 0) !== new Set(ids).size) throw new ApiError(422, "invalid_items", "One or more products are unavailable.");
  const count = await ctx.env.DB.prepare("SELECT COUNT(*) AS n FROM outfits WHERE user_id = ?").bind(user.id).first<{ n: number }>();
  if ((count?.n ?? 0) >= 100) throw new ApiError(422, "limit_reached", "You can save up to 100 outfits.");

  const res = await ctx.env.DB.prepare("INSERT INTO outfits (user_id, name, occasion, source) VALUES (?, ?, ?, ?)")
    .bind(user.id, body.name, body.occasion ?? null, body.source)
    .run();
  const outfitId = Number(res.meta.last_row_id);
  await ctx.env.DB.batch(body.items.map((i) => ctx.env.DB.prepare("INSERT INTO outfit_items (outfit_id, product_id, slot) VALUES (?, ?, ?)").bind(outfitId, i.productId, i.slot)));
  return json({ ok: true, id: outfitId }, { status: 201 });
};

export const deleteOutfit: Handler = async (req, ctx, params) => {
  assertSameOrigin(req, ctx.env.APP_URL);
  const user = await requireUser(req, ctx);
  const res = await ctx.env.DB.prepare("DELETE FROM outfits WHERE id = ? AND user_id = ?").bind(Number(params.id), user.id).run();
  if (!res.meta.changes) throw new ApiError(404, "not_found", "Outfit not found.");
  return json({ ok: true });
};
