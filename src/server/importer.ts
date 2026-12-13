import { z } from "zod";
import { csvToObjects } from "@/lib/csv";
import { slugify } from "@/lib/format";
import { isAllowedDestination } from "./affiliate";
import type { Db, DbStatement } from "./types";

/**
 * Product import from authorised sources (affiliate-network feeds, brand CSV exports, manual sheets).
 * Batched: every ~40 rows become ONE D1 batch call, so a 500-row feed stays inside the Workers Free
 * plan's 50-subrequests-per-invocation budget.
 */
export const IMPORT_COLUMNS = [
  "slug", "name", "brand", "brand_slug", "category", "category_slug", "gender", "price_inr", "original_price_inr", "availability",
  "description", "material", "fit_type", "style_tags", "occasion_tags", "colors", "sizes",
  "image_src", "image_license", "retailer_slug", "affiliate_url", "data_source",
] as const;

const num = (v: unknown) => {
  if (v === "" || v === undefined || v === null) return null;
  const n = Number(String(v).replace(/[₹,\s]|INR|Rs\.?/gi, ""));
  return Number.isFinite(n) ? n : NaN;
};

const rowSchema = z.object({
  slug: z.string().optional().default(""),
  name: z.string().trim().min(2).max(160),
  brand: z.string().trim().max(80).optional().default(""),
  brand_slug: z.string().trim().max(80).optional().default(""),
  category: z.string().trim().max(160).optional().default(""),
  category_slug: z.string().trim().max(40).optional().default(""),
  gender: z.string().trim().max(40).optional().default(""),
  price_inr: z.preprocess(num, z.number().positive().nullable()),
  original_price_inr: z.preprocess(num, z.number().positive().nullable()),
  availability: z.string().optional().default(""),
  description: z.string().max(4000).optional().default(""),
  material: z.string().max(200).optional().default(""),
  fit_type: z.preprocess((v) => (typeof v === "string" && ["slim", "regular", "relaxed", "oversized"].includes(v.toLowerCase()) ? v.toLowerCase() : "regular"), z.enum(["slim", "regular", "relaxed", "oversized"])),
  style_tags: z.string().max(200).optional().default(""),
  occasion_tags: z.string().max(200).optional().default(""),
  colors: z.string().max(300).optional().default(""),
  sizes: z.string().max(300).optional().default(""),
  image_src: z.string().max(1000).optional().default(""),
  image_license: z.preprocess((v) => v || "own", z.enum(["own", "licensed", "feed-authorized", "generated-placeholder"])),
  retailer_slug: z.string().optional().default(""),
  affiliate_url: z.string().max(2000).optional().default(""),
  data_source: z.preprocess((v) => v || "manual", z.enum(["manual", "feed", "api"])),
});

const CATEGORY_RULES: [RegExp, string][] = [
  [/\b(t-?shirt|tee|polo)s?\b/i, "t-shirts"],
  [/\b(kurta|kurti|saree|sari|lehenga|sherwani|anarkali|salwar|dupatta|ethnic|bandhgala|nehru)/i, "ethnic-wear"],
  [/\bshirts?\b/i, "shirts"],
  [/\b(hoodie|sweatshirt|pullover)s?\b/i, "hoodies"],
  [/\b(jean|denim)s?\b/i, "jeans"],
  [/\b(trouser|pant|chino|jogger|palazzo|legging)s?\b/i, "trousers"],
  [/\bskirts?\b/i, "skirts"],
  [/\b(dress|gown|jumpsuit)(es)?\b/i, "dresses"],
  [/\b(blazer|suit|waistcoat)s?\b/i, "formal-wear"],
  [/\b(jacket|coat|shrug|cardigan)s?\b/i, "jackets"],
  [/\b(shoe|sneaker|sandal|heel|boot|loafer|slipper|jutti|mojari|flip.?flop)s?\b/i, "shoes"],
  [/\b(bag|watch|belt|wallet|cap|scarf|stole|sunglass|jewel)/i, "accessories"],
  [/\b(track|sports?|gym|running|yoga|active)/i, "sportswear"],
  [/\b(top|tunic|blouse|camisole|crop)s?\b/i, "tops"],
];

export function inferCategory(...texts: string[]): string | null {
  const t = texts.join(" ");
  for (const [re, slug] of CATEGORY_RULES) if (re.test(t)) return slug;
  return null;
}

export function inferGender(...texts: string[]): "men" | "women" | "unisex" | null {
  const t = texts.join(" ").toLowerCase();
  if (/\bunisex\b/.test(t)) return "unisex";
  if (/\b(women|woman|ladies|girls?|female|her)\b/.test(t)) return "women";
  if (/\b(men|man|gents|boys?|male|his)\b/.test(t)) return "men";
  return null;
}

function inferAvailability(v: string): "in_stock" | "out_of_stock" | "unknown" {
  const t = v.toLowerCase();
  if (/out|sold|unavailable|^0$|false/.test(t)) return "out_of_stock";
  if (/in.?stock|available|^1$|true|yes/.test(t)) return "in_stock";
  return "unknown";
}

