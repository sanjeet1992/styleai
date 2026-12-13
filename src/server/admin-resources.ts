import { z, type ZodTypeAny } from "zod";

export type FieldType = "text" | "textarea" | "number" | "money" | "select" | "checkbox" | "url" | "json" | "ref";

export interface AdminField {
  name: string; // DB column (whitelisted — never taken from the request)
  label: string;
  type: FieldType;
  required?: boolean;
  options?: string[];
  ref?: { table: "brands" | "categories" | "retailers" | "products" | "size_charts"; label: string };
  help?: string;
}

export interface AdminResource {
  key: string;
  label: string;
  table: string;
  pk: string;
  minRole: "editor" | "admin";
  readOnly?: boolean;
  listColumns: string[];
  orderBy: string;
  searchColumns?: string[];
  fields: AdminField[];
  description?: string;
}

const yes = ["slim", "regular", "relaxed", "oversized"];

export const RESOURCES: AdminResource[] = [
  {
    key: "products",
    label: "Products",
    table: "products",
    pk: "id",
    minRole: "editor",
    listColumns: ["id", "slug", "name", "gender", "price_paise", "availability", "data_source", "is_demo", "is_active", "updated_at"],
    orderBy: "updated_at DESC",
    searchColumns: ["name", "slug"],
    description: "Catalogue items. Prices and availability must come from an authorised feed, API or the retailer — never guessed.",
    fields: [
      { name: "slug", label: "Slug", type: "text", required: true },
      { name: "name", label: "Name", type: "text", required: true },
      { name: "brand_id", label: "Brand", type: "ref", required: true, ref: { table: "brands", label: "name" } },
      { name: "category_id", label: "Category", type: "ref", required: true, ref: { table: "categories", label: "name" } },
      { name: "retailer_id", label: "Retailer", type: "ref", ref: { table: "retailers", label: "name" } },
      { name: "size_chart_id", label: "Size chart", type: "ref", ref: { table: "size_charts", label: "name" } },
      { name: "gender", label: "Gender", type: "select", required: true, options: ["men", "women", "unisex"] },
      { name: "description", label: "Description", type: "textarea" },
      { name: "material", label: "Material", type: "text" },
      { name: "fit_type", label: "Fit", type: "select", options: yes },
      { name: "style_tags", label: "Style tags (comma)", type: "text" },
      { name: "occasion_tags", label: "Occasion tags (comma)", type: "text" },
      { name: "price_paise", label: "Price (₹)", type: "money" },
      { name: "original_price_paise", label: "Original price (₹)", type: "money" },
      { name: "availability", label: "Availability", type: "select", options: ["in_stock", "out_of_stock", "unknown"] },
      { name: "data_source", label: "Data source", type: "select", options: ["manual", "feed", "api", "demo"] },
      { name: "ar_overlay_src", label: "AR overlay image (transparent garment, our own path)", type: "text", help: "Optional. /… or media/… — used by the live camera try-on." },
      { name: "is_demo", label: "Demo data", type: "checkbox" },
      { name: "is_active", label: "Active", type: "checkbox" },
    ],
  },
  {
    key: "brands",
    label: "Brands",
    table: "brands",
    pk: "id",
    minRole: "editor",
    listColumns: ["id", "slug", "name", "segment", "origin", "is_featured", "is_demo"],
    orderBy: "name",
    searchColumns: ["name", "slug"],
    fields: [
      { name: "slug", label: "Slug", type: "text", required: true },
      { name: "name", label: "Name", type: "text", required: true },
      { name: "description", label: "Description", type: "textarea" },
      { name: "segment", label: "Segment", type: "text", help: "e.g. Women's ethnic wear" },
      { name: "origin", label: "Origin", type: "select", options: ["Indian", "International, sold in India"] },
      { name: "country", label: "Country", type: "text" },
      { name: "website_url", label: "Website", type: "url" },
      { name: "is_featured", label: "Featured", type: "checkbox" },
      { name: "is_demo", label: "Demo data", type: "checkbox" },
    ],
  },
  {
    key: "categories",
    label: "Categories",
    table: "categories",
    pk: "id",
    minRole: "editor",
    listColumns: ["id", "slug", "name", "slot", "sort_order"],
    orderBy: "sort_order",
    fields: [
      { name: "slug", label: "Slug", type: "text", required: true },
      { name: "name", label: "Name", type: "text", required: true },
      { name: "slot", label: "Outfit slot", type: "select", required: true, options: ["top", "bottom", "onepiece", "outerwear", "footwear", "accessory"] },
      { name: "sort_order", label: "Sort order", type: "number" },
    ],
  },
  {
    key: "retailers",
    label: "Retailers",
    table: "retailers",
    pk: "id",
    minRole: "admin",
    listColumns: ["id", "slug", "name", "allowed_domains", "affiliate_network", "is_active", "is_demo"],
    orderBy: "name",
    fields: [
      { name: "slug", label: "Slug", type: "text", required: true },
      { name: "name", label: "Name", type: "text", required: true },
      { name: "website_url", label: "Website", type: "url" },
      { name: "allowed_domains", label: "Allowed redirect domains (comma)", type: "text", required: true, help: "e.g. shop.example.com — affiliate links to other hosts are blocked." },
      { name: "image_domains", label: "Allowed image domains (comma)", type: "text", help: "CDN hosts of feed-authorised product photos, e.g. assets.example-cdn.com" },
      { name: "affiliate_network", label: "Affiliate network", type: "text" },
      { name: "is_active", label: "Active", type: "checkbox" },
      { name: "is_demo", label: "Demo data", type: "checkbox" },
    ],
  },
  {
    key: "affiliate_links",
    label: "Affiliate links",
    table: "affiliate_links",
    pk: "id",
    minRole: "admin",
    listColumns: ["id", "product_id", "retailer_id", "url", "network", "is_active", "updated_at"],
    orderBy: "updated_at DESC",
    description: "Only official links from your affiliate network dashboard. URLs must be https and match the retailer's allowed domains.",
    fields: [
      { name: "product_id", label: "Product", type: "ref", required: true, ref: { table: "products", label: "name" } },
      { name: "retailer_id", label: "Retailer", type: "ref", required: true, ref: { table: "retailers", label: "name" } },
      { name: "url", label: "Affiliate URL", type: "url", required: true },
      { name: "network", label: "Network", type: "text" },
      { name: "is_active", label: "Active", type: "checkbox" },
    ],
  },
  {
    key: "feeds",
    label: "Product feeds",
    table: "feed_sources",
    pk: "id",
    minRole: "admin",
    listColumns: ["id", "name", "retailer_id", "every_hours", "max_rows", "is_active", "last_run_at", "last_status"],
    orderBy: "id DESC",
    description: "Authorised CSV feeds from your affiliate network or brands. Imported automatically every few hours; use Run now to test.",
    fields: [
      { name: "name", label: "Name", type: "text", required: true },
      { name: "retailer_id", label: "Retailer", type: "ref", required: true, ref: { table: "retailers", label: "name" } },
      { name: "url", label: "Feed URL (https CSV)", type: "url", required: true },
      { name: "mapping", label: "Column mapping (JSON)", type: "json", help: '{"name":"product_name","price_inr":"sale_price","original_price_inr":"mrp","image_src":"image_url","affiliate_url":"deeplink","brand":"brand","category":"category","colors":"colour","sizes":"size"}' },
      { name: "defaults", label: "Defaults (JSON)", type: "json", help: '{"gender":"women"} — used when a row has no value' },
      { name: "every_hours", label: "Refresh every (hours)", type: "number" },
      { name: "max_rows", label: "Max rows per run", type: "number" },
      { name: "is_active", label: "Active", type: "checkbox" },
    ],
  },
  {
    key: "size_charts",
    label: "Size charts",
    table: "size_charts",
    pk: "id",
    minRole: "editor",
    listColumns: ["id", "brand_id", "category_id", "gender", "name", "is_demo", "updated_at"],
    orderBy: "updated_at DESC",
    fields: [
      { name: "brand_id", label: "Brand", type: "ref", required: true, ref: { table: "brands", label: "name" } },
      { name: "category_id", label: "Category", type: "ref", ref: { table: "categories", label: "name" } },
      { name: "gender", label: "Gender", type: "select", required: true, options: ["men", "women", "unisex"] },
      { name: "name", label: "Name", type: "text", required: true },
      { name: "chart_json", label: "Chart JSON", type: "json", required: true, help: '[{"size":"M","chest":[96,101],"waist":[81,86]}] — body measurements in cm, from the brand\'s official chart.' },
      { name: "is_demo", label: "Demo data", type: "checkbox" },
    ],
  },
  {
    key: "content",
    label: "Content",
    table: "content_blocks",
    pk: "key",
    minRole: "editor",
    listColumns: ["key", "title", "updated_at"],
    orderBy: "key",
    fields: [
      { name: "key", label: "Key", type: "text", required: true },
      { name: "title", label: "Title", type: "text", required: true },
      { name: "body", label: "Body", type: "textarea", required: true },
    ],
  },
  {
    key: "users",
    label: "Users",
    table: "users",
    pk: "id",
    minRole: "admin",
    listColumns: ["id", "email", "name", "status", "created_at", "last_login_at"],
    orderBy: "created_at DESC",
    searchColumns: ["email", "name"],
    description: "Admins can disable accounts. Password hashes are never shown.",
    fields: [{ name: "status", label: "Status", type: "select", required: true, options: ["active", "disabled"] }],
  },
  { key: "messages", label: "Contact messages", table: "contact_messages", pk: "id", minRole: "editor", listColumns: ["id", "name", "email", "topic", "status", "created_at"], orderBy: "created_at DESC", fields: [{ name: "status", label: "Status", type: "select", options: ["new", "read", "closed"], required: true }] },
  { key: "tryon_jobs", label: "Try-on jobs", table: "tryon_jobs", pk: "id", minRole: "admin", readOnly: true, listColumns: ["id", "provider", "status", "is_demo", "attempts", "error", "created_at", "completed_at"], orderBy: "created_at DESC", fields: [], description: "Job metadata only. Admins cannot view users' private photos or results." },
  { key: "errors", label: "Error log", table: "error_logs", pk: "id", minRole: "admin", readOnly: true, listColumns: ["id", "source", "message", "path", "created_at"], orderBy: "created_at DESC", fields: [] },
  { key: "audit", label: "Audit log", table: "audit_logs", pk: "id", minRole: "admin", readOnly: true, listColumns: ["id", "actor_user_id", "action", "entity", "entity_id", "created_at"], orderBy: "created_at DESC", fields: [] },
  { key: "imports", label: "Import runs", table: "import_runs", pk: "id", minRole: "editor", readOnly: true, listColumns: ["id", "source", "filename", "rows_total", "rows_ok", "rows_failed", "created_at"], orderBy: "created_at DESC", fields: [] },
];

