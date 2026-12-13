import { ApiError, assertSameOrigin, json, parseBody, validate } from "../http";
import { getUser, requireUser } from "../auth";
import { rateLimit } from "../guards";
import { audit } from "../audit";
import { getNarrator } from "../ai/stylist-provider";
import { composeOutfits, type StylistCandidate } from "@/lib/stylist-engine";
import { parseChart, recommendSize, type FitPreference, type GarmentFit, type UserMeasurements } from "@/lib/size-engine";
import { createTryOnJob, deleteJobForUser, getJobForUser, readResultForUser, storeUserPhoto } from "../tryon";
import { sizeRequestSchema, stylistSchema, tryonCreateSchema } from "../validation";
import type { AppContext } from "../types";
import type { Handler } from "../route";

export async function runStylist(ctx: AppContext, input: ReturnType<typeof stylistSchema.parse>) {
  const genders = input.gender === "unisex" ? ["unisex"] : [input.gender, "unisex"];
  const rows = await ctx.env.DB.prepare(
    `SELECT p.id, p.name, p.gender, p.price_paise, p.style_tags, p.occasion_tags, p.popularity, p.availability, c.slot,
            b.name AS brand_name, b.slug AS brand_slug,
            (SELECT group_concat(DISTINCT color) FROM product_variants v WHERE v.product_id = p.id) AS colors
       FROM products p JOIN categories c ON c.id = p.category_id JOIN brands b ON b.id = p.brand_id
      WHERE p.is_active = 1 AND p.gender IN (${genders.map(() => "?").join(",")}) AND p.price_paise IS NOT NULL AND p.price_paise <= ?
      ORDER BY p.popularity DESC LIMIT 400`,
  )
    .bind(...genders, input.budgetRupees * 100)
    .all<StylistCandidate>();
  const outfits = composeOutfits(rows.results, input);
  const narrator = getNarrator(ctx.env);
  const withNotes = await Promise.all(outfits.map(async (o) => ({ ...o, note: await narrator.narrate(input, o) })));
  const demoCatalogue = await ctx.env.DB.prepare("SELECT COUNT(*) AS n FROM products WHERE is_active = 1 AND is_demo = 0").first<{ n: number }>();
  return {
    outfits: withNotes,
    engine: { selection: "rules-over-catalogue", narrator: narrator.name, aiConnected: narrator.isAi },
    demo: (demoCatalogue?.n ?? 0) === 0,
  };
}

export const stylist: Handler = async (req, ctx) => {
  assertSameOrigin(req, ctx.env.APP_URL);
  await rateLimit(req, ctx, "ai");
  const input = await parseBody(req, stylistSchema);
  return json(await runStylist(ctx, input));
};

export async function sizeFor(ctx: AppContext, productId: number, override: Partial<UserMeasurements & { fit_preference: FitPreference }> | undefined, userId: string | null) {
  const p = await ctx.env.DB.prepare(
    `SELECT p.id, p.fit_type, c.slot, s.chart_json, s.name AS chart_name, s.is_demo AS chart_demo
       FROM products p JOIN categories c ON c.id = p.category_id LEFT JOIN size_charts s ON s.id = p.size_chart_id
      WHERE p.id = ? AND p.is_active = 1`,
  )
    .bind(productId)
    .first<{ id: number; fit_type: GarmentFit; slot: string; chart_json: string | null; chart_name: string | null; chart_demo: number | null }>();
  if (!p) throw new ApiError(404, "product_not_found", "Product not found.");
  let saved: (UserMeasurements & { fit_preference?: FitPreference }) | null = null;
  if (userId) saved = await ctx.env.DB.prepare("SELECT * FROM user_measurements WHERE user_id = ?").bind(userId).first();
  const m = { ...(saved ?? {}), ...Object.fromEntries(Object.entries(override ?? {}).filter(([, v]) => v != null)) } as UserMeasurements & { fit_preference?: FitPreference };
  const rec = recommendSize(parseChart(p.chart_json), m, p.slot, m.fit_preference ?? "regular", p.fit_type);
  return { ...rec, chart: p.chart_name, chartIsDemo: p.chart_demo === 1, usedSavedMeasurements: !!saved };
}

export const size: Handler = async (req, ctx) => {
  assertSameOrigin(req, ctx.env.APP_URL);
  const body = await parseBody(req, sizeRequestSchema);
  const user = await getUser(req, ctx);
  return json(await sizeFor(ctx, body.productId, body.measurements ?? undefined, user?.id ?? null));
};

export const uploadPhoto: Handler = async (req, ctx) => {
  assertSameOrigin(req, ctx.env.APP_URL);
  const user = await requireUser(req, ctx);
  await rateLimit(req, ctx, "upload");
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > 9 * 1024 * 1024) throw new ApiError(413, "file_too_large", "Photo must be 8 MB or smaller.");
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw new ApiError(400, "invalid_form", "Upload must be multipart/form-data.");
  }
  const file = form.get("photo");
  const consent = form.get("consent") === "true" || form.get("consent") === "on";
  const res = await storeUserPhoto(ctx, user.id, file instanceof File ? file : null, consent);
  await audit(req, ctx, user.id, "photo.upload", "user_photo", res.id);
  return json(res, { status: 201 });
};

export const createTryOn: Handler = async (req, ctx) => {
  assertSameOrigin(req, ctx.env.APP_URL);
  const user = await requireUser(req, ctx);
  await rateLimit(req, ctx, "ai");
  const body = await parseBody(req, tryonCreateSchema);
  return json(await createTryOnJob(ctx, user.id, body.photoId, body.productId), { status: 202 });
};

export const listTryOns: Handler = async (req, ctx) => {
  const user = await requireUser(req, ctx);
  const rows = await ctx.env.DB.prepare(
    `SELECT j.id, j.status, j.is_demo, j.created_at, p.name AS product_name FROM tryon_jobs j JOIN products p ON p.id = j.product_id
      WHERE j.user_id = ? ORDER BY j.created_at DESC LIMIT 20`,
  )
    .bind(user.id)
    .all();
  return json({ jobs: rows.results });
};

export const getTryOn: Handler = async (req, ctx, params) => {
  const user = await requireUser(req, ctx);
  return json({ job: await getJobForUser(ctx, user.id, params.id ?? "") });
};

export const deleteTryOn: Handler = async (req, ctx, params) => {
  assertSameOrigin(req, ctx.env.APP_URL);
  const user = await requireUser(req, ctx);
  await deleteJobForUser(ctx, user.id, params.id ?? "", true);
  await audit(req, ctx, user.id, "tryon.delete", "tryon_job", params.id ?? null);
  return json({ ok: true });
};

export const tryOnResult: Handler = async (req, ctx, params) => {
  const user = await requireUser(req, ctx);
  const { body, contentType } = await readResultForUser(ctx, user.id, params.id ?? "");
  const download = new URL(req.url).searchParams.get("download") === "1";
  return new Response(body as BodyInit, {
    headers: {
      "content-type": contentType,
      // Private: never cached by shared caches / CDN.
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      ...(download ? { "content-disposition": `attachment; filename="styleai-tryon-${params.id}.${contentType.includes("svg") ? "svg" : contentType.split("/")[1]}"` } : {}),
    },
  });
};

export const sizeQuery = (url: string) => validate(Object.fromEntries(new URL(url).searchParams), sizeRequestSchema);
