import { ApiError } from "./http";
import { uuid } from "./crypto";
import { getTryOnProvider } from "./ai/tryon-provider";
import { logError } from "./audit";
import { kvBlobStore } from "./kv-blob";
import type { AppContext, BlobStore } from "./types";

export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
const ALLOWED = ["image/jpeg", "image/png", "image/webp"] as const;
type AllowedType = (typeof ALLOWED)[number];

/** Validate by magic bytes, not by the client-supplied content-type. */
export function sniffImageType(bytes: Uint8Array): AllowedType | null {
  if (bytes.length < 12) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  const riff = String.fromCharCode(...bytes.slice(0, 4));
  const webp = String.fromCharCode(...bytes.slice(8, 12));
  if (riff === "RIFF" && webp === "WEBP") return "image/webp";
  return null;
}

/** Private storage: R2 when bound, otherwise Workers KV (free plan). */
export function privateStoreOrNull(ctx: AppContext): BlobStore | null {
  if (ctx.env.PRIVATE_UPLOADS) return ctx.env.PRIVATE_UPLOADS;
  if (ctx.env.PHOTOS_KV) return kvBlobStore(ctx.env.PHOTOS_KV);
  return null;
}

function privateStore(ctx: AppContext): BlobStore {
  const store = privateStoreOrNull(ctx);
  if (!store) throw new ApiError(503, "storage_unavailable", "Photo storage is not configured.");
  return store;
}

async function retentionHours(ctx: AppContext, userId: string): Promise<number> {
  const pref = await ctx.env.DB.prepare("SELECT photo_retention_hours AS h FROM user_preferences WHERE user_id = ?").bind(userId).first<{ h: number }>();
  const envDefault = Number(ctx.env.PHOTO_RETENTION_HOURS ?? 24);
  return Math.min(pref?.h ?? envDefault, 168);
}

