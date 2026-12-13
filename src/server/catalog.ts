import type { ProductQuery } from "./validation";
import type { Db, Gender, Slot } from "./types";

export interface ProductCard {
  id: number;
  slug: string;
  name: string;
  gender: Gender;
  brand_name: string;
  brand_slug: string;
  category_name: string;
  category_slug: string;
  slot: Slot;
  price_paise: number | null;
  original_price_paise: number | null;
  availability: "in_stock" | "out_of_stock" | "unknown";
  is_demo: number;
  image_src: string | null;
  image_alt: string | null;
  colors: string | null;
  style_tags: string;
  occasion_tags: string;
  updated_at: string;
}

export interface ProductDetail extends ProductCard {
  description: string | null;
  material: string | null;
  fit_type: string;
  data_source: string;
  last_synced_at: string | null;
  size_chart_id: number | null;
  retailer_name: string | null;
  retailer_is_demo: number | null;
  images: { src: string; alt: string; license: string }[];
  variants: { color: string; size: string; availability: string }[];
  links: { id: number; retailer_name: string }[];
}

const CARD_SELECT = `
  SELECT p.id, p.slug, p.name, p.gender, p.price_paise, p.original_price_paise, p.availability, p.is_demo,
         p.style_tags, p.occasion_tags, p.updated_at,
         b.name AS brand_name, b.slug AS brand_slug,
         c.name AS category_name, c.slug AS category_slug, c.slot AS slot,
         (SELECT src FROM product_images i WHERE i.product_id = p.id ORDER BY sort_order LIMIT 1) AS image_src,
         (SELECT alt FROM product_images i WHERE i.product_id = p.id ORDER BY sort_order LIMIT 1) AS image_alt,
         (SELECT group_concat(DISTINCT color) FROM product_variants v WHERE v.product_id = p.id) AS colors
    FROM products p
    JOIN brands b ON b.id = p.brand_id
    JOIN categories c ON c.id = p.category_id`;

const SORTS: Record<ProductQuery["sort"], string> = {
  popular: "p.popularity DESC, p.id DESC",
  newest: "p.created_at DESC, p.id DESC",
  price_asc: "p.price_paise IS NULL, p.price_paise ASC, p.id",
  price_desc: "p.price_paise IS NULL, p.price_paise DESC, p.id",
};

/** Builds a parameterised WHERE clause. All user input is bound, never interpolated. */
export function buildProductFilter(q: Partial<ProductQuery>): { where: string; params: unknown[] } {
  const clauses = ["p.is_active = 1"];
  const params: unknown[] = [];
  if (q.q) {
    const like = `%${q.q.replace(/[%_\\]/g, (m) => "\\" + m)}%`;
    clauses.push("(p.name LIKE ? ESCAPE '\\' OR b.name LIKE ? ESCAPE '\\' OR c.name LIKE ? ESCAPE '\\' OR p.style_tags LIKE ? ESCAPE '\\')");
    params.push(like, like, like, like);
  }
  if (q.gender) {
    // Unisex pieces appear in Men and Women listings too.
    if (q.gender === "unisex") clauses.push("p.gender = 'unisex'");
    else {
      clauses.push("p.gender IN (?, 'unisex')");
      params.push(q.gender);
    }
  }
  if (q.category) {
    clauses.push("c.slug = ?");
    params.push(q.category);
  }
  if (q.brand) {
    clauses.push("b.slug = ?");
    params.push(q.brand);
  }
  if (q.size) {
    clauses.push("EXISTS (SELECT 1 FROM product_variants v WHERE v.product_id = p.id AND v.size = ?)");
    params.push(q.size);
  }
  if (q.color) {
    clauses.push("EXISTS (SELECT 1 FROM product_variants v WHERE v.product_id = p.id AND lower(v.color) = lower(?))");
    params.push(q.color);
  }
  if (q.style) {
    clauses.push("(',' || p.style_tags || ',') LIKE ?");
    params.push(`%,${q.style},%`);
  }
  if (q.occasion) {
    clauses.push("(',' || p.occasion_tags || ',') LIKE ?");
    params.push(`%,${q.occasion},%`);
  }
  if (q.minPrice != null) {
    clauses.push("p.price_paise >= ?");
    params.push(q.minPrice * 100);
  }
  if (q.maxPrice != null) {
    clauses.push("p.price_paise <= ?");
    params.push(q.maxPrice * 100);
  }
  return { where: clauses.join(" AND "), params };
}

export async function listProducts(db: Db, q: ProductQuery): Promise<{ items: ProductCard[]; total: number; page: number; pageSize: number }> {
  const { where, params } = buildProductFilter(q);
  const offset = (q.page - 1) * q.pageSize;
  const [rows, count] = await Promise.all([
    db.prepare(`${CARD_SELECT} WHERE ${where} ORDER BY ${SORTS[q.sort]} LIMIT ? OFFSET ?`).bind(...params, q.pageSize, offset).all<ProductCard>(),
    db
      .prepare(`SELECT COUNT(*) AS n FROM products p JOIN brands b ON b.id = p.brand_id JOIN categories c ON c.id = p.category_id WHERE ${where}`)
      .bind(...params)
      .first<{ n: number }>(),
  ]);
  return { items: rows.results, total: count?.n ?? 0, page: q.page, pageSize: q.pageSize };
}

