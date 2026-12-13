import type { BlobStore, StoredObject } from "./types";

/** Structural subset of Cloudflare's KVNamespace that we use. */
export interface KvLike {
  put(
    key: string,
    value: ArrayBuffer | ArrayBufferView | string,
    options?: { expiration?: number; expirationTtl?: number; metadata?: Record<string, string> },
  ): Promise<void>;
  getWithMetadata<M = Record<string, string>>(key: string, type: "arrayBuffer"): Promise<{ value: ArrayBuffer | null; metadata: M | null }>;
  delete(key: string): Promise<void>;
}

const MAX_VALUE_BYTES = 25 * 1024 * 1024; // Workers KV per-value limit

/**
 * Private blob storage on Workers KV (included in the Workers Free plan, no card needed).
 * Values are only reachable through the Worker binding — there is no public URL.
 * `expiresAt` maps to KV's native expiration, so retention is enforced by Cloudflare itself
 * even if the cleanup cron never runs.
 */
export function kvBlobStore(kv: KvLike): BlobStore {
  return {
    async put(key, value, options) {
      const bytes = typeof value === "string" ? new TextEncoder().encode(value) : value;
      if (bytes.byteLength > MAX_VALUE_BYTES) throw new Error("Object exceeds the 25 MB KV value limit");
      const exp = options?.expiresAt ? Math.floor(options.expiresAt.getTime() / 1000) : undefined;
      // KV requires expiration at least 60 s in the future.
      const expiration = exp && exp > Math.floor(Date.now() / 1000) + 60 ? exp : undefined;
      await kv.put(key, bytes, {
        expiration,
        expirationTtl: expiration ? undefined : options?.expiresAt ? 60 : undefined,
        metadata: { contentType: options?.httpMetadata?.contentType ?? "application/octet-stream" },
      });
      return {};
    },
    async get(key): Promise<StoredObject | null> {
      const { value, metadata } = await kv.getWithMetadata<{ contentType?: string }>(key, "arrayBuffer");
      if (!value) return null;
      return { body: null, size: value.byteLength, httpMetadata: { contentType: metadata?.contentType }, arrayBuffer: async () => value };
    },
    async delete(keys) {
      for (const k of Array.isArray(keys) ? keys : [keys]) await kv.delete(k);
    },
  };
}
