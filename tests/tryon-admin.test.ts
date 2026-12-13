import { describe, it } from "node:test";
import assert from "node:assert/strict";
import * as raw_ai from "../src/server/handlers/ai";
import * as raw_account from "../src/server/handlers/account";
import * as raw_admin from "../src/server/handlers/admin";
import { purgeExpiredMedia, sniffImageType } from "../src/server/tryon";
import { HttpTryOnProvider, getTryOnProvider } from "../src/server/ai/tryon-provider";
import { securityHeaders } from "../src/lib/security/headers";
import { JPEG_BYTES, makeCtx, makeEnv, req, safe, signUp } from "./support/env";

const ai = safe(raw_ai);
const account = safe(raw_account);
const admin = safe(raw_admin);

function photoForm(bytes: Uint8Array<ArrayBuffer> = JPEG_BYTES, consent = "true") {
  const f = new FormData();
  f.set("photo", new File([bytes], "me.jpg", { type: "image/jpeg" }));
  f.set("consent", consent);
  return f;
}

describe("virtual try-on", () => {
  it("sniffs real image types and rejects disguised files", () => {
    assert.equal(sniffImageType(JPEG_BYTES), "image/jpeg");
    assert.equal(sniffImageType(new TextEncoder().encode("<svg onload=alert(1)>....")), null);
  });

  it("requires login and consent; stores photo privately", async () => {
    const env = makeEnv();
    const ctx = makeCtx(env);
    assert.equal((await ai.uploadPhoto(req("POST", "/x", { form: photoForm() }), ctx, {})).status, 401);
    const { cookie, id } = await signUp(ctx);
    assert.equal((await ai.uploadPhoto(req("POST", "/x", { cookie, form: photoForm(JPEG_BYTES, "false") }), ctx, {})).status, 400);
    const bad = await ai.uploadPhoto(req("POST", "/x", { cookie, form: photoForm(new TextEncoder().encode("not an image at all")) }), ctx, {});
    assert.equal(bad.status, 415);
    const ok = await ai.uploadPhoto(req("POST", "/x", { cookie, form: photoForm() }), ctx, {});
    assert.equal(ok.status, 201);
    const body = (await ok.json()) as Record<string, unknown>;
    assert.ok(!JSON.stringify(body).includes("users/"), "storage key is never returned to the client");
    assert.equal([...env.PRIVATE_UPLOADS.objects.keys()][0]?.startsWith(`users/${id}/photos/`), true);
  });

  it("runs a labelled demo job end-to-end and isolates results per user", async () => {
    const env = makeEnv();
    const ctx = makeCtx(env);
    const a = await signUp(ctx, "a@x.com");
    const b = await signUp(ctx, "b@x.com");
    const { id: photoId } = (await (await ai.uploadPhoto(req("POST", "/x", { cookie: a.cookie, form: photoForm() }), ctx, {})).json()) as { id: string };

    // other user cannot use my photo
    assert.equal((await ai.createTryOn(req("POST", "/x", { cookie: b.cookie, body: { photoId, productId: 1 } }), ctx, {})).status, 404);

    const created = await ai.createTryOn(req("POST", "/x", { cookie: a.cookie, body: { photoId, productId: 1 } }), ctx, {});
    assert.equal(created.status, 202);
    const { id: jobId, isDemo } = (await created.json()) as { id: string; isDemo: boolean };
    assert.equal(isDemo, true);

    const job = ((await (await ai.getTryOn(req("GET", "/x", { cookie: a.cookie }), ctx, { id: jobId })).json()) as { job: { status: string; is_demo: number; resultUrl: string } }).job;
    assert.equal(job.status, "succeeded");
    assert.equal(job.is_demo, 1);

    const img = await ai.tryOnResult(req("GET", `/api/tryon/${jobId}/result`, { cookie: a.cookie }), ctx, { id: jobId });
    assert.equal(img.status, 200);
    assert.match(img.headers.get("cache-control")!, /private, no-store/);
    const text = await img.text();
    assert.ok(text.includes("NOT AN AI-GENERATED IMAGE"), "mock output is clearly labelled");

    assert.equal((await ai.tryOnResult(req("GET", "/x", { cookie: b.cookie }), ctx, { id: jobId })).status, 404, "no cross-user access");
    assert.equal((await ai.getTryOn(req("GET", "/x", { cookie: b.cookie }), ctx, { id: jobId })).status, 404);

    // delete removes R2 objects + rows
    assert.equal(env.PRIVATE_UPLOADS.objects.size, 2);
    assert.equal((await ai.deleteTryOn(req("DELETE", "/x", { cookie: a.cookie }), ctx, { id: jobId })).status, 200);
    assert.equal(env.PRIVATE_UPLOADS.objects.size, 0);
    assert.equal((await env.DB.prepare("SELECT COUNT(*) AS n FROM user_photos").first<{ n: number }>())!.n, 0);
  });

  it("uses a queue when bound", async () => {
    const sent: unknown[] = [];
    const env = makeEnv({ overrides: { TRYON_QUEUE: { send: async (m) => void sent.push(m) } } });
    const ctx = makeCtx(env);
    const { cookie } = await signUp(ctx);
    const { id: photoId } = (await (await ai.uploadPhoto(req("POST", "/x", { cookie, form: photoForm() }), ctx, {})).json()) as { id: string };
    const res = await ai.createTryOn(req("POST", "/x", { cookie, body: { photoId, productId: 2 } }), ctx, {});
    const { id } = (await res.json()) as { id: string };
    assert.deepEqual(sent, [{ jobId: id }]);
  });

  it("retention sweep purges expired photos and results", async () => {
    const env = makeEnv();
    const ctx = makeCtx(env);
    const { cookie } = await signUp(ctx);
    await ai.uploadPhoto(req("POST", "/x", { cookie, form: photoForm() }), ctx, {});
    const later = makeCtx(env, () => new Date(Date.now() + 25 * 3_600_000));
    assert.equal(await purgeExpiredMedia(later), 1);
    assert.equal(env.PRIVATE_UPLOADS.objects.size, 0);
  });

  it("account deletion removes private media and all user rows", async () => {
    const env = makeEnv();
    const ctx = makeCtx(env);
    const { cookie, id } = await signUp(ctx);
    const { id: photoId } = (await (await ai.uploadPhoto(req("POST", "/x", { cookie, form: photoForm() }), ctx, {})).json()) as { id: string };
    await ai.createTryOn(req("POST", "/x", { cookie, body: { photoId, productId: 1 } }), ctx, {});
    const res = await account.deleteAccount(req("DELETE", "/x", { cookie }), ctx, {});
    assert.equal(res.status, 200);
    assert.equal(env.PRIVATE_UPLOADS.objects.size, 0);
    for (const t of ["users", "sessions", "user_photos", "tryon_jobs", "wishlists", "user_preferences"]) {
      const col = t === "users" ? "id" : "user_id";
      assert.equal((await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${t} WHERE ${col} = ?`).bind(id).first<{ n: number }>())!.n, 0, t);
    }
  });

  it("refuses to start a real provider without credentials", () => {
    assert.throws(() => getTryOnProvider({ DB: {} as never, TRYON_PROVIDER: "http" }), /not configured/);
  });

  it("HTTP provider surfaces provider errors instead of faking output", async () => {
    const p = new HttpTryOnProvider("https://vton.example/api", "k", (async () => new Response("nope", { status: 503 })) as typeof fetch);
    const out = await p.run({ personImage: new ArrayBuffer(4), personContentType: "image/jpeg", garmentImageUrl: "https://x/y.png", garment: { name: "t", category: "c", slot: "top" } });
    assert.deepEqual(out, { kind: "error", message: "Provider returned 503", retryable: true });
  });
});

describe("admin authorization & operations", () => {
  it("401 for guests, 403 for users, 200 for editors; admin-only sections stay locked to editors", async () => {
    const ctx = makeCtx(makeEnv());
    assert.equal((await admin.overview(req("GET", "/x"), ctx, {})).status, 401);
    const user = await signUp(ctx, "u@x.com");
    assert.equal((await admin.overview(req("GET", "/x", { cookie: user.cookie }), ctx, {})).status, 403);
    const editor = await signUp(ctx, "e@x.com", "editor");
    assert.equal((await admin.overview(req("GET", "/x", { cookie: editor.cookie }), ctx, {})).status, 200);
    assert.equal((await admin.list(req("GET", "/x", { cookie: editor.cookie }), ctx, { resource: "products" })).status, 200);
    assert.equal((await admin.list(req("GET", "/x", { cookie: editor.cookie }), ctx, { resource: "users" })).status, 403);
    assert.equal((await admin.remove(req("DELETE", "/x", { cookie: editor.cookie }), ctx, { resource: "brands", id: "1" })).status, 403);
  });

  it("never exposes password hashes in the users list", async () => {
    const ctx = makeCtx(makeEnv());
    const a = await signUp(ctx, "root@x.com", "admin");
    const res = await admin.list(req("GET", "/x", { cookie: a.cookie }), ctx, { resource: "users" });
    assert.ok(!(await res.text()).includes("pbkdf2"));
  });

  it("validates admin writes and ignores unknown columns", async () => {
    const ctx = makeCtx(makeEnv());
    const a = await signUp(ctx, "root@x.com", "admin");
    const inject = await admin.create(req("POST", "/x", { cookie: a.cookie, body: { slug: "new-brand", name: "New", "is_demo; DROP TABLE users": 1 } }), ctx, { resource: "brands" });
    assert.equal(inject.status, 422, "unknown keys rejected by strict schema");
    const badSlug = await admin.create(req("POST", "/x", { cookie: a.cookie, body: { slug: "Bad Slug", name: "New" } }), ctx, { resource: "brands" });
    assert.equal(badSlug.status, 422);
    const ok = await admin.create(req("POST", "/x", { cookie: a.cookie, body: { slug: "new-brand", name: "New Brand", is_featured: "on" } }), ctx, { resource: "brands" });
    assert.equal(ok.status, 201);
    const dup = await admin.create(req("POST", "/x", { cookie: a.cookie, body: { slug: "new-brand", name: "Again" } }), ctx, { resource: "brands" });
    assert.equal(dup.status, 409);
    const link = await admin.create(req("POST", "/x", { cookie: a.cookie, body: { product_id: 1, retailer_id: 1, url: "https://evil.io/x" } }), ctx, { resource: "affiliate_links" });
    assert.equal(link.status, 422);
    const upd = await admin.update(req("PATCH", "/x", { cookie: a.cookie, body: { price_paise: "1999" } }), ctx, { resource: "products", id: "1" });
    assert.equal(upd.status, 200);
    const p = await ctx.env.DB.prepare("SELECT price_paise FROM products WHERE id = 1").first<{ price_paise: number }>();
    assert.equal(p!.price_paise, 199900);
    const audits = await ctx.env.DB.prepare("SELECT COUNT(*) AS n FROM audit_logs WHERE action LIKE 'brands.%' OR action LIKE 'products.%'").first<{ n: number }>();
    assert.ok(audits!.n >= 2);
  });

  it("disabling a user kills their sessions; admins cannot disable themselves", async () => {
    const ctx = makeCtx(makeEnv());
    const a = await signUp(ctx, "root@x.com", "admin");
    const u = await signUp(ctx, "u@x.com");
    assert.equal((await admin.update(req("PATCH", "/x", { cookie: a.cookie, body: { status: "disabled" } }), ctx, { resource: "users", id: a.id })).status, 422);
    assert.equal((await admin.update(req("PATCH", "/x", { cookie: a.cookie, body: { status: "disabled" } }), ctx, { resource: "users", id: u.id })).status, 200);
    assert.equal((await ctx.env.DB.prepare("SELECT COUNT(*) AS n FROM sessions WHERE user_id = ?").bind(u.id).first<{ n: number }>())!.n, 0);
  });

  it("imports authorised CSV rows and reports row errors", async () => {
    const ctx = makeCtx(makeEnv());
    const a = await signUp(ctx, "root@x.com", "editor");
    const csv = [
      "slug,name,brand_slug,category_slug,gender,price_inr,original_price_inr,availability,colors,sizes,image_src,retailer_slug,affiliate_url,data_source",
      "feed-tee-1,Feed Tee,kora-atelier,t-shirts,men,999,,in_stock,Black|White,S|M,/demo/x.svg,demo-retailer,https://shop.example.com/a,feed",
      "bad row,X,nope,t-shirts,men,1,,,,,,,,",
      "feed-tee-2,Hotlink Tee,kora-atelier,t-shirts,men,999,,,,,https://other.com/img.jpg,,,feed",
    ].join("\n");
    const form = new FormData();
    form.set("file", new File([csv], "feed.csv", { type: "text/csv" }));
    form.set("authorized", "on");
    const res = await admin.importCsv(req("POST", "/x", { cookie: a.cookie, form }), ctx, {});
    const r = (await res.json()) as { ok: number; failed: number; errors: { row: number }[] };
    assert.equal(r.ok, 1);
    assert.equal(r.failed, 2);
    const p = await ctx.env.DB.prepare("SELECT is_demo, price_paise, availability FROM products WHERE slug = 'feed-tee-1'").first<{ is_demo: number; price_paise: number; availability: string }>();
    assert.deepEqual({ ...p }, { is_demo: 0, price_paise: 99900, availability: "in_stock" });
    assert.equal((await ctx.env.DB.prepare("SELECT COUNT(*) AS n FROM product_variants WHERE product_id = (SELECT id FROM products WHERE slug='feed-tee-1')").first<{ n: number }>())!.n, 4);
  });
});

describe("security headers", () => {
  it("sets CSP, HSTS, frame and camera policies", () => {
    const h = Object.fromEntries(securityHeaders().map((x) => [x.key, x.value]));
    assert.match(h["Content-Security-Policy"]!, /frame-ancestors 'none'/);
    assert.match(h["Strict-Transport-Security"]!, /max-age=/);
    assert.equal(h["X-Frame-Options"], "DENY");
    assert.match(h["Permissions-Policy"]!, /camera=\(self\)/);
  });
});

describe("free-plan storage & hashing", () => {
  it("KV blob store keeps photos private, sets native expiry and deletes", async () => {
    const { kvBlobStore } = await import("../src/server/kv-blob");
    const store = new Map<string, { v: ArrayBuffer; m: unknown; opts: { expiration?: number } }>();
    const kv = {
      put: async (k: string, v: ArrayBuffer | ArrayBufferView | string, o?: { expiration?: number; metadata?: unknown }) => {
        const b = typeof v === "string" ? new TextEncoder().encode(v) : v instanceof ArrayBuffer ? new Uint8Array(v) : new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
        store.set(k, { v: b.slice().buffer, m: o?.metadata, opts: o ?? {} });
      },
      getWithMetadata: async (k: string) => ({ value: store.get(k)?.v ?? null, metadata: (store.get(k)?.m ?? null) as never }),
      delete: async (k: string) => void store.delete(k),
    };
    const env = makeEnv({ overrides: { PHOTOS_KV: kv } });
    delete (env as { PRIVATE_UPLOADS?: unknown }).PRIVATE_UPLOADS;
    const ctx = makeCtx(env);
    const { cookie } = await signUp(ctx);
    const up = await ai.uploadPhoto(req("POST", "/x", { cookie, form: photoForm() }), ctx, {});
    assert.equal(up.status, 201);
    const [entry] = [...store.values()];
    assert.ok(entry!.opts.expiration! > Date.now() / 1000 + 23 * 3600, "KV expiry ≈ retention window");
    const { id: photoId } = (await up.json()) as { id: string };
    const job = (await (await ai.createTryOn(req("POST", "/x", { cookie, body: { photoId, productId: 1 } }), ctx, {})).json()) as { id: string };
    const img = await ai.tryOnResult(req("GET", "/x", { cookie }), ctx, { id: job.id });
    assert.equal(img.status, 200);
    assert.equal(store.size, 2);
    await ai.deleteTryOn(req("DELETE", "/x", { cookie }), ctx, { id: job.id });
    assert.equal(store.size, 0);
    void kvBlobStore;
  });

  it("uses the configured PBKDF2 work factor and upgrades old hashes on login", async () => {
    const { login } = safe(await import("../src/server/handlers/auth"));
    const env = makeEnv({ seed: false, overrides: { PBKDF2_ITERATIONS: "20000" } });
    const ctx = makeCtx(env);
    await signUp(ctx, "k@x.com");
    const h1 = (await env.DB.prepare("SELECT password_hash AS h FROM users").first<{ h: string }>())!.h;
    assert.match(h1, /^pbkdf2\$sha256\$20000\$/);
    env.PBKDF2_ITERATIONS = "30000";
    assert.equal((await login(req("POST", "/x", { body: { email: "k@x.com", password: "Sup3rSecret!" } }), ctx, {})).status, 200);
    const h2 = (await env.DB.prepare("SELECT password_hash AS h FROM users").first<{ h: string }>())!.h;
    assert.match(h2, /^pbkdf2\$sha256\$30000\$/);
  });
});
