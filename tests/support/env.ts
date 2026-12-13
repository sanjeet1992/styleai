/**
 * Local test doubles for Cloudflare bindings:
 *  - D1 → node:sqlite (D1 is SQLite, so SQL + constraints behave the same)
 *  - R2 → in-memory map
 *  - Queue → array
 */
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import type { AppContext, AppEnv, BlobStore, Db, DbResult, DbStatement, StoredObject } from "../../src/server/types";

const norm = (v: unknown) => (v === undefined ? null : typeof v === "boolean" ? (v ? 1 : 0) : v);

class Stmt implements DbStatement {
  constructor(
    private readonly db: DatabaseSync,
    readonly sql: string,
    readonly params: unknown[] = [],
  ) {}
  bind(...values: unknown[]): DbStatement {
    return new Stmt(this.db, this.sql, values.map(norm));
  }
  async first<T>(col?: string): Promise<T | null> {
    const row = this.db.prepare(this.sql).get(...(this.params as never[])) as Record<string, unknown> | undefined;
    if (!row) return null;
    return (col ? row[col] : { ...row }) as T;
  }
  async all<T>(): Promise<DbResult<T>> {
    const rows = this.db.prepare(this.sql).all(...(this.params as never[])) as T[];
    return { results: rows.map((r) => ({ ...r })) as T[], success: true, meta: {} };
  }
  async run(): Promise<DbResult> {
    const r = this.db.prepare(this.sql).run(...(this.params as never[]));
    return { results: [], success: true, meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } };
  }
}

export class TestDb implements Db {
  readonly raw: DatabaseSync;
  constructor() {
    this.raw = new DatabaseSync(":memory:");
    this.raw.exec("PRAGMA foreign_keys = ON;");
  }
  prepare(sql: string): DbStatement {
    return new Stmt(this.raw, sql);
  }
  async batch(statements: DbStatement[]): Promise<DbResult[]> {
    this.raw.exec("BEGIN");
    try {
      const out: DbResult[] = [];
      for (const s of statements) out.push(await s.run());
      this.raw.exec("COMMIT");
      return out;
    } catch (e) {
      this.raw.exec("ROLLBACK");
      throw e;
    }
  }
}

export class MemoryBlobStore implements BlobStore {
  readonly objects = new Map<string, { bytes: Uint8Array; contentType?: string }>();
  async put(key: string, value: ArrayBuffer | Uint8Array | string, options?: { httpMetadata?: { contentType?: string } }) {
    const bytes = typeof value === "string" ? new TextEncoder().encode(value) : value instanceof Uint8Array ? value : new Uint8Array(value);
    this.objects.set(key, { bytes: new Uint8Array(bytes), contentType: options?.httpMetadata?.contentType });
    return {};
  }
  async get(key: string): Promise<StoredObject | null> {
    const o = this.objects.get(key);
    if (!o) return null;
    return {
      body: null,
      size: o.bytes.byteLength,
      httpMetadata: { contentType: o.contentType },
      arrayBuffer: async () => o.bytes.buffer.slice(o.bytes.byteOffset, o.bytes.byteOffset + o.bytes.byteLength) as ArrayBuffer,
    };
  }
  async delete(keys: string | string[]) {
    for (const k of Array.isArray(keys) ? keys : [keys]) this.objects.delete(k);
  }
}

export function makeEnv(opts: { seed?: boolean; overrides?: Partial<AppEnv> } = {}): AppEnv & { DB: TestDb; PRIVATE_UPLOADS: MemoryBlobStore; MEDIA: MemoryBlobStore } {
  const db = new TestDb();
  for (const m of ["0001_init.sql", "0002_brands_feeds_ar.sql"]) db.raw.exec(readFileSync(new URL(`../../migrations/${m}`, import.meta.url), "utf8"));
  if (opts.seed !== false) {
    db.raw.exec(readFileSync(new URL("../../seed/brands-india.sql", import.meta.url), "utf8"));
    db.raw.exec(readFileSync(new URL("../../seed/demo.sql", import.meta.url), "utf8"));
  }
  return {
    DB: db,
    PRIVATE_UPLOADS: new MemoryBlobStore(),
    MEDIA: new MemoryBlobStore(),
    APP_ENV: "test",
    APP_URL: "http://localhost",
    TRYON_PROVIDER: "mock",
    PHOTO_RETENTION_HOURS: "24",
    IP_HASH_SALT: "test-salt",
    ...opts.overrides,
  } as AppEnv & { DB: TestDb; PRIVATE_UPLOADS: MemoryBlobStore; MEDIA: MemoryBlobStore };
}

export function makeCtx(env: AppEnv, now = () => new Date()): AppContext {
  return { env, now };
}

const ORIGIN = "http://localhost";

export function req(method: string, path: string, opts: { body?: unknown; cookie?: string; origin?: string | null; headers?: Record<string, string>; form?: FormData } = {}): Request {
  const headers = new Headers(opts.headers);
  if (opts.origin !== null) headers.set("origin", opts.origin ?? ORIGIN);
  if (opts.cookie) headers.set("cookie", opts.cookie);
  let body: BodyInit | undefined;
  if (opts.form) body = opts.form;
  else if (opts.body !== undefined) {
    headers.set("content-type", "application/json");
    body = JSON.stringify(opts.body);
  }
  return new Request(ORIGIN + path, { method, headers, body });
}

export function cookieFrom(res: Response): string {
  const sc = res.headers.get("set-cookie") ?? "";
  return sc.split(";")[0] ?? "";
}

/** Register (and optionally promote) a user; returns cookie. */
export async function signUp(ctx: AppContext, email = "asha@example.com", role?: "admin" | "editor"): Promise<{ cookie: string; id: string }> {
  const { register } = await import("../../src/server/handlers/auth");
  const res = await register(req("POST", "/api/auth/register", { body: { name: "Asha", email, password: "Sup3rSecret!", acceptTerms: true } }), ctx, {});
  if (res.status !== 201) throw new Error(`signup failed ${res.status} ${await res.text()}`);
  const { user } = (await res.json()) as { user: { id: string } };
  if (role) await ctx.env.DB.prepare("INSERT INTO admin_users (user_id, role) VALUES (?, ?)").bind(user.id, role).run();
  return { cookie: cookieFrom(res), id: user.id };
}

export const JPEG_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xff, 0xd9]);

/** Wrap raw handlers the same way production routes do (ApiError → JSON response). */
import { errorResponse } from "../../src/server/http";
import type { Handler } from "../../src/server/route";
export function safe<T extends Record<string, unknown>>(mod: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(mod)) {
    out[k] =
      typeof v === "function"
        ? async (...args: Parameters<Handler>) => {
            try {
              return await (v as Handler)(...args);
            } catch (e) {
              return errorResponse(e);
            }
          }
        : v;
  }
  return out as T;
}