export async function getProductBySlug(db: Db, slug: string): Promise<ProductDetail | null> {
  const base = await db
    .prepare(
      `${CARD_SELECT.replace("SELECT p.id,", "SELECT p.description, p.material, p.fit_type, p.data_source, p.last_synced_at, p.size_chart_id, r.name AS retailer_name, r.is_demo AS retailer_is_demo, p.id,")}
       LEFT JOIN retailers r ON r.id = p.retailer_id
       WHERE p.slug = ? AND p.is_active = 1`,
    )
    .bind(slug)
    .first<Omit<ProductDetail, "images" | "variants" | "links">>();
  if (!base) return null;
  const [images, variants, links] = await Promise.all([
    db.prepare("SELECT src, alt, license FROM product_images WHERE product_id = ? ORDER BY sort_order").bind(base.id).all<ProductDetail["images"][number]>(),
    db.prepare("SELECT color, size, availability FROM product_variants WHERE product_id = ? ORDER BY id").bind(base.id).all<ProductDetail["variants"][number]>(),
    db
      .prepare(
        `SELECT l.id, r.name AS retailer_name FROM affiliate_links l JOIN retailers r ON r.id = l.retailer_id
          WHERE l.product_id = ? AND l.is_active = 1 AND r.is_active = 1 ORDER BY l.id`,
      )
      .bind(base.id)
      .all<ProductDetail["links"][number]>(),
  ]);
  return { ...base, images: images.results, variants: variants.results, links: links.results };
}

export async function getProductCardsByIds(db: Db, ids: number[]): Promise<ProductCard[]> {
  if (ids.length === 0) return [];
  const qs = ids.map(() => "?").join(",");
  const rows = await db.prepare(`${CARD_SELECT} WHERE p.is_active = 1 AND p.id IN (${qs})`).bind(...ids).all<ProductCard>();
  return rows.results;
}

export interface BrandRow {
  id: number;
  slug: string;
  name: string;
  description: string | null;
  country: string | null;
  is_featured: number;
  is_demo: number;
  segment: string | null;
  origin: string | null;
  product_count: number;
}

export async function listBrands(db: Db, opts: { featuredOnly?: boolean } = {}): Promise<BrandRow[]> {
  const rows = await db
    .prepare(
      `SELECT b.id, b.slug, b.name, b.description, b.country, b.is_featured, b.is_demo, b.segment, b.origin,
              (SELECT COUNT(*) FROM products p WHERE p.brand_id = b.id AND p.is_active = 1) AS product_count
         FROM brands b ${opts.featuredOnly ? "WHERE b.is_featured = 1" : ""} ORDER BY b.name COLLATE NOCASE`,
    )
    .all<BrandRow>();
  return rows.results;
}

export async function getBrand(db: Db, slug: string): Promise<BrandRow | null> {
  return db
    .prepare(
      `SELECT b.id, b.slug, b.name, b.description, b.country, b.is_featured, b.is_demo, b.segment, b.origin,
              (SELECT COUNT(*) FROM products p WHERE p.brand_id = b.id AND p.is_active = 1) AS product_count
         FROM brands b WHERE b.slug = ?`,
    )
    .bind(slug)
    .first<BrandRow>();
}

export interface CategoryRow {
  id: number;
  slug: string;
  name: string;
  slot: Slot;
  product_count: number;
}

export async function listCategories(db: Db): Promise<CategoryRow[]> {
  const rows = await db
    .prepare(
      `SELECT c.id, c.slug, c.name, c.slot,
              (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id AND p.is_active = 1) AS product_count
         FROM categories c ORDER BY c.sort_order, c.name`,
    )
    .all<CategoryRow>();
  return rows.results;
}

export async function facetValues(db: Db): Promise<{ sizes: string[]; colors: string[] }> {
  const [sizes, colors] = await Promise.all([
    db.prepare("SELECT DISTINCT size FROM product_variants").all<{ size: string }>(),
    db.prepare("SELECT DISTINCT color FROM product_variants ORDER BY color").all<{ color: string }>(),
  ]);
  const order = ["XS", "S", "M", "L", "XL", "XXL", "28", "30", "32", "34", "36", "38", "UK6", "UK7", "UK8", "UK9", "UK10", "Free"];
  const sizeList = sizes.results.map((r) => r.size).sort((a, b) => {
    const ia = order.indexOf(a);
    const ib = order.indexOf(b);
    return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib) || a.localeCompare(b);
  });
  return { sizes: sizeList, colors: colors.results.map((r) => r.color) };
}
