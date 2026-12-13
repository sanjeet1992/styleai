import { ApiError, json, validate } from "../http";
import { getBrand, getProductBySlug, listBrands, listCategories, listProducts } from "../catalog";
import { productQuerySchema } from "../validation";
import type { Handler } from "../route";

const cacheable = { "cache-control": "public, max-age=60, s-maxage=300" };

export const products: Handler = async (req, ctx) => {
  const q = validate(Object.fromEntries(new URL(req.url).searchParams), productQuerySchema);
  return json(await listProducts(ctx.env.DB, q), { headers: cacheable });
};

export const product: Handler = async (_req, ctx, params) => {
  const p = await getProductBySlug(ctx.env.DB, params.slug ?? "");
  if (!p) throw new ApiError(404, "not_found", "Product not found.");
  return json({ product: p }, { headers: cacheable });
};

export const brands: Handler = async (_req, ctx) => json({ brands: await listBrands(ctx.env.DB) }, { headers: cacheable });

export const brand: Handler = async (_req, ctx, params) => {
  const b = await getBrand(ctx.env.DB, params.slug ?? "");
  if (!b) throw new ApiError(404, "not_found", "Brand not found.");
  return json({ brand: b }, { headers: cacheable });
};

export const categories: Handler = async (_req, ctx) => json({ categories: await listCategories(ctx.env.DB) }, { headers: cacheable });
