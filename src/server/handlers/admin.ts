import { z } from "zod";
import { ApiError, assertSameOrigin, json, parseBody, validate } from "../http";
import { requireAdmin } from "../auth";
import { audit } from "../audit";
import { affiliateReport, isAllowedDestination } from "../affiliate";
import { getResource, resourceSchema, type AdminResource } from "../admin-resources";
import { importProductsCsv } from "../importer";
import { runFeed } from "../feeds";
import { parseChart } from "@/lib/size-engine";
import type { AppContext } from "../types";
import type { Handler } from "../route";

function resourceOr404(key: string | undefined): AdminResource {
  const r = getResource(key ?? "");
  if (!r) throw new ApiError(404, "unknown_resource", "Unknown admin section.");
  return r;
}

const listQuery = z.object({
  q: z.string().trim().max(80).optional(),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
});

export async function adminList(ctx: AppContext, r: AdminResource, q: { q?: string; page: number }, pageSize = 25) {
  const cols = r.listColumns.join(", ");
  const params: unknown[] = [];
  let where = "";
  if (q.q && r.searchColumns?.length) {
    where = `WHERE ${r.searchColumns.map((c) => `${c} LIKE ?`).join(" OR ")}`;
    for (const _ of r.searchColumns) params.push(`%${q.q}%`);
  }
  const [rows, count] = await Promise.all([
    ctx.env.DB.prepare(`SELECT ${cols} FROM ${r.table} ${where} ORDER BY ${r.orderBy} LIMIT ? OFFSET ?`).bind(...params, pageSize, (q.page - 1) * pageSize).all(),
    ctx.env.DB.prepare(`SELECT COUNT(*) AS n FROM ${r.table} ${where}`).bind(...params).first<{ n: number }>(),
  ]);
  return { rows: rows.results, total: count?.n ?? 0, page: q.page, pageSize };
}

export async function adminGet(ctx: AppContext, r: AdminResource, id: string) {
  const cols = [r.pk, ...r.fields.map((f) => f.name)].filter((v, i, a) => a.indexOf(v) === i).join(", ");
  return ctx.env.DB.prepare(`SELECT ${cols} FROM ${r.table} WHERE ${r.pk} = ?`).bind(id).first<Record<string, unknown>>();
}

async function extraChecks(ctx: AppContext, r: AdminResource, data: Record<string, unknown>, id?: string) {
  if (r.key === "affiliate_links") {
    const retailerId = data.retailer_id ?? (id ? (await adminGet(ctx, r, id))?.retailer_id : undefined);
    const url = (data.url ?? (id ? (await adminGet(ctx, r, id))?.url : undefined)) as string | undefined;
    const ret = await ctx.env.DB.prepare("SELECT allowed_domains FROM retailers WHERE id = ?").bind(retailerId).first<{ allowed_domains: string }>();
    if (!ret || !url || !isAllowedDestination(url, ret.allowed_domains)) {
      throw new ApiError(422, "validation_failed", "Affiliate URL must match the retailer's allowed domains.", { fields: { url: "Host not in retailer's allowed domains" } });
    }
  }
  if (r.key === "size_charts" && typeof data.chart_json === "string" && !parseChart(data.chart_json)) {
    throw new ApiError(422, "validation_failed", "Chart JSON format is invalid.", { fields: { chart_json: 'Expected [{"size":"M","chest":[96,101]}]' } });
  }
  if ((r.key === "brands" || r.key === "products" || r.key === "categories" || r.key === "retailers") && typeof data.slug === "string" && !/^[a-z0-9-]{2,80}$/.test(data.slug)) {
    throw new ApiError(422, "validation_failed", "Invalid slug.", { fields: { slug: "Lowercase letters, digits and dashes only" } });
  }
}

function mapDbError(e: unknown): never {
  const msg = e instanceof Error ? e.message : String(e);
  if (/UNIQUE/i.test(msg)) throw new ApiError(409, "duplicate", "A record with the same unique value already exists.");
  if (/FOREIGN KEY/i.test(msg)) throw new ApiError(409, "in_use", "This record is referenced by other data, or a referenced record does not exist.");
  if (/CHECK/i.test(msg)) throw new ApiError(422, "constraint", "A value is outside the allowed range.");
  throw e;
}

