/**
 * Minimal structural subsets of the Cloudflare binding types we use.
 * Real D1Database / R2Bucket / Queue / Ai objects satisfy these, and so do the
 * local test doubles in tests/support — which keeps business logic testable in Node.
 */
export interface DbResult<T = Record<string, unknown>> {
  results: T[];
  success: boolean;
  meta: { changes?: number; last_row_id?: number; [k: string]: unknown };
}

export interface DbStatement {
  bind(...values: unknown[]): DbStatement;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<DbResult<T>>;
  run(): Promise<DbResult>;
}

export interface Db {
  prepare(sql: string): DbStatement;
  batch(statements: DbStatement[]): Promise<DbResult[]>;
}

export interface StoredObject {
  body: ReadableStream | null;
  httpMetadata?: { contentType?: string };
  size: number;
  arrayBuffer(): Promise<ArrayBuffer>;
}

export interface BlobStore {
  put(
    key: string,
    value: ArrayBuffer | Uint8Array | string,
    options?: { httpMetadata?: { contentType?: string }; customMetadata?: Record<string, string>; expiresAt?: Date },
  ): Promise<unknown>;
  get(key: string): Promise<StoredObject | null>;
  delete(keys: string | string[]): Promise<void>;
}

export interface JobQueue<T = unknown> {
  send(message: T): Promise<void>;
}

export interface AiRunner {
  run(model: string, input: Record<string, unknown>): Promise<unknown>;
}

export interface RateLimiter {
  limit(opts: { key: string }): Promise<{ success: boolean }>;
}

export interface AppEnv {
  DB: Db;
  MEDIA?: BlobStore;
  /** R2 bucket for private photos (needs R2 enabled). */
  PRIVATE_UPLOADS?: BlobStore;
  /** Workers KV namespace for private photos (free plan). Used when PRIVATE_UPLOADS is absent. */
  PHOTOS_KV?: import("./kv-blob").KvLike;
  TRYON_QUEUE?: JobQueue<TryOnQueueMessage>;
  AI?: AiRunner;
  RATE_LIMITER?: RateLimiter;
  APP_ENV?: string;
  APP_URL?: string;
  TRYON_PROVIDER?: string;
  STYLIST_PROVIDER?: string;
  PHOTO_RETENTION_HOURS?: string;
  TURNSTILE_SITE_KEY?: string;
  TURNSTILE_SECRET_KEY?: string;
  SESSION_SECRET?: string;
  IP_HASH_SALT?: string;
  TRYON_API_URL?: string;
  TRYON_API_KEY?: string;
  ADMIN_BOOTSTRAP_EMAIL?: string;
  PBKDF2_ITERATIONS?: string;
}

export interface TryOnQueueMessage {
  jobId: string;
}

export interface AppContext {
  env: AppEnv;
  now: () => Date;
  /** Schedule work after the response (ctx.waitUntil in Workers). */
  waitUntil?: (p: Promise<unknown>) => void;
}

export type Gender = "men" | "women" | "unisex";
export type Slot = "top" | "bottom" | "onepiece" | "outerwear" | "footwear" | "accessory";