export interface ImportResult {
  total: number;
  ok: number;
  failed: number;
  errors: { row: number; message: string }[];
}

export interface ImportOptions {
  /** Default retailer for feed rows (feed_sources.retailer_id). */
  retailerId?: number;
  /** Feed column → our column mapping, e.g. {"name":"product_name","price_inr":"sale_price"}. */
  mapping?: Record<string, string>;
  /** Values used when a row has none, e.g. {"gender":"women","data_source":"feed"}. */
  defaults?: Record<string, string>;
  maxRows?: number;
}

export async function importProductsCsv(db: Db, csv: string, nowIso: string, opts: ImportOptions = {}): Promise<ImportResult> {
  const raw = csvToObjects(csv);
  const maxRows = Math.min(opts.maxRows ?? 2000, 2000);
  const rows = raw.slice(0, maxRows);
  const result: ImportResult = { total: rows.length, ok: 0, failed: 0, errors: [] };
  if (raw.length > maxRows) result.errors.push({ row: 0, message: `Only the first ${maxRows} of ${raw.length} rows were processed.` });

  const brands = new Map((await db.prepare("SELECT id, slug, lower(name) AS lname FROM brands").all<{ id: number; slug: string; lname: string }>()).results.flatMap((b) => [[b.slug, b.slug], [b.lname, b.slug]] as [string, string][]));
  const cats = new Set((await db.prepare("SELECT slug FROM categories").all<{ slug: string }>()).results.map((c) => c.slug));
  const retailerRows = (await db.prepare("SELECT id, slug, allowed_domains, image_domains FROM retailers").all<{ id: number; slug: string; allowed_domains: string; image_domains: string }>()).results;
  const retailersBySlug = new Map(retailerRows.map((r) => [r.slug, r]));
  const retailersById = new Map(retailerRows.map((r) => [r.id, r]));

  const newBrands = new Map<string, string>(); // slug → name
  const prepared: { rowNo: number; stmts: (brandSql: string) => DbStatement[] }[] = [];

  for (const [i, source] of rows.entries()) {
    const rowNo = i + 2;
    const mapped: Record<string, string> = { ...(opts.defaults ?? {}) };
    for (const col of IMPORT_COLUMNS) {
      const from = opts.mapping?.[col] ?? col;
      const v = source[from.toLowerCase()];
      if (v !== undefined && v !== "") mapped[col] = v;
    }
    const parsed = rowSchema.safeParse(mapped);
    if (!parsed.success) {
      result.failed++;
      result.errors.push({ row: rowNo, message: parsed.error.issues.map((x) => `${x.path.join(".")}: ${x.message}`).join("; ") });
      continue;
    }
    const r = parsed.data;
    const problems: string[] = [];

    // Brand: by slug, then by name; unknown brand names from an authorised feed are added to the directory.
    let brandSlug = r.brand_slug ? brands.get(r.brand_slug) : r.brand ? brands.get(r.brand.toLowerCase()) : undefined;
    if (!brandSlug && r.brand) {
      brandSlug = slugify(r.brand.replace(/&/g, " and ").replace(/'/g, ""));
      if (brandSlug.length >= 2) {
        newBrands.set(brandSlug, r.brand);
        brands.set(r.brand.toLowerCase(), brandSlug);
        brands.set(brandSlug, brandSlug);
      } else brandSlug = undefined;
    }
    if (!brandSlug) problems.push("brand is missing or unknown");

    const category = r.category_slug && cats.has(r.category_slug) ? r.category_slug : inferCategory(r.category, r.name);
    if (!category) problems.push(`can't map category "${r.category || r.category_slug}"`);
    const gender = (["men", "women", "unisex"].includes(r.gender.toLowerCase()) ? r.gender.toLowerCase() : inferGender(r.gender, r.category, r.name)) as "men" | "women" | "unisex" | null;
    if (!gender) problems.push("can't tell gender (add a gender column or default)");
    if (Number.isNaN(r.price_inr as number)) problems.push("price_inr is not a number");

    const retailer = r.retailer_slug ? retailersBySlug.get(r.retailer_slug) : opts.retailerId ? retailersById.get(opts.retailerId) : undefined;
    if (r.retailer_slug && !retailer) problems.push(`unknown retailer_slug "${r.retailer_slug}"`);
    if (r.affiliate_url && (!retailer || !isAllowedDestination(r.affiliate_url, retailer.allowed_domains))) problems.push("affiliate_url must be https and match the retailer's allowed domains");

    let image = r.image_src;
    if (image.startsWith("https://")) {
      // Remote images only when the feed licenses them AND the host is on the retailer's image allow-list.
      const hosts = `${retailer?.image_domains ?? ""},${retailer?.allowed_domains ?? ""}`;
      if (r.image_license !== "feed-authorized" && opts.retailerId) r.image_license = "feed-authorized";
      if (r.image_license !== "feed-authorized" || !isAllowedDestination(image, hosts)) problems.push("remote image needs image_license=feed-authorized and a host in the retailer's image domains");
    } else if (image && !(image.startsWith("/") || image.startsWith("media/"))) {
      problems.push("image_src must be our own path or a feed-authorised https URL");
    }
    if (problems.length) {
      result.failed++;
      result.errors.push({ row: rowNo, message: problems.join("; ") });
      continue;
    }

    const slug = r.slug && /^[a-z0-9-]{2,80}$/.test(r.slug) ? r.slug : slugify(`${r.name}-${brandSlug}`).slice(0, 80);
    const pricePaise = r.price_inr ? Math.round(r.price_inr * 100) : null;
    const origPaise = r.original_price_inr && r.price_inr && r.original_price_inr > r.price_inr ? Math.round(r.original_price_inr * 100) : null;
    const availability = r.availability ? inferAvailability(r.availability) : "unknown";
    const colors = r.colors.split(/[|;]/).map((s) => s.trim()).filter(Boolean);
    const sizes = r.sizes.split(/[|;]/).map((s) => s.trim()).filter(Boolean);
    const dataSource = opts.retailerId ? "feed" : r.data_source;

    prepared.push({
      rowNo,
      stmts: () => {
        const pid = "(SELECT id FROM products WHERE slug = ?)";
        const out = [
          db
            .prepare(
              `INSERT INTO products (slug, brand_id, category_id, retailer_id, gender, name, description, material, fit_type, style_tags, occasion_tags,
                                     price_paise, original_price_paise, availability, data_source, is_demo, last_synced_at, updated_at)
               VALUES (?, (SELECT id FROM brands WHERE slug = ?), (SELECT id FROM categories WHERE slug = ?), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
               ON CONFLICT(slug) DO UPDATE SET brand_id=excluded.brand_id, category_id=excluded.category_id, retailer_id=excluded.retailer_id,
                 gender=excluded.gender, name=excluded.name, description=excluded.description, material=excluded.material, fit_type=excluded.fit_type,
                 style_tags=excluded.style_tags, occasion_tags=excluded.occasion_tags, price_paise=excluded.price_paise,
                 original_price_paise=excluded.original_price_paise, availability=excluded.availability, data_source=excluded.data_source,
                 is_demo=0, is_active=1, last_synced_at=excluded.last_synced_at, updated_at=excluded.updated_at`,
            )
            .bind(slug, brandSlug, category, retailer?.id ?? null, gender, r.name, r.description || null, r.material || null, r.fit_type, r.style_tags, r.occasion_tags, pricePaise, origPaise, availability, dataSource, nowIso, nowIso),
          db.prepare(`DELETE FROM product_variants WHERE product_id = ${pid}`).bind(slug),
        ];
        for (const c of colors.length ? colors : ["Default"])
          for (const s of sizes.length ? sizes : ["Free"])
            out.push(db.prepare(`INSERT OR IGNORE INTO product_variants (product_id, color, size, availability) SELECT id, ?, ?, ? FROM products WHERE slug = ?`).bind(c, s, availability, slug));
        if (image) {
          out.push(db.prepare(`DELETE FROM product_images WHERE product_id = ${pid}`).bind(slug));
          out.push(db.prepare(`INSERT INTO product_images (product_id, src, alt, license) SELECT id, ?, ?, ? FROM products WHERE slug = ?`).bind(image, r.name, r.image_license, slug));
        }
        if (retailer && r.affiliate_url) {
          out.push(
            db
              .prepare(
                `INSERT INTO affiliate_links (product_id, retailer_id, url, is_active, updated_at) SELECT id, ?, ?, 1, ? FROM products WHERE slug = ?
                 ON CONFLICT(product_id, retailer_id) DO UPDATE SET url=excluded.url, is_active=1, updated_at=excluded.updated_at`,
              )
              .bind(retailer.id, r.affiliate_url, nowIso, slug),
          );
        }
        return out;
      },
    });
  }

  // 1 call: create brands that came from the feed.
  if (newBrands.size) {
    await db.batch(
      [...newBrands].map(([slug, name]) =>
        db.prepare("INSERT OR IGNORE INTO brands (slug, name, description, is_demo) VALUES (?, ?, ?, 0)").bind(slug, name, "Added from an authorised retailer feed."),
      ),
    );
  }
  // ~40 rows per batch call.
  for (let i = 0; i < prepared.length; i += 40) {
    const chunk = prepared.slice(i, i + 40);
    try {
      await db.batch(chunk.flatMap((p) => p.stmts("")));
      result.ok += chunk.length;
    } catch (e) {
      // Retry row-by-row so one bad row doesn't sink the chunk.
      for (const p of chunk) {
        try {
          await db.batch(p.stmts(""));
          result.ok++;
        } catch (err) {
          result.failed++;
          result.errors.push({ row: p.rowNo, message: err instanceof Error ? err.message.slice(0, 200) : "database error" });
        }
      }
      void e;
    }
  }
  return result;
}