export const list: Handler = async (req, ctx, params) => {
  const r = resourceOr404(params.resource);
  await requireAdmin(req, ctx, r.minRole);
  const q = validate(Object.fromEntries(new URL(req.url).searchParams), listQuery);
  return json(await adminList(ctx, r, q));
};

export const get: Handler = async (req, ctx, params) => {
  const r = resourceOr404(params.resource);
  await requireAdmin(req, ctx, r.minRole);
  const row = await adminGet(ctx, r, params.id ?? "");
  if (!row) throw new ApiError(404, "not_found", "Record not found.");
  return json({ row });
};

export const create: Handler = async (req, ctx, params) => {
  assertSameOrigin(req, ctx.env.APP_URL);
  const r = resourceOr404(params.resource);
  const admin = await requireAdmin(req, ctx, r.minRole);
  if (r.readOnly || r.key === "users" || r.key === "messages") throw new ApiError(405, "read_only", "This section cannot be created from the dashboard.");
  const data = (await parseBody(req, resourceSchema(r))) as Record<string, unknown>;
  await extraChecks(ctx, r, data);
  const cols = Object.keys(data);
  let res;
  try {
    res = await ctx.env.DB.prepare(`INSERT INTO ${r.table} (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`).bind(...cols.map((c) => data[c])).run();
  } catch (e) {
    mapDbError(e);
  }
  const id = r.pk === "id" ? res.meta.last_row_id : data[r.pk];
  await audit(req, ctx, admin.id, `${r.key}.create`, r.table, id as string, { fields: cols });
  return json({ ok: true, id }, { status: 201 });
};

export const update: Handler = async (req, ctx, params) => {
  assertSameOrigin(req, ctx.env.APP_URL);
  const r = resourceOr404(params.resource);
  const admin = await requireAdmin(req, ctx, r.minRole);
  if (r.readOnly) throw new ApiError(405, "read_only", "This section is read-only.");
  const data = Object.fromEntries(Object.entries((await parseBody(req, resourceSchema(r, true))) as Record<string, unknown>).filter(([, v]) => v !== undefined));
  if (Object.keys(data).length === 0) throw new ApiError(422, "validation_failed", "Nothing to update.");
  if (r.key === "users" && params.id === admin.id && data.status === "disabled") throw new ApiError(422, "self_disable", "You cannot disable your own account.");
  await extraChecks(ctx, r, data, params.id);
  const hasUpdatedAt = ["products", "brands", "retailers", "affiliate_links", "size_charts", "content_blocks", "users"].includes(r.table);
  const sets = Object.keys(data).map((c) => `${c} = ?`);
  if (hasUpdatedAt) sets.push("updated_at = ?");
  const values = [...Object.values(data), ...(hasUpdatedAt ? [ctx.now().toISOString()] : [])];
  let res;
  try {
    res = await ctx.env.DB.prepare(`UPDATE ${r.table} SET ${sets.join(", ")} WHERE ${r.pk} = ?`).bind(...values, params.id).run();
  } catch (e) {
    mapDbError(e);
  }
  if (!res.meta.changes) throw new ApiError(404, "not_found", "Record not found.");
  if (r.key === "users" && data.status === "disabled") await ctx.env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(params.id).run();
  await audit(req, ctx, admin.id, `${r.key}.update`, r.table, params.id ?? null, { fields: Object.keys(data) });
  return json({ ok: true });
};

export const remove: Handler = async (req, ctx, params) => {
  assertSameOrigin(req, ctx.env.APP_URL);
  const r = resourceOr404(params.resource);
  const admin = await requireAdmin(req, ctx, "admin");
  if (r.readOnly || r.key === "users") throw new ApiError(405, "read_only", "Records in this section cannot be deleted here.");
  let res;
  try {
    res = await ctx.env.DB.prepare(`DELETE FROM ${r.table} WHERE ${r.pk} = ?`).bind(params.id).run();
  } catch (e) {
    mapDbError(e);
  }
  if (!res.meta.changes) throw new ApiError(404, "not_found", "Record not found.");
  await audit(req, ctx, admin.id, `${r.key}.delete`, r.table, params.id ?? null);
  return json({ ok: true });
};

