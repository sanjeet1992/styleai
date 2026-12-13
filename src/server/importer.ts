import { z } from "zod";
import { csvToObjects } from "@/lib/csv";
import { isAllowedDestination } from "./affiliate";
import type { Db } from "./types";

/**
 * Manual / authorised-feed product import. Each CSV row must come from a source you are
 * licensed to use (affiliate network feed export, brand-provided sheet, or your own data).
 */
export const IMPORT_COLUMNS = [
  "slug", "name", "brand_slug", "category_slug", "gender", "price_inr", "original_price_inr", "availability",
  "description", "material", "fit_type", "style_tags", "occasion_tags", "colors", "sizes",
  "image_src", "image_license", "retailer_slug", "affiliate_url", "data_source",
] as const;

const rowSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]{2,80}$/, "slug must be lowercase letters, digits, dashes"),
  name: z.string().min(2).max(160),
  brand_slug: z.string().min(1),
  category_slug: z.string().min(1),
  gender: z.enum(["men", "women", "unisex"]),
  price_inr: z.preprocess((v) => (v === "" ? null : Number(v)), z.number().positive().nullable()),
  original_price_inr: z.preprocess((v) => (v === "" || v === undefined ? null : Number(v)), z.number().positive().nullable()),
  availability: z.preprocess((v) => v || "unknown", z.enum(["in_stock", "out_of_stock", "unknown"])),
  description: z.string().max(4000).optional().default(""),
  material: z.string().max(200).optional().default(""),
  fit_type: z.preprocess((v) => v || "regular", z.enum(["slim", "regular", "relaxed", "oversized"])),
  style_tags: z.string().max(200).optional().default(""),
  occasion_tags: z.string().max(200).optional().default(""),
  colors: z.string().max(300).optional().default(""),
  sizes: z.string().max(300).optional().default(""),
  image_src: z
    .string()
    .max(500)
    .optional()
    .default("")
    .refine((v) => v === "" || v.startsWith("/") || v.startsWith("media/"), "image_src must be our own path (/… or media/…) — no hotlinking"),
  image_license: z.preprocess((v) => v || "own", z.enum(["own", "licensed", "feed-authorized", "generated-placeholder"])),
  retailer_slug: z.string().optional().default(""),
  affiliate_url: z.string().optional().default(""),
  data_source: z.preprocess((v) => v || "manual", z.enum(["manual", "feed", "api"])),
});

export interface ImportResult {
  total: number;
  ok: number;
  failed: number;
  errors: { row: number; message: string }[];
}

export async function importProductsCsv(db: Db, csv: string, nowIso: string): Promise<ImportResult> {
  const rows = csvToObjects(csv);
  const result: ImportResult = { total: rows.length, ok: 0, failed: 0, errors: [] };
  if (rows.length > 2000) {
    return { ...result, failed: rows.length, errors: [{ row: 0, message: "Max 2,000 rows per import. Split the file." }] };
  }
  const idMap = async (table: string) => {
    const r = await db.prepare(`SELECT id, slug FROM ${table}`).all<{ id: number; slug: string }>();
    return new Map(r.results.map((x) => [x.slug, x.id]));
  };
  const brands = await idMap("brands");
  const cats = await idMap("categories");
  const retailers = new Map(
    (await db.prepare("SELECT id, slug, allowed_domains FROM retailers").all<{ id: number; slug: string; allowed_domains: string }>()).results.map((r) => [r.slug, r]),
  );

  for (const [i, raw] of rows.entries()) {
    const rowNo = i + 2; // header is row 1
    const parsed = rowSchema.safeParse(raw);
    if (!parsed.success) {
      result.failed++;
      result.errors.push({ row: rowNo, message: parsed.error.issues.map((x) => `${x.path.join(".")}: ${x.message}`).join("; ") });
      continue;
    }
    const r = parsed.data;
    const brandId = brands.get(r.brand_slug);
    const catId = cats.get(r.category_slug);
    const retailer = r.retailer_slug ? retailers.get(r.retailer_slug) : undefined;
    const problems: string[] = [];
    if (!brandId) problems.push(`unknown brand_slug "${r.brand_slug}"`);
    if (!catId) problems.push(`unknown category_slug "${r.category_slug}"`);
    if (r.retailer_slug && !retailer) problems.push(`unknown retailer_slug "${r.retailer_slug}"`);
    if (r.affiliate_url && (!retailer || !isAllowedDestination(r.affiliate_url, retailer.allowed_domains))) {
      problems.push("affiliate_url must be https and match the retailer's allowed domains");
    }
    if (problems.length) {
      result.failed++;
      result.errors.push({ row: rowNo, message: problems.join("; ") });
      continue;
    }
    const pricePaise = r.price_inr ? Math.round(r.price_inr * 100) : null;
    const origPaise = r.original_price_inr ? Math.round(r.original_price_inr * 100) : null;
    await db
      .prepare(
        `INSERT INTO products (slug, brand_id, category_id, retailer_id, gender, name, description, material, fit_type, style_tags, occasion_tags,
                               price_paise, original_price_paise, availability, data_source, is_demo, last_synced_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
         ON CONFLICT(slug) DO UPDATE SET brand_id=excluded.brand_id, category_id=excluded.category_id, retailer_id=excluded.retailer_id,
           gender=excluded.gender, name=excluded.name, description=excluded.description, material=excluded.material, fit_type=excluded.fit_type,
           style_tags=excluded.style_tags, occasion_tags=excluded.occasion_tags, price_paise=excluded.price_paise,
           original_price_paise=excluded.original_price_paise, availability=excluded.availability, data_source=excluded.data_source,
           is_demo=0, last_synced_at=excluded.last_synced_at, updated_at=excluded.updated_at`,
      )
      .bind(r.slug, brandId, catId, retailer?.id ?? null, r.gender, r.name, r.description || null, r.material || null, r.fit_type, r.style_tags, r.occasion_tags, pricePaise, origPaise, r.availability, r.data_source, nowIso, nowIso)
      .run();
    const pid = (await db.prepare("SELECT id FROM products WHERE slug = ?").bind(r.slug).first<{ id: number }>())!.id;
    const colors = r.colors.split("|").map((s) => s.trim()).filter(Boolean);
    const sizes = r.sizes.split("|").map((s) => s.trim()).filter(Boolean);
    const stmts = [db.prepare("DELETE FROM product_variants WHERE product_id = ?").bind(pid)];
    for (const c of colors.length ? colors : ["Default"]) for (const s of sizes.length ? sizes : ["Free"]) stmts.push(db.prepare("INSERT INTO product_variants (product_id, color, size, availability) VALUES (?, ?, ?, ?)").bind(pid, c, s, r.availability));
    if (r.image_src) {
      stmts.push(db.prepare("DELETE FROM product_images WHERE product_id = ?").bind(pid));
      stmts.push(db.prepare("INSERT INTO product_images (product_id, src, alt, license) VALUES (?, ?, ?, ?)").bind(pid, r.image_src, r.name, r.image_license));
    }
    if (retailer && r.affiliate_url) {
      stmts.push(
        db
          .prepare(
            `INSERT INTO affiliate_links (product_id, retailer_id, url, is_active, updated_at) VALUES (?, ?, ?, 1, ?)
             ON CONFLICT(product_id, retailer_id) DO UPDATE SET url=excluded.url, is_active=1, updated_at=excluded.updated_at`,
          )
          .bind(pid, retailer.id, r.affiliate_url, nowIso),
      );
    }
    await db.batch(stmts);
    result.ok++;
  }
  return result;
}