export function getResource(key: string): AdminResource | undefined {
  return RESOURCES.find((r) => r.key === key);
}

const nullIfEmpty = (v: unknown) => (v === "" || v === undefined ? null : v);

export function fieldSchema(f: AdminField): ZodTypeAny {
  let s: ZodTypeAny;
  switch (f.type) {
    case "number":
    case "ref":
      s = z.preprocess(nullIfEmpty, z.coerce.number().int().nullable());
      break;
    case "money":
      // Admin enters rupees; stored as paise.
      s = z.preprocess(nullIfEmpty, z.coerce.number().positive().max(10_000_000).nullable()).transform((v) => (v == null ? null : Math.round((v as number) * 100)));
      break;
    case "checkbox":
      s = z.preprocess((v) => (v === true || v === "true" || v === "on" || v === 1 || v === "1" ? 1 : 0), z.number().int().min(0).max(1));
      break;
    case "select":
      s = z.preprocess(nullIfEmpty, z.enum(f.options as [string, ...string[]]).nullable());
      break;
    case "url":
      s = z.preprocess(nullIfEmpty, z.string().url().startsWith("https://", "Must be an https:// URL").max(2000).nullable());
      break;
    case "json":
      s = z.preprocess(
        nullIfEmpty,
        z
          .string()
          .refine((v) => {
            try {
              JSON.parse(v);
              return true;
            } catch {
              return false;
            }
          }, "Must be valid JSON")
          .nullable(),
      );
      break;
    case "textarea":
      s = z.preprocess(nullIfEmpty, z.string().max(8000).nullable());
      break;
    default:
      s = z.preprocess(nullIfEmpty, z.string().trim().max(500).nullable());
  }
  if (f.required) s = s.refine((v) => v !== null && v !== undefined, `${f.label} is required`);
  return s;
}

export function resourceSchema(r: AdminResource, partial = false) {
  const shape: Record<string, ZodTypeAny> = {};
  for (const f of r.fields) shape[f.name] = partial ? fieldSchema(f).optional() : fieldSchema(f);
  return z.object(shape).strict();
}