const roleSchema = z.object({ role: z.enum(["admin", "editor", "none"]) });
export const setRole: Handler = async (req, ctx, params) => {
  assertSameOrigin(req, ctx.env.APP_URL);
  const admin = await requireAdmin(req, ctx, "admin");
  const { role } = await parseBody(req, roleSchema);
  if (params.id === admin.id) throw new ApiError(422, "self_role", "You cannot change your own role.");
  const user = await ctx.env.DB.prepare("SELECT id FROM users WHERE id = ?").bind(params.id).first();
  if (!user) throw new ApiError(404, "not_found", "User not found.");
  if (role === "none") await ctx.env.DB.prepare("DELETE FROM admin_users WHERE user_id = ?").bind(params.id).run();
  else
    await ctx.env.DB.prepare("INSERT INTO admin_users (user_id, role, granted_by) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET role = excluded.role, granted_by = excluded.granted_by")
      .bind(params.id, role, admin.id)
      .run();
  await audit(req, ctx, admin.id, "user.role", "users", params.id ?? null, { role });
  return json({ ok: true });
};

export async function overviewStats(ctx: AppContext) {
  const one = (sql: string, ...b: unknown[]) => ctx.env.DB.prepare(sql).bind(...b).first<{ n: number }>().then((r) => r?.n ?? 0);
  const weekAgo = new Date(ctx.now().getTime() - 7 * 86_400_000).toISOString();
  const [products, demoProducts, brands, users, clicks7d, jobs7d, failedJobs7d, errors7d, messages] = await Promise.all([
    one("SELECT COUNT(*) AS n FROM products WHERE is_active = 1"),
    one("SELECT COUNT(*) AS n FROM products WHERE is_demo = 1"),
    one("SELECT COUNT(*) AS n FROM brands"),
    one("SELECT COUNT(*) AS n FROM users"),
    one("SELECT COUNT(*) AS n FROM affiliate_clicks WHERE created_at >= ?", weekAgo),
    one("SELECT COUNT(*) AS n FROM tryon_jobs WHERE created_at >= ?", weekAgo),
    one("SELECT COUNT(*) AS n FROM tryon_jobs WHERE status = 'failed' AND created_at >= ?", weekAgo),
    one("SELECT COUNT(*) AS n FROM error_logs WHERE created_at >= ?", weekAgo),
    one("SELECT COUNT(*) AS n FROM contact_messages WHERE status = 'new'"),
  ]);
  return { products, demoProducts, brands, users, clicks7d, jobs7d, failedJobs7d, errors7d, messages };
}

export const overview: Handler = async (req, ctx) => {
  await requireAdmin(req, ctx);
  return json({ stats: await overviewStats(ctx), affiliate: await affiliateReport(ctx, 30) });
};

export const importCsv: Handler = async (req, ctx) => {
  assertSameOrigin(req, ctx.env.APP_URL);
  const admin = await requireAdmin(req, ctx, "editor");
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  const confirm = form?.get("authorized") === "on" || form?.get("authorized") === "true";
  if (!confirm) throw new ApiError(422, "authorization_required", "Confirm the data comes from an authorised source.");
  if (!(file instanceof File)) throw new ApiError(400, "file_required", "Choose a CSV file.");
  if (file.size > 2 * 1024 * 1024) throw new ApiError(413, "file_too_large", "CSV must be 2 MB or smaller.");
  const result = await importProductsCsv(ctx.env.DB, await file.text(), ctx.now().toISOString());
  await ctx.env.DB.prepare("INSERT INTO import_runs (source, filename, rows_total, rows_ok, rows_failed, errors, created_by) VALUES ('csv-manual', ?, ?, ?, ?, ?, ?)")
    .bind(file.name.slice(0, 120), result.total, result.ok, result.failed, JSON.stringify(result.errors.slice(0, 200)), admin.id)
    .run();
  await audit(req, ctx, admin.id, "products.import", "products", null, { ok: result.ok, failed: result.failed });
  return json(result);
};

export const runFeedNow: Handler = async (req, ctx, params) => {
  assertSameOrigin(req, ctx.env.APP_URL);
  const admin = await requireAdmin(req, ctx, "admin");
  const result = await runFeed(ctx, Number(params.id));
  await audit(req, ctx, admin.id, "feeds.run", "feed_sources", params.id ?? null, { ok: result.ok, failed: result.failed });
  return json(result);
};