export async function storeUserPhoto(ctx: AppContext, userId: string, file: File | null, consent: boolean) {
  if (!consent) throw new ApiError(400, "consent_required", "Please confirm consent to process your photo.");
  if (!file || typeof file === "string") throw new ApiError(400, "file_required", "Choose a photo to upload.");
  if (file.size > MAX_UPLOAD_BYTES) throw new ApiError(413, "file_too_large", "Photo must be 8 MB or smaller.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = sniffImageType(bytes);
  if (!type) throw new ApiError(415, "unsupported_image", "Use a JPEG, PNG or WebP photo.");

  const id = uuid();
  const key = `users/${userId}/photos/${id}`;
  const now = ctx.now();
  const expires = new Date(now.getTime() + (await retentionHours(ctx, userId)) * 3_600_000);
  await privateStore(ctx).put(key, bytes, { httpMetadata: { contentType: type }, expiresAt: expires });
  await ctx.env.DB.prepare(
    "INSERT INTO user_photos (id, user_id, r2_key, content_type, bytes, consent_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
  )
    .bind(id, userId, key, type, bytes.byteLength, now.toISOString(), expires.toISOString())
    .run();
  return { id, expiresAt: expires.toISOString(), contentType: type };
}

export async function createTryOnJob(ctx: AppContext, userId: string, photoId: string, productId: number) {
  const photo = await ctx.env.DB.prepare("SELECT id FROM user_photos WHERE id = ? AND user_id = ? AND expires_at > ?")
    .bind(photoId, userId, ctx.now().toISOString())
    .first();
  if (!photo) throw new ApiError(404, "photo_not_found", "Photo not found or expired. Please upload again.");
  const product = await ctx.env.DB.prepare("SELECT id FROM products WHERE id = ? AND is_active = 1").bind(productId).first();
  if (!product) throw new ApiError(404, "product_not_found", "Product not found.");

  const provider = getTryOnProvider(ctx.env);
  const id = uuid();
  await ctx.env.DB.prepare("INSERT INTO tryon_jobs (id, user_id, photo_id, product_id, mode, provider, is_demo, status) VALUES (?, ?, ?, ?, 'photo', ?, ?, 'queued')")
    .bind(id, userId, photoId, productId, provider.name, provider.isDemo ? 1 : 0)
    .run();

  if (ctx.env.TRYON_QUEUE) {
    await ctx.env.TRYON_QUEUE.send({ jobId: id });
  } else {
    // No queue configured (local dev / free setup): process after responding.
    const work = processTryOnJob(ctx, id);
    if (ctx.waitUntil) ctx.waitUntil(work);
    else await work;
  }
  return { id, status: "queued" as const, provider: provider.name, isDemo: provider.isDemo };
}

/** Executed by the queue consumer Worker (or inline fallback). Idempotent per job. */
export async function processTryOnJob(ctx: AppContext, jobId: string): Promise<void> {
  const db = ctx.env.DB;
  const job = await db
    .prepare(
      `SELECT j.id, j.user_id, j.status, j.attempts, ph.r2_key AS photo_key, ph.content_type AS photo_type,
              p.name AS product_name, c.name AS category_name, c.slot,
              (SELECT src FROM product_images i WHERE i.product_id = p.id ORDER BY sort_order LIMIT 1) AS image_src
         FROM tryon_jobs j
         JOIN products p ON p.id = j.product_id
         JOIN categories c ON c.id = p.category_id
         LEFT JOIN user_photos ph ON ph.id = j.photo_id
        WHERE j.id = ?`,
    )
    .bind(jobId)
    .first<{ id: string; user_id: string; status: string; attempts: number; photo_key: string | null; photo_type: string | null; product_name: string; category_name: string; slot: string; image_src: string | null }>();
  if (!job || job.status === "succeeded" || job.status === "failed") return;

  const nowIso = () => ctx.now().toISOString();
  await db.prepare("UPDATE tryon_jobs SET status = 'processing', attempts = attempts + 1, updated_at = ? WHERE id = ?").bind(nowIso(), jobId).run();

  const fail = async (msg: string) => {
    await db.prepare("UPDATE tryon_jobs SET status = 'failed', error = ?, updated_at = ?, completed_at = ? WHERE id = ?").bind(msg.slice(0, 300), nowIso(), nowIso(), jobId).run();
  };

  try {
    if (!job.photo_key) return fail("Source photo was deleted before processing.");
    const store = privateStore(ctx);
    const obj = await store.get(job.photo_key);
    if (!obj) return fail("Source photo not found.");
    const provider = getTryOnProvider(ctx.env);
    const appUrl = ctx.env.APP_URL ?? "";
    const out = await provider.run({
      personImage: await obj.arrayBuffer(),
      personContentType: job.photo_type ?? "image/jpeg",
      garmentImageUrl: job.image_src ? new URL(job.image_src, appUrl || "http://localhost").toString() : null,
      garment: { name: job.product_name, category: job.category_name, slot: job.slot },
    });
    if (out.kind === "error") {
      if (out.retryable && job.attempts < 2) {
        await db.prepare("UPDATE tryon_jobs SET status = 'queued', error = ?, updated_at = ? WHERE id = ?").bind(out.message, nowIso(), jobId).run();
        throw new Error(`retryable: ${out.message}`);
      }
      return fail(out.message);
    }
    const resultId = uuid();
    const key = `users/${job.user_id}/results/${resultId}`;
    const expiresDate = new Date(ctx.now().getTime() + (await retentionHours(ctx, job.user_id)) * 3_600_000);
    const expires = expiresDate.toISOString();
    await store.put(key, out.bytes, { httpMetadata: { contentType: out.contentType }, expiresAt: expiresDate });
    await db.batch([
      db.prepare("INSERT INTO tryon_results (id, job_id, r2_key, content_type, is_demo, expires_at) VALUES (?, ?, ?, ?, ?, ?)").bind(resultId, jobId, key, out.contentType, out.isDemo ? 1 : 0, expires),
      db.prepare("UPDATE tryon_jobs SET status = 'succeeded', error = NULL, updated_at = ?, completed_at = ? WHERE id = ?").bind(nowIso(), nowIso(), jobId),
    ]);
  } catch (e) {
    await logError(ctx, "tryon", e, jobId);
    if (e instanceof Error && e.message.startsWith("retryable:")) throw e; // let the queue retry
    await fail("Processing failed. Please try again.");
  }
}

export async function getJobForUser(ctx: AppContext, userId: string, jobId: string) {
  const row = await ctx.env.DB.prepare(
    `SELECT j.id, j.status, j.provider, j.is_demo, j.error, j.created_at, j.completed_at, j.product_id,
            p.name AS product_name, p.slug AS product_slug, r.id AS result_id
       FROM tryon_jobs j JOIN products p ON p.id = j.product_id
       LEFT JOIN tryon_results r ON r.job_id = j.id
      WHERE j.id = ? AND j.user_id = ?`,
  )
    .bind(jobId, userId)
    .first<{ id: string; status: string; provider: string; is_demo: number; error: string | null; created_at: string; completed_at: string | null; product_id: number; product_name: string; product_slug: string; result_id: string | null }>();
  if (!row) throw new ApiError(404, "job_not_found", "Try-on not found.");
  return { ...row, resultUrl: row.result_id ? `/api/tryon/${row.id}/result` : null };
}

export async function readResultForUser(ctx: AppContext, userId: string, jobId: string) {
  const row = await ctx.env.DB.prepare(
    `SELECT r.r2_key, r.content_type FROM tryon_results r JOIN tryon_jobs j ON j.id = r.job_id
      WHERE j.id = ? AND j.user_id = ? AND r.expires_at > ?`,
  )
    .bind(jobId, userId, ctx.now().toISOString())
    .first<{ r2_key: string; content_type: string }>();
  if (!row) throw new ApiError(404, "result_not_found", "Result not found or expired.");
  const obj = await privateStore(ctx).get(row.r2_key);
  if (!obj) throw new ApiError(404, "result_not_found", "Result not found or expired.");
  return { body: obj.body ?? (await obj.arrayBuffer()), contentType: row.content_type };
}

/** Delete a job, its result and (by default) its source photo — R2 objects first, then rows. */
export async function deleteJobForUser(ctx: AppContext, userId: string, jobId: string, alsoPhoto = true) {
  const row = await ctx.env.DB.prepare(
    `SELECT j.photo_id, r.r2_key AS result_key, ph.r2_key AS photo_key FROM tryon_jobs j
       LEFT JOIN tryon_results r ON r.job_id = j.id LEFT JOIN user_photos ph ON ph.id = j.photo_id
      WHERE j.id = ? AND j.user_id = ?`,
  )
    .bind(jobId, userId)
    .first<{ photo_id: string | null; result_key: string | null; photo_key: string | null }>();
  if (!row) throw new ApiError(404, "job_not_found", "Try-on not found.");
  const keys = [row.result_key, alsoPhoto ? row.photo_key : null].filter((k): k is string => !!k);
  if (keys.length) await privateStoreOrNull(ctx)?.delete(keys);
  const stmts = [ctx.env.DB.prepare("DELETE FROM tryon_jobs WHERE id = ? AND user_id = ?").bind(jobId, userId)];
  if (alsoPhoto && row.photo_id) stmts.push(ctx.env.DB.prepare("DELETE FROM user_photos WHERE id = ? AND user_id = ?").bind(row.photo_id, userId));
  await ctx.env.DB.batch(stmts);
}

/** Remove every photo & result for a user (privacy control + account deletion). */
export async function deleteAllUserMedia(ctx: AppContext, userId: string): Promise<number> {
  const db = ctx.env.DB;
  const photos = await db.prepare("SELECT r2_key FROM user_photos WHERE user_id = ?").bind(userId).all<{ r2_key: string }>();
  const results = await db
    .prepare("SELECT r.r2_key FROM tryon_results r JOIN tryon_jobs j ON j.id = r.job_id WHERE j.user_id = ?")
    .bind(userId)
    .all<{ r2_key: string }>();
  const keys = [...photos.results, ...results.results].map((r) => r.r2_key);
  for (let i = 0; i < keys.length; i += 1000) await privateStoreOrNull(ctx)?.delete(keys.slice(i, i + 1000));
  await db.batch([
    db.prepare("DELETE FROM tryon_results WHERE job_id IN (SELECT id FROM tryon_jobs WHERE user_id = ?)").bind(userId),
    db.prepare("DELETE FROM user_photos WHERE user_id = ?").bind(userId),
  ]);
  return keys.length;
}

/** Scheduled retention sweep — run hourly from the try-on Worker's cron trigger. */
export async function purgeExpiredMedia(ctx: AppContext): Promise<number> {
  const db = ctx.env.DB;
  const now = ctx.now().toISOString();
  const photos = await db.prepare("SELECT id, r2_key FROM user_photos WHERE expires_at <= ? LIMIT 500").bind(now).all<{ id: string; r2_key: string }>();
  const results = await db.prepare("SELECT id, r2_key FROM tryon_results WHERE expires_at <= ? LIMIT 500").bind(now).all<{ id: string; r2_key: string }>();
  const keys = [...photos.results, ...results.results].map((r) => r.r2_key);
  if (keys.length) await privateStoreOrNull(ctx)?.delete(keys);
  const stmts = [
    ...photos.results.map((p) => db.prepare("DELETE FROM user_photos WHERE id = ?").bind(p.id)),
    ...results.results.map((r) => db.prepare("DELETE FROM tryon_results WHERE id = ?").bind(r.id)),
    db.prepare("DELETE FROM sessions WHERE expires_at <= ?").bind(now),
  ];
  await db.batch(stmts);
  return keys.length;
}
